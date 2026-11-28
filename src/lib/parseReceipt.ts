import { parseMoney } from './money'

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
  /** The "TOTAL" printed on the receipt, if found */
  totalSen: number | null
}

// Lines we never want as items (payment / totals / receipt furniture).
const SKIP =
  /\b(sub\s*-?\s*total|subtotal|total|nett|net\s*amt|amount\s*due|cash|change|tender|tendered|visa|master|mastercard|amex|card|debit|credit|e-?wallet|tng|touch\s*'?n\s*go|grab\s*pay|boost|duitnow|balance|paid|payment|qty|items?\s*count|no\.\s*of\s*items|invoice|receipt|table|tel|gst\s*reg|sst\s*reg|sst\s*id)\b/i

const CHARGE =
  /\b(service|svc|srv|s\.?\s*charge|sst|tax|gst|rounding|round(ing)?\s*adj|adj(ustment)?|discount|disc|promo|voucher|member)\b/i

const NEGATIVE_CHARGE = /\b(discount|disc|promo|voucher|member)\b/i

const TOTAL = /^\s*(grand\s*)?total\b|\bnett\s*total\b|\btotal\s*(amount|amt|due|payable)?\s*$/i
const SUBTOTAL = /\bsub\s*-?\s*total\b/i

// A price at the end of a line, optionally followed by a short tax code ("SR", "T", "*").
const TRAILING_PRICE =
  /(\(?-?(?:RM\s*)?\d{1,5}[.,]\d{2}\)?-?)\s*(?:[A-Z]{1,2}|\*)?\s*$/i

// "2x", "2 X", "2 @", "x2" at the start of a line
const LEADING_QTY = /^\s*(?:(\d{1,2})\s*[xX@]\s+|[xX](\d{1,2})\s+|(\d{1,2})\s+(?=[A-Za-z]))/

// "2 x 6.00" / "2 @ 6.00" in the middle (unit price), which we drop from the name
const MID_QTY_UNIT = /\s(\d{1,2})\s*[xX@]\s*(?:RM\s*)?\d{1,5}[.,]\d{2}\s*$/i

function cleanName(s: string): string {
  return s
    .replace(/[|_~`^"<>{}[\]\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.\-:*#]+|[\s.\-:*#]+$/g, '')
    .trim()
}

export function parseReceipt(text: string): ParsedReceipt {
  const items: ParsedItem[] = []
  const charges: ParsedCharge[] = []
  let totalSen: number | null = null

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) continue

    const priceMatch = TRAILING_PRICE.exec(line)
    if (!priceMatch) continue
    const amount = parseMoney(priceMatch[1])
    if (amount === null) continue

    let rest = line.slice(0, priceMatch.index).trim()

    // Totals: remember the grand total, skip everything else in this family.
    if (TOTAL.test(rest) && !SUBTOTAL.test(rest)) {
      totalSen = Math.abs(amount)
      continue
    }

    if (CHARGE.test(rest) && !SUBTOTAL.test(rest)) {
      const label = cleanName(rest.replace(/\d+[.,]\d{2}/g, '')) || 'Charge'
      const signed = NEGATIVE_CHARGE.test(rest) ? -Math.abs(amount) : amount
      charges.push({ label, amountSen: signed })
      continue
    }

    if (SKIP.test(rest)) continue

    let qty = 1
    const mid = MID_QTY_UNIT.exec(rest)
    if (mid) {
      qty = Number(mid[1])
      rest = rest.slice(0, mid.index)
    }
    const lead = LEADING_QTY.exec(rest)
    if (lead) {
      qty = Number(lead[1] ?? lead[2] ?? lead[3])
      rest = rest.slice(lead[0].length)
    }

    const name = cleanName(rest)
    // Needs at least two letters to be a real item name (filters OCR noise like "-- 12.00").
    if ((name.match(/[A-Za-z]/g) ?? []).length < 2) continue
    if (amount <= 0) continue

    items.push({ name, priceSen: amount, qty: qty > 0 ? qty : 1 })
  }

  return { items, charges, totalSen }
}
