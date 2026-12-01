import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { parseMoney, senToInput } from '../lib/money'

/* ------------------------------------------------------------------ */
/* Person accent colours. 700 shades so white initials stay ≥4.5:1.    */
/* Static class lists so Tailwind can see them.                        */
/* ------------------------------------------------------------------ */
const PALETTE = [
  { avatar: 'bg-emerald-700', soft: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-800', solid: 'bg-emerald-700 text-white ring-emerald-700' },
  { avatar: 'bg-sky-700', soft: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:ring-sky-800', solid: 'bg-sky-700 text-white ring-sky-700' },
  { avatar: 'bg-amber-700', soft: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800', solid: 'bg-amber-700 text-white ring-amber-700' },
  { avatar: 'bg-rose-700', soft: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:ring-rose-800', solid: 'bg-rose-700 text-white ring-rose-700' },
  { avatar: 'bg-violet-700', soft: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:ring-violet-800', solid: 'bg-violet-700 text-white ring-violet-700' },
  { avatar: 'bg-cyan-700', soft: 'bg-cyan-50 text-cyan-800 ring-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-200 dark:ring-cyan-800', solid: 'bg-cyan-700 text-white ring-cyan-700' },
  { avatar: 'bg-orange-700', soft: 'bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-200 dark:ring-orange-800', solid: 'bg-orange-700 text-white ring-orange-700' },
  { avatar: 'bg-fuchsia-700', soft: 'bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-200 dark:ring-fuchsia-800', solid: 'bg-fuchsia-700 text-white ring-fuchsia-700' },
  { avatar: 'bg-lime-700', soft: 'bg-lime-50 text-lime-800 ring-lime-200 dark:bg-lime-950/60 dark:text-lime-200 dark:ring-lime-800', solid: 'bg-lime-700 text-white ring-lime-700' },
  { avatar: 'bg-indigo-700', soft: 'bg-indigo-50 text-indigo-800 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:ring-indigo-800', solid: 'bg-indigo-700 text-white ring-indigo-700' },
  { avatar: 'bg-teal-700', soft: 'bg-teal-50 text-teal-800 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:ring-teal-800', solid: 'bg-teal-700 text-white ring-teal-700' },
  { avatar: 'bg-pink-700', soft: 'bg-pink-50 text-pink-800 ring-pink-200 dark:bg-pink-950/60 dark:text-pink-200 dark:ring-pink-800', solid: 'bg-pink-700 text-white ring-pink-700' },
]
export const tone = (index: number) => PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length]

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function Avatar({
  name,
  index,
  size = 'md',
  muted = false,
  className = '',
}: {
  name: string
  index: number
  size?: 'xs' | 'sm' | 'md' | 'lg'
  muted?: boolean
  className?: string
}) {
  const sizes = { xs: 'size-5 text-[9px]', sm: 'size-7 text-[11px]', md: 'size-10 text-[13px]', lg: 'size-12 text-sm' }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium ${
        muted ? 'bg-subtle text-muted ring-1 ring-line' : `${tone(index).avatar} text-white`
      } ${sizes[size]} ${className}`}
    >
      {initials(name)}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</section>
}

/**
 * A card that shows only its icon and title until tapped. The body stays mounted while
 * closed, so a scan or recording in progress (and typed text) isn't lost.
 */
export function ExpandableCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = `expand-${title.toLowerCase().replace(/\W+/g, '-')}`
  return (
    <section className="rounded-2xl border border-line bg-surface">
      <button
        type="button"
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl p-4 text-left transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">{icon}</span>
        <h2 className="min-w-0 flex-1 text-base leading-6 font-semibold">{title}</h2>
        <svg
          viewBox="0 0 24 24"
          className={`size-5 shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id={id} hidden={!open} className="px-4 pb-4">
        {children}
      </div>
    </section>
  )
}

export function SectionTitle({
  children,
  right,
  hint,
}: {
  children: ReactNode
  right?: ReactNode
  hint?: ReactNode
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base leading-6 font-semibold text-ink">{children}</h2>
        {hint && <p className="mt-0.5 text-[13px] leading-5 text-muted">{hint}</p>}
      </div>
      {right}
    </div>
  )
}

export function Banner({ tone: t, children, icon }: { tone: 'ok' | 'warn' | 'info'; children: ReactNode; icon?: ReactNode }) {
  const styles = {
    ok: 'bg-brand-soft text-brand-ink border-brand-line',
    warn: 'bg-warn-soft text-warn border-warn-line',
    info: 'bg-surface text-ink-2 border-line',
  }
  return (
    <div role={t === 'warn' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-5 ${styles[t]}`}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Buttons & inputs                                                    */
/* ------------------------------------------------------------------ */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-press active:bg-brand-press disabled:bg-line disabled:text-muted',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-subtle active:bg-line disabled:text-muted',
  soft: 'bg-subtle text-ink-2 border border-line hover:bg-line active:bg-line',
  ghost: 'text-ink-2 hover:bg-subtle active:bg-line',
  danger: 'text-owed hover:bg-owed-soft active:bg-owed-soft',
}
type BtnSize = 'sm' | 'md' | 'lg'
const BTN_SIZE: Record<BtnSize, string> = {
  sm: 'min-h-11 rounded-[10px] px-3.5 text-sm',
  md: 'min-h-12 rounded-[10px] px-4 text-[15px]',
  lg: 'min-h-14 rounded-xl px-5 text-base',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 font-medium transition-[background-color,color,transform] duration-150 ease-(--ease-out-soft) select-none active:scale-[0.98] disabled:active:scale-100 ${BTN_SIZE[size]} ${BTN[variant]} ${className}`}
      {...props}
    />
  )
}

/** Icon-only button with a 44px hit area and an accessible name. */
export function IconButton({
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink active:bg-line ${className}`}
      {...props}
    />
  )
}

export const inputClass =
  'h-12 w-full rounded-[10px] border border-line-strong bg-surface px-3.5 text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted/80 focus:border-brand focus:ring-3 focus:ring-brand/15'

export function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{children}</span>
}

/** Money field: you type freely, it's parsed into sen when you leave the field. */
export function MoneyInput({
  valueSen,
  onCommit,
  className = '',
  allowNegative = false,
  placeholder = '0.00',
  label,
}: {
  valueSen: number | null
  onCommit: (sen: number | null) => void
  className?: string
  allowNegative?: boolean
  placeholder?: string
  label?: string
}) {
  const [text, setText] = useState(valueSen === null ? '' : senToInput(valueSen))
  useEffect(() => {
    setText(valueSen === null ? '' : senToInput(valueSen))
  }, [valueSen])

  const commit = () => {
    if (text.trim() === '') {
      onCommit(null)
      return
    }
    const sen = parseMoney(text)
    if (sen === null || (!allowNegative && sen < 0)) {
      setText(valueSen === null ? '' : senToInput(valueSen))
      return
    }
    onCommit(sen)
    setText(senToInput(sen))
  }

  return (
    <div className={`relative ${className}`}>
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[13px] font-medium text-muted">
        RM
      </span>
      <input
        inputMode="decimal"
        aria-label={label ?? 'Amount in ringgit'}
        className={`${inputClass} pl-11 text-right font-medium font-mono tabular-nums`}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </div>
  )
}

/** Checkbox with a 44px hit area around a 22px box. */
export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className="-m-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
    >
      <span
        className={`inline-flex size-[22px] items-center justify-center rounded-md border-2 transition-colors duration-150 ${
          checked ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-surface text-transparent'
        }`}
      >
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
    </button>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px] font-medium text-ink"
    >
      <span>{label}</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-brand' : 'bg-line-strong'}`}>
        <span
          className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${checked ? 'translate-x-5' : ''}`}
        />
      </span>
    </button>
  )
}

/** Thin progress bar. */
export function Progress({ value, tone: t = 'brand', label }: { value: number; tone?: 'brand' | 'warn'; label: string }) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-2 overflow-hidden rounded-full bg-line"
    >
      <div
        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-(--ease-out-soft) ${t === 'brand' ? 'bg-brand' : 'bg-warn'}`}
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  )
}

/** Render WhatsApp-style *bold* in the message preview. */
export function WhatsAppText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
        /^\*[^*\n]+\*$/.test(part) ? <strong key={i}>{part.slice(1, -1)}</strong> : <span key={i}>{part}</span>,
      )}
    </>
  )
}

/** Copy text to the clipboard, with a fallback for non-https pages (e.g. testing on a phone over Wi-Fi). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(ta)
  return ok
}
