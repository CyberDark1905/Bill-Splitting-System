import type { Bill, Charge, Item } from '../types'
import { newId } from './id'
import { percentOf, splitEvenly } from './money'

export interface Portion {
  label: string
  /** What this person pays for it */
  amountSen: number
  /** Full price of the item/charge */
  fullSen: number
  /** How many people share it */
  shareCount: number
}

export interface PersonShare {
  friendId: string
  name: string
  items: Portion[]
  charges: Portion[]
  itemsSen: number
  chargesSen: number
  totalSen: number
}

export interface SplitResult {
  people: PersonShare[]
  subtotalSen: number
  chargesTotalSen: number
  /** subtotal + charges: what the bill should come to */
  grandTotalSen: number
  /** Sum of everyone's totals */
  assignedTotalSen: number
  unassignedItems: Item[]
  unassignedCharges: Charge[]
  /** Everything assigned and the per-person totals add up exactly to the grand total */
  balanced: boolean
}

export function computeSplit(bill: Bill): SplitResult {
  const participantIds = new Set(bill.participants.map((p) => p.id))
  const people: PersonShare[] = bill.participants.map((p) => ({
    friendId: p.id,
    name: p.name,
    items: [],
    charges: [],
    itemsSen: 0,
    chargesSen: 0,
    totalSen: 0,
  }))
  const byId = new Map(people.map((p) => [p.friendId, p]))

  const unassignedItems: Item[] = []
  for (const item of bill.items) {
    const who = item.assignees.filter((id) => participantIds.has(id))
    if (who.length === 0) {
      unassignedItems.push(item)
      continue
    }
    const parts = splitEvenly(item.priceSen, who.length)
    who.forEach((id, i) => {
      const person = byId.get(id)!
      person.items.push({
        label: item.qty > 1 ? `${item.qty}x ${item.name}` : item.name,
        amountSen: parts[i],
        fullSen: item.priceSen,
        shareCount: who.length,
      })
      person.itemsSen += parts[i]
    })
  }

  const unassignedCharges: Charge[] = []
  for (const charge of bill.charges) {
    const who = charge.sharedBy.filter((id) => participantIds.has(id))
    if (who.length === 0) {
      if (charge.amountSen !== 0) unassignedCharges.push(charge)
      continue
    }
    const parts = splitEvenly(charge.amountSen, who.length)
    who.forEach((id, i) => {
      const person = byId.get(id)!
      person.charges.push({
        label: charge.label,
        amountSen: parts[i],
        fullSen: charge.amountSen,
        shareCount: who.length,
      })
      person.chargesSen += parts[i]
    })
  }

  for (const p of people) p.totalSen = p.itemsSen + p.chargesSen

  const subtotalSen = bill.items.reduce((s, i) => s + i.priceSen, 0)
  const chargesTotalSen = bill.charges.reduce((s, c) => s + c.amountSen, 0)
  const grandTotalSen = subtotalSen + chargesTotalSen
  const assignedTotalSen = people.reduce((s, p) => s + p.totalSen, 0)

  return {
    people,
    subtotalSen,
    chargesTotalSen,
    grandTotalSen,
    assignedTotalSen,
    unassignedItems,
    unassignedCharges,
    balanced:
      unassignedItems.length === 0 &&
      unassignedCharges.length === 0 &&
      assignedTotalSen === grandTotalSen,
  }
}

/** Recalculate percentage charges (e.g. Service 10%) from the current items total. */
export function syncPercentCharges(bill: Bill): Bill {
  if (!bill.charges.some((c) => c.percent != null)) return bill
  const subtotal = bill.items.reduce((s, i) => s + i.priceSen, 0)
  let changed = false
  const charges = bill.charges.map((c) => {
    if (c.percent == null) return c
    const amountSen = percentOf(subtotal, c.percent)
    if (amountSen === c.amountSen) return c
    changed = true
    return { ...c, amountSen }
  })
  return changed ? { ...bill, charges } : bill
}

/** "3x Teh Ais RM9.00" → three "Teh Ais" items of RM3.00 each (leftover sen on the first ones). */
export function splitQuantity(item: Item): Item[] {
  if (item.qty <= 1) return [item]
  const parts = splitEvenly(item.priceSen, item.qty)
  return parts.map((priceSen, i) => ({
    id: i === 0 ? item.id : newId(),
    name: item.name,
    priceSen,
    qty: 1,
    assignees: [],
  }))
}
