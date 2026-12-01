import { IconChevronRight, IconMoon, IconPhone, IconPlus, IconReceipt, IconSun, IconTrash } from '../components/icons'
import type { ThemeChoice } from '../lib/theme'
import { Avatar, IconButton, Progress } from '../components/ui'
import { formatRM } from '../lib/money'
import { computeSplit } from '../lib/split'
import { formatDate } from '../lib/summary'
import { useStore } from '../store/useStore'
import type { Step } from './BillEditor'

const THEMES: { key: ThemeChoice; label: string; Icon: typeof IconSun }[] = [
  { key: 'light', label: 'Light mode', Icon: IconSun },
  { key: 'dark', label: 'Dark mode', Icon: IconMoon },
  { key: 'system', label: 'Match phone setting', Icon: IconPhone },
]

export default function Home({
  onOpen,
  theme,
  onTheme,
}: {
  onOpen: (id: string, step: Step) => void
  theme: ThemeChoice
  onTheme: (t: ThemeChoice) => void
}) {
  const bills = useStore((s) => s.bills)
  const createBill = useStore((s) => s.createBill)
  const deleteBill = useStore((s) => s.deleteBill)

  const rows = bills.map((bill) => {
    const result = computeSplit(bill)
    const owers = result.people.filter((p) => p.friendId !== bill.payerId && p.totalSen !== 0)
    const paidCount = owers.filter((p) => bill.paid[p.friendId]).length
    const outstanding = owers.filter((p) => !bill.paid[p.friendId]).reduce((s, p) => s + p.totalSen, 0)
    return { bill, result, owers, paidCount, outstanding }
  })
  const totalOutstanding = rows.reduce((s, r) => s + r.outstanding, 0)
  const openBills = rows.filter((r) => r.outstanding > 0).length
  const owingPeople = rows.reduce((s, r) => s + (r.owers.length - r.paidCount), 0)

  return (
    <div className="animate-rise px-4 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-6 flex items-center gap-3">
        <img src="/icon.svg" alt="" className="size-10 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg leading-6 font-semibold">Split Bill</h1>
          <p className="truncate text-[13px] leading-5 text-muted">Get paid back after makan</p>
        </div>
        <div role="group" aria-label="Appearance" className="flex shrink-0 rounded-xl border border-line bg-surface p-0.5">
          {THEMES.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={theme === key}
              onClick={() => onTheme(key)}
              className={`inline-flex size-11 items-center justify-center rounded-[10px] transition-colors duration-150 ${
                theme === key ? 'bg-ink text-surface' : 'text-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              <Icon className="size-[18px]" />
            </button>
          ))}
        </div>
      </header>

      {/* Balance block */}
      {/* Balance: printed like the bottom of a receipt */}
      <section aria-labelledby="owed-heading">
        <div className="slip-shadow">
          <div className="slip rounded-t-2xl px-5 pt-5">
            <p id="owed-heading" className="text-[13px] leading-5 text-paper-muted">
              Owed to you
            </p>
            <p className="mt-2 font-mono text-[40px] leading-none font-medium tracking-[-0.02em] tabular-nums">
              {formatRM(totalOutstanding)}
            </p>
            <dl className="slip-rule mt-5 space-y-1 pt-4 text-sm leading-5">
              <div className="flex items-baseline gap-2">
                <dt className="text-paper-muted">Unsettled bills</dt>
                <span aria-hidden="true" className="flex-1 translate-y-[-3px] border-b border-dotted border-paper-line" />
                <dd className="font-mono tabular-nums">{openBills}</dd>
              </div>
              <div className="flex items-baseline gap-2">
                <dt className="text-paper-muted">People yet to pay</dt>
                <span aria-hidden="true" className="flex-1 translate-y-[-3px] border-b border-dotted border-paper-line" />
                <dd className="font-mono tabular-nums">{owingPeople}</dd>
              </div>
            </dl>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpen(createBill(), 'people')}
          className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-base font-medium text-on-brand transition-[background-color,transform] duration-150 ease-(--ease-out-soft) hover:bg-brand-press active:scale-[0.98]"
        >
          <IconPlus className="size-5" />
          New bill
        </button>
      </section>

      <div className="mt-8 mb-3 flex items-baseline justify-between px-1">
        <h2 className="text-base font-semibold">Recent bills</h2>
        {bills.length > 0 && <span className="text-[13px] text-muted">{bills.length} total</span>}
      </div>

      {bills.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-subtle text-muted">
            <IconReceipt className="size-6" />
          </div>
          <p className="font-semibold">No bills yet</p>
          <p className="mt-1 max-w-[16rem] text-sm text-muted">Tap New bill after your next makan session.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map(({ bill, result, owers, paidCount }) => {
            const allPaid = owers.length > 0 && paidCount === owers.length
            const pct = owers.length ? (paidCount / owers.length) * 100 : 0
            return (
              <li key={bill.id} className="flex items-stretch rounded-2xl border border-line bg-surface">
                <button
                  type="button"
                  className="min-w-0 flex-1 rounded-l-2xl p-4 pr-1 text-left transition-colors duration-150 hover:bg-subtle/60 active:bg-subtle"
                  onClick={() => onOpen(bill.id, bill.items.length ? 'summary' : 'people')}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[15px] font-medium">{bill.title || 'Untitled bill'}</div>
                      <div className="text-[13px] text-muted">
                        {formatDate(bill.date)} · {bill.participants.length} people
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 text-[15px] font-medium font-mono tabular-nums">
                      {formatRM(result.grandTotalSen)}
                      <IconChevronRight className="size-4 text-muted" />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex -space-x-1.5">
                      {bill.participants.slice(0, 6).map((p, i) => (
                        <Avatar key={p.id} name={p.name} index={i} size="sm" className="ring-2 ring-surface" />
                      ))}
                      {bill.participants.length > 6 && (
                        <span className="inline-flex size-7 items-center justify-center rounded-full bg-subtle text-[11px] font-medium text-ink-2 ring-2 ring-surface">
                          +{bill.participants.length - 6}
                        </span>
                      )}
                    </div>
                    {owers.length > 0 && (
                      <span className={`text-[13px] font-medium ${allPaid ? 'text-brand-ink' : 'text-owed'}`}>
                        {allPaid ? 'Settled' : `${owers.length - paidCount} still owe`}
                      </span>
                    )}
                  </div>
                  {owers.length > 0 && (
                    <div className="mt-3">
                      <Progress value={pct} label={`${paidCount} of ${owers.length} paid back`} />
                    </div>
                  )}
                </button>
                <IconButton
                  label={`Delete ${bill.title || 'untitled bill'}`}
                  className="m-1.5 hover:bg-owed-soft hover:text-owed"
                  onClick={() => {
                    if (confirm(`Delete "${bill.title || 'Untitled bill'}"? This can't be undone.`)) deleteBill(bill.id)
                  }}
                >
                  <IconTrash className="size-[18px]" />
                </IconButton>
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-10 mb-4 text-center text-xs text-muted">
        Version {__APP_VERSION__} ·{' '}
        {new Date(__BUILD_DATE__).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </p>
    </div>
  )
}
