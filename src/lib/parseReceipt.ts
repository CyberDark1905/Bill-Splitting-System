export interface ParsedItem {
  name: string
  priceSen: number
  qty: number
}

export interface ParsedCharge {
  label: string
  amountSen: number
}

export interface ParsedReceipt {
  items: ParsedItem[]
  charges: ParsedCharge[]
  /** The final "TOTAL" printed on the receipt, if found */
  totalSen: number | null
  /** The "Subtotal" printed on the receipt, if found */
  subtotalSen: number | null
}

/*
 * Receipts come in many layouts. Seen in the wild (Malaysia):
 *   2x Teh Halia                4.50     9.00        unit price + line total (Hubbo)
 *   - Premium Flavour-          5.00     5.00        priced add-on, NOT in the line above
 *   2  Bru Coffee (0.00/ea)              10.80       qty first, "/ea" note (FeedMe)
 *      Ice + 0.70                                    add-on ALREADY included in 10.80
 *   Mineral Water                                    name on one line...
 *   3.00          3          9.00                    ...unit, qty, total on the next
 *   1 MA AyamGrgSpicy                    13.63
 *     McD App Deals                     -13.63      deal against the item above
 * OCR adds junk around all of this (shadows and table texture become "Emer", "[EEE"),
 * so prices are found anywhere in a line, not only at the end.
 */

// A money amount like 12.50, -0.01, (2.00) or RM 9.00. Not part of a longer number or word.
// A minus only counts when it touches the number ("-0.01"); "Ayam Goreng - 9.00" is a dash.
// The first group stands in for a lookbehind (not a digit, dot or comma before the amount),
// because regex lookbehind breaks the whole module on iPhones before iOS 16.4.
const MONEY = /(^|[^\d.,])(\()?(-|–)?(?:RM\s?)?(\d{1,5})[.,](\d{2})(?![\d\w])(\))?/gi
const PER_EACH = /\(\s*-?\d{1,5}[.,]\d{2}\s*\/\s*ea\s*\)/gi

const SKIP =
  /\b(cash|change|tender(ed)?|visa|master(card)?|amex|card|debit|credit|e-?wallet|tng|touch\s*'?n\s*go|grab\s*pay|boost|duitnow|balance|paid|payment|approval|auth|terminal|batch|hour|operation|date|time|tel|phone|invoice|inv|order|table|pax|staff|cashier|employee|pos|ssm|reg(istration)?|receipt|qty|items?\s*count)\b/i
const CHARGE = /\b(service|svc|srv|s\.?\s*charge|sst|tax|gst|rounding|round(ing)?\s*adj|adj(ustment)?)\b/i
const DISCOUNT = /\b(discount|disc|promo|voucher|rebate)\b/i
// Also matches clipped OCR spellings: "ubtota", "Subtota1", "Sub-total".
const SUBTOTAL = /[s5]?ub\s*-?\s*tota?[l1]?\b/i
const TOTAL = /\b(grand\s*)?total\b|\bnett\b|\bamount\s*due\b/i
// The column header row that starts the item list: "Qty Item Price", "Item U.P (RM) Price (RM)".
const HEADER_WORDS = [/\b(item|items|description|desc|particulars)\b/i, /\b(price|amount|amt|u\.?p)\b/i, /\btotal\b/i, /\b(qty|quantity)\b/i]

interface Money {
  sen: number
  index: number
  /** Written as "+ 0.70": an add-on already included in the item's price */
  plus: boolean
}

function findMoney(line: string): Money[] {
  const out: Money[] = []
  for (const m of line.matchAll(MONEY)) {
    const [, lead, open, minus, whole, cents, close] = m
    let sen = Number(whole) * 100 + Number(cents)
    if (minus || (open && close)) sen = -sen
    const index = m.index! + lead.length
    const before = line.slice(0, index).trimEnd()
    out.push({ sen, index, plus: before.endsWith('+') })
  }
  return out
}

function letters(s: string): number {
  return (s.match(/[A-Za-z]/g) ?? []).length
}

function cleanName(s: string): string {
  return (
    s
      .replace(PER_EACH, ' ')
      .replace(/[|_~`^"<>{}[\]\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      // A half-read price and anything after it, e.g. "Mineral Water 3.5 Ee"
      .replace(/\s\d{1,5}[.,]\d?(\s.*)?$/, '')
      // OCR junk stuck on the end, e.g. "Mineral Water oy»": trailing words containing odd symbols
      .replace(/(\s+\S*[^\w\s()%&'./,-]\S*)+$/u, '')
      .replace(/^[\s.\-:*#+,'’—–]+|[\s.\-:*#+,—–]+$/g, '')
      .trim()
  )
}

/** Pull a quantity off the front of a name: "2x Teh", "x2 Teh", "2 Teh". Skips short OCR junk first. */
function splitQty(raw: string): { qty: number; name: string } {
  const s = raw.replace(PER_EACH, ' ')
  const m =
    /(?:^|\s)(\d{1,2})\s*[xX×]\s*(?=[A-Za-z(])/.exec(s) ??
    /(?:^|\s)[xX×](\d{1,2})\s+(?=[A-Za-z(])/.exec(s) ??
    /^(?:\S{1,4}\s+){0,3}?(\d{1,2})\s+(?=[A-Za-z(])/.exec(s)
  // "Roti Canai 3 x" / "Mineral Water 3": a quantity column written after the name.
  const dropTrailingQty = (n: string) => n.replace(/\s+\d{1,2}\s*[xX@×]?$/, '').trim()
  if (m) {
    const qty = Number(m[1])
    if (qty > 0 && qty < 100) return { qty, name: dropTrailingQty(cleanName(s.slice(m.index + m[0].length))) }
  }
  return { qty: 1, name: dropTrailingQty(cleanName(s)) }
}

export function parseReceipt(text: string): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    // "(0.00/ea)" unit notes are never the line price; drop them before looking for amounts.
    .map((l) => l.replace(PER_EACH, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  // Items live between the column header row (if any) and the subtotal/total.
  let start = 0
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (SUBTOTAL.test(l)) break
    if (findMoney(l).length === 0 && HEADER_WORDS.filter((re) => re.test(l)).length >= 2) {
      start = i + 1
      break
    }
  }

  const items: ParsedItem[] = []
  const charges: ParsedCharge[] = []
  let totalSen: number | null = null
  let subtotalSen: number | null = null
  let inItems = true
  let pendingName: { name: string; qty: number } | null = null
  /** Index of the last item, while the next lines may still be its add-ons / deals */
  let lastItem = -1

  for (let i = start; i < lines.length; i++) {
    const line = lines[i]
    const money = findMoney(line)
    const firstMoney = money[0]?.index ?? line.length
    const label = line.slice(0, firstMoney)
    const nonZero = money.filter((m) => m.sen !== 0)
    const last = money.length ? money[money.length - 1].sen : null

    // ---- Totals and charges (anywhere) ----
    if (SUBTOTAL.test(label)) {
      if (last !== null) subtotalSen = Math.abs(last)
      inItems = false
      pendingName = null
      continue
    }
    if (TOTAL.test(label) && /\bincl/i.test(label)) {
      // "TakeOut Total (incl Tax) 18.70" - a total, even though it mentions tax.
      if (last !== null && last > 0) totalSen = last
      inItems = false
      pendingName = null
      continue
    }
    if (CHARGE.test(label) && last !== null) {
      // "TOTAL 6% Service Tax 1.06" is a charge, not the total.
      inItems = false
      pendingName = null
      if (last !== 0) charges.push({ label: cleanName(label.replace(/\btotal\b/i, '')) || 'Charge', amountSen: last })
      continue
    }
    if (TOTAL.test(label) && !/\bqty\b/i.test(label)) {
      if (last !== null && last > 0) totalSen = last // the last "total" line wins (Grand total)
      inItems = false
      pendingName = null
      continue
    }
    // Pending two-line item: this line is its price ("3.00 3 9.00", or "- 50 14.00" with OCR junk).
    if (inItems && pendingName && money.length > 0 && letters(label) < 3 && (last ?? 0) > 0) {
      const { name, qty: pendingQty } = pendingName
      let qty = pendingQty
      const between = line.slice(money[0].index, money[money.length - 1].index).replace(MONEY, ' ')
      const q = /(?:^|\s)(\d{1,2})(?:\s|$)/.exec(between)
      if (q && Number(q[1]) > 0) qty = Number(q[1])
      items.push({ name, priceSen: last!, qty })
      lastItem = items.length - 1
      pendingName = null
      continue
    }
    if (last !== null && last !== 0 && (last < 0 || DISCOUNT.test(label))) {
      const amount = -Math.abs(last)
      const prev = items[lastItem]
      if (inItems && prev && Math.abs(amount) <= prev.priceSen) {
        // A deal directly under an item belongs to that item (e.g. "McD App Deals -13.63").
        prev.priceSen += amount
        prev.name = `${prev.name} (deal)`
      } else {
        charges.push({ label: cleanName(label) || 'Discount', amountSen: amount })
      }
      continue
    }
    if (!inItems) continue
    if (SKIP.test(label) && letters(label.replace(SKIP, '')) < 3) continue

    // ---- Item section ----
    const isModifier = /^[-_~–]/.test(line) || (money.length > 0 && money.every((m) => m.plus))
    if (isModifier) {
      // "+ 0.70" add-ons are already in the item's price. "- Flavour 5.00 5.00" add-ons are not.
      const priced = nonZero.filter((m) => !m.plus)
      if (priced.length && lastItem >= 0) items[lastItem].priceSen += priced[priced.length - 1].sen
      pendingName = null
      continue
    }

    if (money.length === 0) {
      // A name without a price: either a two-line item ("Mineral Water" / "3.00 3 9.00"),
      // or a note like "LESS SWEET" / "Dine In". Remember it in case the next line is its price.
      // Item names have capitals ("Mineral Water", "TEH TARIK"); all-lowercase lines are OCR noise.
      const { qty, name } = splitQty(line)
      pendingName = letters(name) >= 3 && /[A-Z]/.test(name) ? { name, qty } : null
      continue
    }

    const total = money[money.length - 1].sen
    pendingName = null
    if (total <= 0 || letters(label) < 3) continue

    const parsed = splitQty(label)
    const name = parsed.name
    let qty = parsed.qty
    if (letters(name) < 2) continue

    // "unit ... total" on one line: infer qty when total is a whole multiple of unit.
    if (money.length >= 2) {
      const unit = money[money.length - 2].sen
      if (unit > 0 && total % unit === 0) {
        const q = total / unit
        if (q >= 2 && q < 100) qty = q
      }
    }
    items.push({ name, priceSen: total, qty })
    lastItem = items.length - 1
  }

  // Tax already inside the item prices: subtotal equals total, so the tax line is information only.
  if (subtotalSen !== null && totalSen !== null && subtotalSen === totalSen) {
    for (let i = charges.length - 1; i >= 0; i--) if (charges[i].amountSen > 0) charges.splice(i, 1)
  }

  // OCR sometimes loses a line total and keeps only the unit price ("3x Teh Tarik 3.80 [11.40]").
  // If exactly one multi-quantity item explains the gap to the printed subtotal, fix it.
  if (subtotalSen !== null) {
    const gap = subtotalSen - items.reduce((s, i) => s + i.priceSen, 0)
    if (gap > 0) {
      const fits = items.filter((i) => i.qty > 1 && i.priceSen * (i.qty - 1) === gap)
      if (fits.length === 1) fits[0].priceSen *= fits[0].qty
    }
  }

  // Items match the printed subtotal exactly, so we trust them. If the charges we could read
  // don't reach the printed total (e.g. "5% Service Charge 2." was cut off), add the difference
  // so the bill still adds up to what was paid. The user can rename or re-split it.
  const itemsSum = items.reduce((s, i) => s + i.priceSen, 0)
  if (subtotalSen !== null && totalSen !== null && itemsSum === subtotalSen) {
    const missing = totalSen - itemsSum - charges.reduce((s, c) => s + c.amountSen, 0)
    if (missing !== 0 && Math.abs(missing) <= Math.max(5000, subtotalSen * 0.3)) {
      charges.push({ label: missing > 0 ? 'Service / tax (unreadable line)' : 'Discount (unreadable line)', amountSen: missing })
    }
  }

  return { items, charges, totalSen, subtotalSen }
}

/** How well a parse fits the receipt's own totals. Higher is better; used to pick between OCR passes. */
export function scoreParse(p: ParsedReceipt): number {
  const items = p.items.reduce((s, i) => s + i.priceSen, 0)
  const charges = p.charges.reduce((s, c) => s + c.amountSen, 0)
  let score = p.items.length * 10
  if (p.subtotalSen !== null) score += items === p.subtotalSen ? 1000 : -Math.min(500, Math.abs(items - p.subtotalSen) / 10)
  if (p.totalSen !== null && items + charges === p.totalSen) score += 500
  return score
}
