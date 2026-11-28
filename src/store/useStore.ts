import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { newId } from '../lib/id'
import { splitQuantity, syncPercentCharges } from '../lib/split'
import type { Bill, Charge, Friend, Item } from '../types'

function today(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

interface State {
  friends: Friend[]
  bills: Bill[]
  /** The saved friend who is "you" (auto-added as payer on new bills) */
  meId: string | null

  addFriend: (name: string) => Friend
  renameFriend: (id: string, name: string) => void
  removeFriend: (id: string) => void

  createBill: () => string
  deleteBill: (id: string) => void
  updateBill: (id: string, patch: Partial<Bill>) => void

  toggleParticipant: (billId: string, friend: Friend) => void
  setPayer: (billId: string, friendId: string) => void

  addItems: (billId: string, items: Omit<Item, 'id' | 'assignees'>[]) => void
  updateItem: (billId: string, itemId: string, patch: Partial<Item>) => void
  removeItem: (billId: string, itemId: string) => void
  splitItemQuantity: (billId: string, itemId: string) => void
  /** Toggle the selected friends on an item: if all are already on it, remove them; otherwise add them. */
  toggleAssign: (billId: string, itemId: string, friendIds: string[]) => void

  addCharges: (billId: string, charges: Omit<Charge, 'id' | 'sharedBy'>[]) => void
  updateCharge: (billId: string, chargeId: string, patch: Partial<Charge>) => void
  removeCharge: (billId: string, chargeId: string) => void

  setPaid: (billId: string, friendId: string, paid: boolean) => void
}

export const useStore = create<State>()(
  persist(
    (set, get) => {
      // Every bill change also re-syncs percentage charges, so "Service 10%" follows the items total.
      const mapBill = (billId: string, fn: (b: Bill) => Bill) =>
        set((s) => ({ bills: s.bills.map((b) => (b.id === billId ? syncPercentCharges(fn(b)) : b)) }))

      return {
        friends: [],
        bills: [],
        meId: null,

        addFriend: (name) => {
          const trimmed = name.trim()
          const existing = get().friends.find((f) => f.name.toLowerCase() === trimmed.toLowerCase())
          if (existing) return existing
          const friend = { id: newId(), name: trimmed }
          set((s) => ({ friends: [...s.friends, friend] }))
          return friend
        },
        renameFriend: (id, name) =>
          set((s) => ({
            friends: s.friends.map((f) => (f.id === id ? { ...f, name } : f)),
            // Also rename on bills that are still unpaid, so the copy text uses the new name.
            bills: s.bills.map((b) => ({
              ...b,
              participants: b.participants.map((p) => (p.id === id ? { ...p, name } : p)),
            })),
          })),
        removeFriend: (id) => set((s) => ({ friends: s.friends.filter((f) => f.id !== id) })),

        createBill: () => {
          const id = newId()
          // The person using the app usually pays, so start every bill with "Me" as payer.
          // Rename "Me" to your own name on the People screen if you like.
          let me = get().friends.find((f) => f.id === get().meId)
          if (!me) {
            me = get().addFriend('Me')
            set({ meId: me.id })
          }
          const bill: Bill = {
            id,
            title: '',
            date: today(),
            participants: [{ ...me }],
            payerId: me.id,
            items: [],
            charges: [],
            receiptTotalSen: null,
            paid: {},
            includePayerInText: false,
            createdAt: Date.now(),
          }
          set((s) => ({ bills: [bill, ...s.bills] }))
          return id
        },
        deleteBill: (id) => set((s) => ({ bills: s.bills.filter((b) => b.id !== id) })),
        updateBill: (id, patch) => mapBill(id, (b) => ({ ...b, ...patch })),

        toggleParticipant: (billId, friend) =>
          mapBill(billId, (b) => {
            const isIn = b.participants.some((p) => p.id === friend.id)
            if (isIn) {
              return {
                ...b,
                participants: b.participants.filter((p) => p.id !== friend.id),
                payerId: b.payerId === friend.id ? null : b.payerId,
                items: b.items.map((i) => ({ ...i, assignees: i.assignees.filter((a) => a !== friend.id) })),
                charges: b.charges.map((c) => ({ ...c, sharedBy: c.sharedBy.filter((a) => a !== friend.id) })),
              }
            }
            return {
              ...b,
              participants: [...b.participants, { ...friend }],
              // New people share every charge by default; untick them on the Assign screen.
              charges: b.charges.map((c) => ({ ...c, sharedBy: [...c.sharedBy, friend.id] })),
            }
          }),
        setPayer: (billId, friendId) => mapBill(billId, (b) => ({ ...b, payerId: friendId })),

        addItems: (billId, items) =>
          mapBill(billId, (b) => ({
            ...b,
            items: [...b.items, ...items.map((i) => ({ ...i, id: newId(), assignees: [] }))],
          })),
        updateItem: (billId, itemId, patch) =>
          mapBill(billId, (b) => ({
            ...b,
            items: b.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
          })),
        removeItem: (billId, itemId) =>
          mapBill(billId, (b) => ({ ...b, items: b.items.filter((i) => i.id !== itemId) })),
        splitItemQuantity: (billId, itemId) =>
          mapBill(billId, (b) => ({
            ...b,
            items: b.items.flatMap((i) => (i.id === itemId ? splitQuantity(i) : [i])),
          })),
        toggleAssign: (billId, itemId, friendIds) =>
          mapBill(billId, (b) => ({
            ...b,
            items: b.items.map((i) => {
              if (i.id !== itemId) return i
              const allOn = friendIds.every((id) => i.assignees.includes(id))
              const assignees = allOn
                ? i.assignees.filter((a) => !friendIds.includes(a))
                : [...i.assignees, ...friendIds.filter((id) => !i.assignees.includes(id))]
              return { ...i, assignees }
            }),
          })),

        addCharges: (billId, charges) =>
          mapBill(billId, (b) => ({
            ...b,
            charges: [
              ...b.charges,
              ...charges.map((c) => ({ ...c, id: newId(), sharedBy: b.participants.map((p) => p.id) })),
            ],
          })),
        updateCharge: (billId, chargeId, patch) =>
          mapBill(billId, (b) => ({
            ...b,
            charges: b.charges.map((c) => (c.id === chargeId ? { ...c, ...patch } : c)),
          })),
        removeCharge: (billId, chargeId) =>
          mapBill(billId, (b) => ({ ...b, charges: b.charges.filter((c) => c.id !== chargeId) })),

        setPaid: (billId, friendId, paid) =>
          mapBill(billId, (b) => ({ ...b, paid: { ...b.paid, [friendId]: paid } })),
      }
    },
    {
      name: 'split-bill',
      version: 2,
      // v1 → v2: charges added with the quick buttons ("Service 10%", "SST 6%", "SST 8%")
      // become percentage charges so they follow the items total.
      migrate: (persisted, version) => {
        const state = persisted as State
        if (version < 2 && state?.bills) {
          state.bills = state.bills.map((b) =>
            syncPercentCharges({
              ...b,
              charges: b.charges.map((c) => {
                const m = /^(?:Service|SST) (\d+(?:\.\d+)?)%$/.exec(c.label)
                return m && c.percent == null ? { ...c, percent: Number(m[1]) } : c
              }),
            }),
          )
        }
        return state
      },
    },
  ),
)

export function useBill(id: string): Bill | undefined {
  return useStore((s) => s.bills.find((b) => b.id === id))
}
