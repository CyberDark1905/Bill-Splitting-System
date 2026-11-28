import { describe, expect, it } from 'vitest'
import type { Bill } from '../types'
import { computeSplit, splitQuantity, syncPercentCharges } from './split'
import { buildSummary } from './summary'

function makeBill(partial: Partial<Bill>): Bill {
  return {
    id: 'b1',
    title: 'Dinner @ Mamak',
    date: '2026-11-28',
    participants: [
      { id: 'me', name: 'Me' },
      { id: 'ali', name: 'Ali' },
      { id: 'abu', name: 'Abu' },
      { id: 'siti', name: 'Siti' },
    ],
    payerId: 'me',
    items: [],
    charges: [],
    receiptTotalSen: null,
    paid: {},
    includePayerInText: false,
    createdAt: 0,
    ...partial,
  }
}

describe('computeSplit', () => {
  it('gives single items to one person and shares shared items', () => {
    const bill = makeBill({
      items: [
        { id: 'i1', name: 'Nasi Lemak', priceSen: 1200, qty: 1, assignees: ['ali'] },
        { id: 'i2', name: 'Milo Jug', priceSen: 1000, qty: 1, assignees: ['ali', 'abu', 'me'] },
      ],
    })
    const r = computeSplit(bill)
    const ali = r.people.find((p) => p.friendId === 'ali')!
    const abu = r.people.find((p) => p.friendId === 'abu')!
    const me = r.people.find((p) => p.friendId === 'me')!
    expect(ali.totalSen).toBe(1200 + 334)
    expect(abu.totalSen).toBe(333)
    expect(me.totalSen).toBe(333)
    expect(r.assignedTotalSen).toBe(2200)
    expect(r.balanced).toBe(true)
  })

  it('splits each charge only among the people ticked for it', () => {
    const bill = makeBill({
      items: [
        { id: 'i1', name: 'Nasi Lemak', priceSen: 1200, qty: 1, assignees: ['ali'] },
        { id: 'i2', name: 'Mee Goreng', priceSen: 1000, qty: 1, assignees: ['abu'] },
        { id: 'i3', name: 'Roti', priceSen: 300, qty: 1, assignees: ['me'] },
        { id: 'i4', name: 'Plain Water', priceSen: 50, qty: 1, assignees: ['siti'] },
      ],
      charges: [
        // Siti only had water, so she's unticked
        { id: 'c1', label: 'Service 10%', amountSen: 255, sharedBy: ['me', 'ali', 'abu'] },
        { id: 'c2', label: 'SST 6%', amountSen: 153, sharedBy: ['me', 'ali', 'abu'] },
      ],
    })
    const r = computeSplit(bill)
    const siti = r.people.find((p) => p.friendId === 'siti')!
    expect(siti.totalSen).toBe(50)
    expect(siti.chargesSen).toBe(0)
    expect(r.grandTotalSen).toBe(2550 + 408)
    expect(r.assignedTotalSen).toBe(r.grandTotalSen)
    expect(r.balanced).toBe(true)
  })

  it('handles discounts as negative charges', () => {
    const bill = makeBill({
      items: [{ id: 'i1', name: 'Set', priceSen: 3000, qty: 1, assignees: ['ali', 'abu'] }],
      charges: [{ id: 'c1', label: 'Discount', amountSen: -301, sharedBy: ['ali', 'abu'] }],
    })
    const r = computeSplit(bill)
    expect(r.people.find((p) => p.friendId === 'ali')!.totalSen).toBe(1500 - 151)
    expect(r.people.find((p) => p.friendId === 'abu')!.totalSen).toBe(1500 - 150)
    expect(r.balanced).toBe(true)
  })

  it('reports unassigned items and charges', () => {
    const bill = makeBill({
      items: [{ id: 'i1', name: 'Mystery', priceSen: 500, qty: 1, assignees: [] }],
      charges: [{ id: 'c1', label: 'SST', amountSen: 30, sharedBy: [] }],
    })
    const r = computeSplit(bill)
    expect(r.unassignedItems).toHaveLength(1)
    expect(r.unassignedCharges).toHaveLength(1)
    expect(r.balanced).toBe(false)
  })

  it('ignores assignees who were removed from the bill', () => {
    const bill = makeBill({
      items: [{ id: 'i1', name: 'Teh', priceSen: 300, qty: 1, assignees: ['ghost', 'ali'] }],
    })
    const r = computeSplit(bill)
    expect(r.people.find((p) => p.friendId === 'ali')!.totalSen).toBe(300)
  })

  it('a 10-person bill always adds up to the sen', () => {
    const participants = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
    const ids = participants.map((p) => p.id)
    const bill = makeBill({
      participants,
      payerId: 'p0',
      items: [
        ...ids.map((id, i) => ({ id: `i${i}`, name: `Food ${i}`, priceSen: 987 + i * 113, qty: 1, assignees: [id] })),
        { id: 'shared', name: 'Platter', priceSen: 4999, qty: 1, assignees: ids.slice(0, 7) },
      ],
      charges: [
        { id: 'svc', label: 'Service 10%', amountSen: 1777, sharedBy: ids },
        { id: 'sst', label: 'SST 6%', amountSen: 1173, sharedBy: ids.slice(1) },
        { id: 'rnd', label: 'Rounding', amountSen: -2, sharedBy: ids },
      ],
    })
    const r = computeSplit(bill)
    expect(r.assignedTotalSen).toBe(r.grandTotalSen)
    expect(r.balanced).toBe(true)
  })
})

describe('syncPercentCharges', () => {
  it('keeps % charges in step with the items total and leaves fixed ones alone', () => {
    const bill = makeBill({
      items: [
        { id: 'i1', name: 'A', priceSen: 3550, qty: 1, assignees: [] },
        { id: 'i2', name: 'B', priceSen: 1200, qty: 1, assignees: [] },
      ],
      charges: [
        { id: 'c1', label: 'Service 10%', amountSen: 355, percent: 10, sharedBy: [] },
        { id: 'c2', label: 'SST 6%', amountSen: 213, percent: 6, sharedBy: [] },
        { id: 'c3', label: 'Discount', amountSen: -200, sharedBy: [] },
      ],
    })
    const synced = syncPercentCharges(bill)
    expect(synced.charges.map((c) => c.amountSen)).toEqual([475, 285, -200])
    expect(syncPercentCharges(synced)).toBe(synced)
  })
})

describe('splitQuantity', () => {
  it('breaks 3x into 3 separate unassigned items', () => {
    const parts = splitQuantity({ id: 'x', name: 'Teh Ais', priceSen: 900, qty: 3, assignees: ['ali'] })
    expect(parts).toHaveLength(3)
    expect(parts.map((p) => p.priceSen)).toEqual([300, 300, 300])
    expect(parts.every((p) => p.qty === 1 && p.assignees.length === 0)).toBe(true)
  })
  it('keeps the total exact when it does not divide evenly', () => {
    const parts = splitQuantity({ id: 'x', name: 'Kopi', priceSen: 1000, qty: 3, assignees: [] })
    expect(parts.reduce((s, p) => s + p.priceSen, 0)).toBe(1000)
  })
})

describe('buildSummary', () => {
  it('produces the copy/paste text', () => {
    const bill = makeBill({
      items: [
        { id: 'i1', name: 'Nasi Lemak', priceSen: 1200, qty: 1, assignees: ['ali'] },
        { id: 'i2', name: 'Teh Ais', priceSen: 350, qty: 1, assignees: ['ali'] },
        { id: 'i3', name: 'Mee Goreng', priceSen: 1000, qty: 1, assignees: ['abu'] },
        { id: 'i4', name: 'Milo', priceSen: 600, qty: 1, assignees: ['abu', 'me'] },
        { id: 'i5', name: 'Plain Water', priceSen: 50, qty: 1, assignees: ['siti'] },
      ],
      charges: [{ id: 'c1', label: 'Service', amountSen: 300, sharedBy: ['me', 'ali', 'abu'] }],
    })
    const text = buildSummary(bill, computeSplit(bill))
    expect(text).toBe(
      [
        'Dinner @ Mamak – 28 Nov 2026',
        '',
        'Ali: Nasi Lemak (*RM12.00*) + Teh Ais (*RM3.50*) + Tax/Service (*RM1.00*) = *RM16.50*',
        '',
        'Abu: Mee Goreng (*RM10.00*) + Milo (½ of RM6.00 = *RM3.00*) + Tax/Service (*RM1.00*) = *RM14.00*',
        '',
        'Siti: Plain Water (*RM0.50*) = *RM0.50*',
        '',
        'Total: *RM35.00*',
        'Please pay me 🙏',
      ].join('\n'),
    )
  })

  it('includes the payer when toggled on, without a doubled "Me (me)"', () => {
    const bill = makeBill({
      includePayerInText: true,
      items: [{ id: 'i1', name: 'Roti', priceSen: 300, qty: 1, assignees: ['me'] }],
    })
    expect(buildSummary(bill, computeSplit(bill))).toContain('Me: Roti (*RM3.00*) = *RM3.00*')

    const named = makeBill({
      includePayerInText: true,
      participants: [{ id: 'me', name: 'Aisyah' }],
      items: [{ id: 'i1', name: 'Roti', priceSen: 300, qty: 1, assignees: ['me'] }],
    })
    const text = buildSummary(named, computeSplit(named))
    expect(text).toContain('Aisyah (me): Roti (*RM3.00*) = *RM3.00*')
    expect(text).toContain('Please pay Aisyah 🙏')
  })
})
