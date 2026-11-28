/**
 * Parse a user- or OCR-supplied amount into integer sen.
 * Accepts "12.50", "12,50", "RM 12.5", "12", "-3.00", "(0.02)".
 * Returns null when the text is not a valid amount.
 */
export function parseMoney(input: string): number | null {
  let s = input.trim().replace(/\s+/g, '').replace(/^rm/i, '')
  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1)
  }
  s = s.replace(/^rm/i, '')
  if (s.startsWith('-')) {
    negative = !negative
    s = s.slice(1)
  }
  s = s.replace(/^rm/i, '')
  if (s.endsWith('-')) {
    negative = !negative
    s = s.slice(0, -1)
  }
  s = s.replace(',', '.')
  const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(s)
  if (!m) return null
  const ringgit = Number(m[1])
  const sen = Number((m[2] ?? '').padEnd(2, '0'))
  const total = ringgit * 100 + sen
  return negative ? -total : total
}

/** 1250 → "RM12.50", -200 → "-RM2.00" */
export function formatRM(sen: number): string {
  const sign = sen < 0 ? '-' : ''
  const abs = Math.abs(Math.round(sen))
  const ringgit = Math.floor(abs / 100)
  const cents = String(abs % 100).padStart(2, '0')
  return `${sign}RM${ringgit.toLocaleString('en-MY')}.${cents}`
}

/** 1250 → "12.50" (for input fields) */
export function senToInput(sen: number): string {
  const sign = sen < 0 ? '-' : ''
  const abs = Math.abs(sen)
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/**
 * Split an amount into `n` parts that differ by at most 1 sen and add back up exactly.
 * Leftover sen go one at a time to the first parts. Works for negative amounts too.
 */
export function splitEvenly(totalSen: number, n: number): number[] {
  if (n <= 0) return []
  const base = Math.trunc(totalSen / n)
  let remainder = totalSen - base * n
  const step = remainder < 0 ? -1 : 1
  return Array.from({ length: n }, () => {
    if (remainder !== 0) {
      remainder -= step
      return base + step
    }
    return base
  })
}

/** Percentage of an amount, rounded to the nearest sen. */
export function percentOf(sen: number, percent: number): number {
  return Math.round((sen * percent) / 100)
}
