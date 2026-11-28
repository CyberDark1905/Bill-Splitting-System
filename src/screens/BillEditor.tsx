import { useEffect, useRef } from 'react'
import { IconCheck, IconChevronLeft, IconChevronRight } from '../components/icons'
import { Button } from '../components/ui'
import { formatDate } from '../lib/summary'
import { useBill } from '../store/useStore'
import Assign from './Assign'
import Items from './Items'
import People from './People'
import Summary from './Summary'

export type Step = 'people' | 'items' | 'assign' | 'summary'

const STEPS: { key: Step; label: string }[] = [
  { key: 'people', label: 'People' },
  { key: 'items', label: 'Items' },
  { key: 'assign', label: 'Match' },
  { key: 'summary', label: 'Summary' },
]

export default function BillEditor({
  billId,
  step,
  onStep,
  onHome,
}: {
  billId: string
  step: Step
  onStep: (s: Step) => void
  onHome: () => void
}) {
  const bill = useBill(billId)
  const headerRef = useRef<HTMLElement>(null)
  const exists = bill !== undefined

  // Expose the sticky header's height so other sticky bars (e.g. the friend picker) can sit right below it.
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    const ro = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--header-h', `${el.getBoundingClientRect().height}px`),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [exists])

  if (!bill) {
    return (
      <div className="p-8 text-center">
        <p className="mb-4 text-muted">This bill no longer exists.</p>
        <Button onClick={onHome}>Back to home</Button>
      </div>
    )
  }

  const index = STEPS.findIndex((s) => s.key === step)
  const next = STEPS[index + 1]
  const prev = STEPS[index - 1]

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-20 border-b border-line bg-canvas/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md"
      >
        <div className="mb-2 flex items-center gap-1">
          <button
            type="button"
            onClick={onHome}
            aria-label="Back to home"
            className="-ml-2 inline-flex size-11 items-center justify-center rounded-xl text-ink transition-colors duration-150 hover:bg-subtle active:bg-line"
          >
            <IconChevronLeft className="size-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base leading-tight font-bold">{bill.title || 'New bill'}</h1>
            <p className="text-xs text-muted">
              {formatDate(bill.date)} · {bill.participants.length} {bill.participants.length === 1 ? 'person' : 'people'}
            </p>
          </div>
        </div>

        {/* Stepper */}
        <nav aria-label="Steps">
          <ol className="grid grid-cols-4 gap-1 rounded-xl bg-line/80 p-1">
            {STEPS.map((s, i) => {
              const done = i < index
              const active = i === index
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => onStep(s.key)}
                    aria-current={active ? 'step' : undefined}
                    className={`flex min-h-11 w-full items-center justify-center gap-1 rounded-lg text-[13px] font-bold transition-colors duration-150 ${
                      active
                        ? 'bg-surface text-brand shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                        : done
                          ? 'text-ink-2 hover:bg-surface/60'
                          : 'text-muted hover:bg-surface/60'
                    }`}
                  >
                    {done ? (
                      <IconCheck className="size-3.5 text-brand" />
                    ) : (
                      <span
                        className={`inline-flex size-4 items-center justify-center rounded-full text-[10px] tabular-nums ${
                          active ? 'bg-brand text-on-brand' : 'bg-line-strong/60 text-ink-2'
                        }`}
                      >
                        {i + 1}
                      </span>
                    )}
                    {s.label}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
      </header>

      <main key={step} className="animate-rise px-4 pt-4">
        {step === 'people' && <People bill={bill} />}
        {step === 'items' && <Items bill={bill} />}
        {step === 'assign' && <Assign bill={bill} />}
        {step === 'summary' && <Summary bill={bill} />}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto flex max-w-md gap-2.5 px-4 py-3">
          <Button className="flex-1" onClick={() => (prev ? onStep(prev.key) : onHome())}>
            <IconChevronLeft className="size-4" />
            {prev ? 'Back' : 'Home'}
          </Button>
          <Button variant="primary" className="flex-[2]" onClick={() => (next ? onStep(next.key) : onHome())}>
            {next ? `Next: ${next.label}` : 'Done'}
            {next ? <IconChevronRight className="size-4" /> : <IconCheck className="size-4" />}
          </Button>
        </div>
      </footer>
    </>
  )
}
