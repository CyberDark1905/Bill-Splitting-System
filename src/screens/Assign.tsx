import { useState } from 'react'
import { IconCheck, IconChevronDown, IconSplit } from '../components/icons'
import { Avatar, Banner, Card, Checkbox, Progress, SectionTitle, tone } from '../components/ui'
import { formatRM, splitEvenly } from '../lib/money'
import { computeSplit } from '../lib/split'
import { useStore } from '../store/useStore'
import type { Bill, Charge } from '../types'

export default function Assign({ bill }: { bill: Bill }) {
  const toggleAssign = useStore((s) => s.toggleAssign)
  const splitItemQuantity = useStore((s) => s.splitItemQuantity)
  const updateCharge = useStore((s) => s.updateCharge)
  const updateItem = useStore((s) => s.updateItem)

  const [selected, setSelected] = useState<string[]>([])
  const [hint, setHint] = useState(false)
  const [openCharge, setOpenCharge] = useState<string | null>(null)

  if (bill.participants.length === 0) {
    return <Empty text="Add people on step 1 first." />
  }
  if (bill.items.length === 0) {
    return <Empty text="Add or scan items on step 2 first." />
  }

  const result = computeSplit(bill)
  const indexOf = new Map(bill.participants.map((p, i) => [p.id, i]))
  const nameOf = new Map(bill.participants.map((p) => [p.id, p.name]))
  const totalOf = new Map(result.people.map((p) => [p.friendId, p.totalSen]))
  const matched = bill.items.length - result.unassignedItems.length
  const unassignedSen = result.unassignedItems.reduce((s, i) => s + i.priceSen, 0)
  const chargesOnly = result.people.filter((p) => p.items.length === 0 && p.charges.length > 0)

  const toggleSelected = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const onItemTap = (itemId: string) => {
    if (selected.length === 0) {
      setHint(true)
      setTimeout(() => setHint(false), 1500)
      return
    }
    toggleAssign(bill.id, itemId, selected)
  }

  return (
    <div className="space-y-3">
      {/* Friend picker */}
      <div className="sticky top-[var(--header-h,7rem)] z-10 -mx-4 -mt-4 border-b border-line bg-canvas/95 px-4 pt-3 pb-3 backdrop-blur-md">
        <p className="mb-2 text-xs font-medium text-muted">Who's this for?</p>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
          {bill.participants.map((p, i) => {
            const isSel = selected.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleSelected(p.id)}
                aria-pressed={isSel}
                className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full py-1 pr-4 pl-1 ring-1 transition-[background-color,color,box-shadow] duration-150 ${
                  isSel ? `${tone(i).solid} ring-2` : 'bg-surface text-ink ring-line-strong hover:bg-subtle'
                }`}
              >
                <Avatar name={p.name} index={i} size="md" className={isSel ? 'ring-2 ring-white/80' : ''} />
                <span className="text-left leading-tight">
                  <span className="block text-sm font-medium">{p.name}</span>
                  <span className={`block text-xs font-medium font-mono tabular-nums ${isSel ? 'text-white/90' : 'text-muted'}`}>
                    {formatRM(totalOf.get(p.id) ?? 0)}
                  </span>
                </span>
                {isSel && <IconCheck className="size-4" />}
              </button>
            )
          })}
        </div>
        <p
          aria-live="polite"
          className={`mt-2 text-[13px] transition-colors duration-150 ${hint ? 'font-medium text-owed' : 'text-muted'}`}
        >
          {selected.length === 0
            ? 'Pick a friend above, then tap their items.'
            : selected.length === 1
              ? `Tap items for ${nameOf.get(selected[0])}. Tap again to remove.`
              : `Tap items shared by these ${selected.length} people.`}
        </p>
      </div>

      {/* Progress */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">
            {matched} of {bill.items.length} items matched
          </span>
          {unassignedSen > 0 ? (
            <span className="font-medium text-warn">{formatRM(unassignedSen)} left</span>
          ) : (
            <span className="flex items-center gap-1 font-medium text-brand">
              <IconCheck className="size-4" /> All done
            </span>
          )}
        </div>
        <Progress value={(matched / bill.items.length) * 100} label="Items matched" />
      </div>

      {/* Items */}
      <ul className="space-y-2">
        {bill.items.map((item) => {
          const who = item.assignees.filter((id) => indexOf.has(id))
          const parts = who.length ? splitEvenly(item.priceSen, who.length) : []
          const unassigned = who.length === 0
          return (
            <li key={item.id}>
              <div
                role="button"
                tabIndex={0}
                aria-label={`${item.name}, ${formatRM(item.priceSen)}${
                  unassigned ? ', not matched' : `, for ${who.map((id) => nameOf.get(id)).join(', ')}`
                }`}
                onClick={() => onItemTap(item.id)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onItemTap(item.id))}
                className={`relative overflow-hidden rounded-2xl border bg-surface p-4 transition-[background-color,border-color,transform] duration-150 select-none active:scale-[0.99] ${
                  unassigned ? 'border-warn-line hover:bg-warn-soft/40' : 'border-line hover:bg-subtle/50'
                }`}
              >
                {unassigned && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-amber-400" />}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium">
                      {item.qty > 1 && <span className="text-muted">{item.qty}× </span>}
                      {item.name}
                    </div>
                    {who.length > 1 && (
                      <div className="text-[13px] text-muted">
                        Shared by {who.length} · {formatRM(parts[0])} each
                      </div>
                    )}
                    {unassigned && <div className="text-[13px] font-medium text-warn">Not matched yet</div>}
                  </div>
                  <div className="shrink-0 text-[15px] font-medium font-mono tabular-nums">{formatRM(item.priceSen)}</div>
                </div>

                {(who.length > 0 || item.qty > 1) && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {who.map((id) => (
                      <span
                        key={id}
                        className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-xs font-medium ring-1 ${tone(indexOf.get(id)!).soft}`}
                      >
                        <Avatar name={nameOf.get(id)!} index={indexOf.get(id)!} size="xs" />
                        {nameOf.get(id)}
                      </span>
                    ))}
                    <span className="flex-1" />
                    {who.length > 0 && (
                      <button
                        type="button"
                        aria-label={`Clear people from ${item.name}`}
                        className="min-h-11 rounded-xl px-3 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
                        onClick={(e) => {
                          e.stopPropagation()
                          updateItem(bill.id, item.id, { assignees: [] })
                        }}
                      >
                        Clear
                      </button>
                    )}
                    {item.qty > 1 && (
                      <button
                        type="button"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle"
                        onClick={(e) => {
                          e.stopPropagation()
                          splitItemQuantity(bill.id, item.id)
                        }}
                      >
                        <IconSplit className="size-4" />
                        Split into {item.qty}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {/* Charges */}
      {bill.charges.length > 0 && (
        <Card>
          <SectionTitle hint="Tap a charge to choose who shares it">Service, tax & discounts</SectionTitle>
          <ul className="-mx-1 space-y-1">
            {bill.charges.map((c) => (
              <ChargeRow
                key={c.id}
                charge={c}
                bill={bill}
                open={openCharge === c.id}
                onToggleOpen={() => setOpenCharge((o) => (o === c.id ? null : c.id))}
                onChange={(sharedBy) => updateCharge(bill.id, c.id, { sharedBy })}
              />
            ))}
          </ul>
        </Card>
      )}

      {chargesOnly.length > 0 && (
        <Banner tone="info">
          <b className="text-ink">{chargesOnly.map((p) => p.name).join(', ')}</b> {chargesOnly.length === 1 ? 'has' : 'have'}{' '}
          no items but {chargesOnly.length === 1 ? 'is' : 'are'} sharing tax/service. Untick them above if that's not right.
        </Banner>
      )}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-line-strong bg-surface p-8 text-center text-muted">{text}</p>
}

function ChargeRow({
  charge,
  bill,
  open,
  onToggleOpen,
  onChange,
}: {
  charge: Charge
  bill: Bill
  open: boolean
  onToggleOpen: () => void
  onChange: (sharedBy: string[]) => void
}) {
  const ids = bill.participants.map((p) => p.id)
  const who = charge.sharedBy.filter((id) => ids.includes(id))
  const each = who.length ? splitEvenly(charge.amountSen, who.length)[0] : 0
  const excluded = bill.participants.filter((p) => !who.includes(p.id))

  return (
    <li className={`rounded-xl transition-colors duration-150 ${open ? 'border border-line bg-subtle/60' : 'border border-transparent'}`}>
      <button
        type="button"
        aria-expanded={open}
        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 hover:bg-subtle/70"
        onClick={onToggleOpen}
      >
        <div className="min-w-0">
          <div className="text-[15px] font-medium">{charge.label}</div>
          <div className={`text-[13px] ${who.length === 0 ? 'font-medium text-owed' : 'text-muted'}`}>
            {who.length === 0
              ? 'Nobody selected'
              : `${who.length} ${who.length === 1 ? 'person' : 'people'} · ${formatRM(each)} each`}
          </div>
          {excluded.length > 0 && who.length > 0 && (
            <div className="text-[13px] text-muted">Not: {excluded.map((p) => p.name).join(', ')}</div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[15px] font-medium font-mono tabular-nums">{formatRM(charge.amountSen)}</span>
          <IconChevronDown className={`size-4 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="px-3 pb-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink-2">Split between how many people?</span>
            <div className="flex gap-1">
              {[
                { label: 'All', value: ids },
                { label: 'None', value: [] as string[] },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  className="min-h-11 rounded-xl border border-line-strong bg-surface px-3.5 text-[13px] font-medium transition-colors duration-150 hover:bg-subtle"
                  onClick={() => onChange(b.value)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          <ul className="grid grid-cols-2 gap-1.5">
            {bill.participants.map((p, i) => {
              const checked = who.includes(p.id)
              const toggle = () => onChange(checked ? who.filter((x) => x !== p.id) : [...who, p.id])
              return (
                <li key={p.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={checked}
                    aria-label={`${p.name} shares ${charge.label}`}
                    onClick={toggle}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle())}
                    className={`flex min-h-12 items-center gap-2 rounded-xl border bg-surface px-2.5 transition-colors duration-150 ${
                      checked ? 'border-brand-line' : 'border-line'
                    }`}
                  >
                    <Avatar name={p.name} index={i} size="sm" muted={!checked} />
                    <span className={`min-w-0 flex-1 truncate text-sm font-medium ${checked ? 'text-ink' : 'text-muted line-through'}`}>
                      {p.name}
                    </span>
                    <span onClick={(e) => e.stopPropagation()}>
                      <Checkbox checked={checked} label={`${p.name} shares ${charge.label}`} onChange={toggle} />
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-[13px] leading-5 text-muted">
            Untick anyone who shouldn't pay this, e.g. someone who only had plain water.
          </p>
        </div>
      )}
    </li>
  )
}
