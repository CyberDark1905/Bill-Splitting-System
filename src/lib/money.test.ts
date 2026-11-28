import { describe, expect, it } from 'vitest'
import { formatRM, parseMoney, percentOf, splitEvenly } from './money'

describe('parseMoney', () => {
  it('parses common formats into sen', () => {
    expect(parseMoney('12.50')).toBe(1250)
    expect(parseMoney('12,50')).toBe(1250)
    expect(parseMoney('RM 12.5')).toBe(1250)
    expect(parseMoney('12')).toBe(1200)
    expect(parseMoney('0.05')).toBe(5)
    expect(parseMoney('-3.00')).toBe(-300)
    expect(parseMoney('(0.02)')).toBe(-2)
    expect(parseMoney('2.00-')).toBe(-200)
  })
  it('rejects junk', () => {
    expect(parseMoney('abc')).toBeNull()
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('1.234')).toBeNull()
  })
})

describe('formatRM', () => {
  it('formats sen', () => {
    expect(formatRM(1250)).toBe('RM12.50')
    expect(formatRM(5)).toBe('RM0.05')
    expect(formatRM(-200)).toBe('-RM2.00')
    expect(formatRM(123456)).toBe('RM1,234.56')
  })
})

describe('splitEvenly', () => {
  it('always adds back up to the total', () => {
    for (const [total, n] of [[1000, 3], [1, 4], [999, 7], [-100, 3], [0, 5]]) {
      const parts = splitEvenly(total, n)
      expect(parts).toHaveLength(n)
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total)
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1)
    }
  })
  it('gives leftover sen to the first people', () => {
    expect(splitEvenly(1000, 3)).toEqual([334, 333, 333])
    expect(splitEvenly(-100, 3)).toEqual([-34, -33, -33])
  })
})

describe('percentOf', () => {
  it('rounds to the nearest sen', () => {
    expect(percentOf(18555, 10)).toBe(1856)
    expect(percentOf(10000, 6)).toBe(600)
  })
})
