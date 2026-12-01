/**
 * Turn spoken (or dictated / typed) orders into items.
 *
 *   "two teh tarik five sixty nasi lemak twelve fifty milo ais four ringgit"
 *   → 2x Teh Tarik RM5.60 · Nasi Lemak RM12.50 · Milo Ais RM4.00
 *
 * Speech-to-text gives one long run of words with no punctuation, so each price marks the end
 * of an item: words before it are the name, with an optional quantity in front.
 */

export interface SpokenItem {
  name: string
  qty: number
  /** Line total in sen; 0 when no price was heard */
  priceSen: number
  /** The price could be read more than one way (or was missing): highlight it for checking */
  unsure: boolean
}

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
}
const TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
// Quantities people say in Malay even when speaking English.
const MALAY_QTY: Record<string, number> = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, lapan: 8, sembilan: 9, sepuluh: 10 }

const CURRENCY = new Set(['rm', 'ringgit', 'dollar', 'dollars', 'bucks'])
const CENTS = new Set(['sen', 'cent', 'cents'])
const POINT = new Set(['point', 'dot', 'perpuluhan'])
const SEPARATORS = new Set(['next', 'then', 'also', '|'])
const FILLER = new Set(['and', 'for', 'is', 'at', 'costs', 'cost', 'price', 'priced', 'the', 'a', 'an', 'of', 'um', 'uh', 'erm', 'one'])
const TIMES = new Set(['x', 'times', 'pcs', 'pieces', 'piece', 'cups', 'cup', 'glass', 'glasses', 'plates', 'plate'])

// Common speech-to-text mishearings of Malaysian food words.
const FIXES: [RegExp, string][] = [
  [/\b(tea|tay|the|tey)\s+(tarik|tarek)\b/g, 'teh tarik'],
  [/\b(tea|tay|tey)\s+(halia|ice|ais|o|limau)\b/g, 'teh $2'],
  [/\bteh\s+ice\b/g, 'teh ais'],
  [/\bmilo\s+ice\b/g, 'milo ais'],
  [/\bkopi\s+ice\b/g, 'kopi ais'],
  [/\bkopi\s+oh\b/g, 'kopi o'],
  [/\broti\s+(chanai|canay|kanai|chennai|canal)\b/g, 'roti canai'],
  [/\bnasi\s+(le\s*mak|lemack|lamak|lemac)\b/g, 'nasi lemak'],
  [/\b(me|mi|mie)\s+goreng\b/g, 'mee goreng'],
  [/\bmaggie\s+goreng\b/g, 'maggi goreng'],
  [/\bnasi\s+gore(ng|n)\b/g, 'nasi goreng'],
  // "ringgit" and "cents" as English speech services hear them
  [/\bring\s?(?:it|its|get|gets|git|gits|ged)\b/g, 'ringgit'],
  [/\b(?:ringgits|ringet|ringette|ringgut|ringit)\b/g, 'ringgit'],
  [/\b(?:sense|scents?|cent's)\b/g, 'cents'],
  [/\bsens\b/g, 'sen'],
  // "to ringgit" → "two ringgit", "for ringgit" → "four ringgit"
  [/\b(?:to|too)\s+(ringgit|rm)\b/g, 'two $1'],
  [/\bfor\s+ringgit\b(?!\s+\d+[.,]\d)/g, 'four ringgit'],
]

interface Num {
  value: number
  len: number
  /** Written/said as a two-digit number (10-99): can be the cents part of "five sixty" */
  twoDigit: boolean
  /** A tens word followed by a unit ("sixty two") - the unit might belong to the next item */
  compound: boolean
}

function readNumber(t: string[], i: number): Num | null {
  const w = t[i]
  if (w === undefined) return null
  if (/^\d+$/.test(w)) return { value: Number(w), len: 1, twoDigit: w.length === 2, compound: false }
  if (w in TEENS) return { value: TEENS[w], len: 1, twoDigit: true, compound: false }
  if (w in TENS) {
    const u = t[i + 1]
    if (u !== undefined && u in UNITS && UNITS[u] > 0) return { value: TENS[w] + UNITS[u], len: 2, twoDigit: true, compound: true }
    return { value: TENS[w], len: 1, twoDigit: true, compound: false }
  }
  if (w in UNITS && w !== 'o') {
    // "one hundred twenty"
    if (t[i + 1] === 'hundred') {
      const rest = readNumber(t, i + 2)
      const base = UNITS[w] * 100
      if (rest && rest.value < 100) return { value: base + rest.value, len: 2 + rest.len, twoDigit: false, compound: false }
      return { value: base, len: 2, twoDigit: false, compound: false }
    }
    return { value: UNITS[w], len: 1, twoDigit: false, compound: false }
  }
  if (w === 'hundred') return { value: 100, len: 1, twoDigit: false, compound: false }
  return null
}

function isNameWord(w: string | undefined): boolean {
  if (w === undefined) return false
  if (SEPARATORS.has(w) || CURRENCY.has(w) || CENTS.has(w) || POINT.has(w)) return false
  if (/^\d/.test(w)) return false
  if (w in UNITS || w in TEENS || w in TENS || w === 'hundred') return false
  return /[a-z]/.test(w)
}

interface Price {
  sen: number
  len: number
  unsure: boolean
}

/** Try to read a price starting at token i. */
function readPrice(t: string[], i: number): Price | null {
  let j = i
  let currencyFirst = false
  if (CURRENCY.has(t[j] ?? '')) {
    currencyFirst = true
    j++
  }
  // "12.50" written with digits (typed text, or dictation that inserts digits)
  const dec = t[j]?.match(/^(\d{1,5})[.,](\d{1,2})$/)
  if (dec) {
    j++
    if (CURRENCY.has(t[j] ?? '') || CENTS.has(t[j] ?? '')) j++
    return { sen: Number(dec[1]) * 100 + Number(dec[2].padEnd(2, '0')), len: j - i, unsure: false }
  }
  const n = readNumber(t, j)
  if (!n) return null
  j += n.len
  const next = t[j]

  // "twelve ringgit fifty (sen)", "four ringgit", "rm twelve fifty"
  if (CURRENCY.has(next ?? '') || currencyFirst) {
    if (CURRENCY.has(next ?? '')) j++
    if (t[j] === 'and') j++
    // "two ringgit $0.80" / "two ringgit $.80" / "two ringgit .80" (US English writes the cents as dollars)
    const skipRm = t[j] === 'rm' ? 1 : 0
    const cents = t[j + skipRm]?.match(/^0[.,](\d{1,2})$/)
    if (cents) {
      j += skipRm + 1
      if (CENTS.has(t[j] ?? '')) j++
      return { sen: n.value * 100 + Number(cents[1].padEnd(2, '0')), len: j - i, unsure: false }
    }
    const c = readNumber(t, j)
    // "fifteen ringgit three teh o": a single digit after ringgit without "cents" is the next quantity
    if (c && c.value < 100 && (c.twoDigit || CENTS.has(t[j + c.len] ?? ''))) {
      // "two ringgit eighty two ice water": 2.80 then "two ice water" (flagged), not 2.82
      if (c.compound && isNameWord(t[j + c.len])) {
        return { sen: n.value * 100 + Math.floor(c.value / 10) * 10, len: j + 1 - i, unsure: true }
      }
      j += c.len
      if (CENTS.has(t[j] ?? '')) j++
      return { sen: n.value * 100 + c.value, len: j - i, unsure: false }
    }
    return { sen: n.value * 100, len: j - i, unsure: false }
  }
  // "fifty sen" on its own
  if (CENTS.has(next ?? '') && n.value < 100) return { sen: n.value, len: j + 1 - i, unsure: false }
  // "twelve point five (zero)"
  if (POINT.has(next ?? '')) {
    j++
    let digits = ''
    while (digits.length < 2) {
      const d = t[j]
      if (d !== undefined && /^\d+$/.test(d)) {
        digits += d
        j++
      } else if (d !== undefined && d in UNITS) {
        digits += String(UNITS[d])
        j++
      } else break
    }
    if (!digits) return { sen: n.value * 100, len: j - i, unsure: true }
    return { sen: n.value * 100 + Number(digits.slice(0, 2).padEnd(2, '0')), len: j - i, unsure: false }
  }
  // "five sixty" → 5.60, "twelve fifty" → 12.50, "one oh five" → 1.05
  if (n.value < 1000) {
    if (next === 'oh' || next === 'o') {
      const u = t[j + 1]
      if (u !== undefined && u in UNITS) return { sen: n.value * 100 + UNITS[u], len: j + 2 - i, unsure: false }
    }
    const c = readNumber(t, j)
    if (c && c.twoDigit) {
      // "five sixty two teh tarik": is it 5.62 + "teh tarik", or 5.60 + "two teh tarik"?
      // If a name follows the unit word, the unit was most likely the next item's quantity.
      if (c.compound && isNameWord(t[j + c.len])) {
        return { sen: n.value * 100 + Math.floor(c.value / 10) * 10, len: j + 1 - i, unsure: true }
      }
      return { sen: n.value * 100 + c.value, len: j + c.len - i, unsure: false }
    }
  }
  // A lone number after the name ("milo ais four"): whole ringgit, but check it.
  return { sen: n.value * 100, len: j - i, unsure: true }
}

/** Drop filler at the end of a name: "nasi lemak is (twelve fifty)", "roti for (one fifty)". */
function trimFiller(words: string[]): string[] {
  const out = [...words]
  while (out.length && FILLER.has(out[out.length - 1])) out.pop()
  return out
}

function titleCase(s: string): string {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase())
}

export function normaliseSpeech(text: string): string[] {
  let s = ` ${text.toLowerCase()} `
    .replace(/\$\s?[.,](\d)/g, ' rm 0.$1') // "$.80": cents written as dollars with no leading zero
    .replace(/\$\s?(\d)/g, ' rm $1') // "$2.80": US English speech writes ringgit amounts as dollars
    .replace(/(^|\s)[.,](\d)/g, '$1 0.$2') // a bare ".80"
    .replace(/(\d)\s?¢/g, '$1 cents')
  for (const [re, to] of FIXES) s = s.replace(re, to)
  s = s
    .replace(/\brm\s?(\d)/g, 'rm $1') // "rm12" → "rm 12"
    .replace(/(\d)\s?(?:rm|ringgit)\b/g, '$1 ringgit')
    .replace(/(\d+)\s*x\b/g, '$1 x') // "2x" → "2 x"
    .replace(/\bx\s*(\d+)/g, 'x $1')
    .replace(/(\d)[,.](?=\s|$)/g, '$1 |') // "5.60, nasi" / sentence ends
    .replace(/[,;:!?\n]+/g, ' | ')
    .replace(/\.(?!\d)/g, ' | ')
    .replace(/[^a-z0-9.,|\s-]/g, ' ')
    .replace(/-/g, ' ')
    // "to ice water" at the start of an item → "two ice water"
    .replace(/(^|\||\bcents?|\bsen|\bringgit|\d[.,]\d\d)\s+(?:to|too)\s+(?=[a-z])/g, '$1 two ')
  return s.split(/\s+/).filter(Boolean)
}

/** Parse spoken / typed orders into items. */
export function parseSpokenOrders(text: string): SpokenItem[] {
  const t = normaliseSpeech(text)
  const items: SpokenItem[] = []
  let name: string[] = []
  let qty: number | null = null

  const flushWithoutPrice = () => {
    const words = trimFiller(name)
    if (words.length) items.push({ name: titleCase(words.join(' ')), qty: qty ?? 1, priceSen: 0, unsure: true })
    name = []
    qty = null
  }

  for (let i = 0; i < t.length; ) {
    const w = t[i]

    if (SEPARATORS.has(w)) {
      // "Teh tarik, 2.80": punctuation between a name and its price doesn't end the item.
      let k = i + 1
      while (SEPARATORS.has(t[k] ?? '')) k++
      if (name.length && !readPrice(t, k)) flushWithoutPrice()
      i = k
      continue
    }

    // Quantity at the start of an item: "two teh tarik", "2 x roti", "dua milo".
    if (name.length === 0 && qty === null) {
      if (w in MALAY_QTY) {
        qty = MALAY_QTY[w]
        i++
        continue
      }
      const n = readNumber(t, i)
      if (n && n.value > 0 && n.value < 100 && n.len === 1) {
        let k = i + 1
        if (TIMES.has(t[k] ?? '')) k++
        if (isNameWord(t[k])) {
          qty = n.value
          i = k
          continue
        }
      }
    }

    // A price closes the current item.
    if (name.length > 0) {
      const p = readPrice(t, i)
      if (p) {
        // "2 ice water 50 cents each" (or "2 ice water each 50 cents"): a per-item price
        let each = false
        if (name[name.length - 1] === 'each') {
          name.pop()
          each = true
        }
        i += p.len
        if (t[i] === 'each') {
          each = true
          i++
        }
        const q = qty ?? 1
        items.push({ name: titleCase(trimFiller(name).join(' ')), qty: q, priceSen: each ? p.sen * q : p.sen, unsure: p.unsure })
        name = []
        qty = null
        continue
      }
    }

    if (TIMES.has(w) && name.length === 0) {
      i++
      continue
    }
    // Leading filler ("and", "a", "the") doesn't belong in a name; inside a name it's kept ("kopi and roti" is rare).
    if (FILLER.has(w) && name.length === 0) {
      i++
      continue
    }
    // Number words only join a name after it has started ("kopi o", "seven" in "tea seven" is rare).
    if (isNameWord(w) || (name.length > 0 && /^[a-z]+$/.test(w) && !CURRENCY.has(w) && !CENTS.has(w))) name.push(w)
    i++
  }
  flushWithoutPrice()
  return items
}
