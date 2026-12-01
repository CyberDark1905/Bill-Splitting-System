import { useEffect, useMemo, useRef, useState } from 'react'
import { formatRM } from '../lib/money'
import { parseSpokenOrders } from '../lib/parseSpoken'
import { isSpeechSupported, speechErrorMessage, startListening, type Listening } from '../lib/speech'
import { IconCheck, IconMic, IconPlus, IconStop } from './icons'
import { Banner, Button, Card, inputClass } from './ui'

/**
 * "Say the orders": speak (or dictate / type) items with prices, check the list, add them.
 * Uses the phone's free built-in speech recognition where available; the text box works
 * everywhere with the keyboard's own 🎤 dictation key.
 */
export default function VoiceOrders({ onAdd }: { onAdd: (items: { name: string; qty: number; priceSen: number }[]) => void }) {
  const supported = useMemo(() => isSpeechSupported(), [])
  const [text, setText] = useState('')
  const [interim, setInterim] = useState('')
  const [listening, setListening] = useState<Listening | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<number | null>(null)
  const baseRef = useRef('')

  useEffect(() => () => listening?.stop(), [listening])

  const shown = interim ? `${text} ${interim}`.trim() : text
  const items = useMemo(() => parseSpokenOrders(shown), [shown])
  const total = items.reduce((s, i) => s + i.priceSen, 0)
  const unsureCount = items.filter((i) => i.unsure).length

  const start = () => {
    setError(null)
    setAdded(null)
    baseRef.current = text.trim()
    try {
      const l = startListening({
        // New speech is appended after anything already in the box.
        onText: (final, live) => {
          setText([baseRef.current, final].filter(Boolean).join(baseRef.current ? '\n' : ''))
          setInterim(live)
        },
        onError: (code) => setError(speechErrorMessage(code)),
        onEnd: () => {
          setListening(null)
          setInterim('')
        },
      })
      setListening(l)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const stop = () => {
    listening?.stop()
  }

  const add = () => {
    onAdd(items.map(({ name, qty, priceSen }) => ({ name, qty, priceSen })))
    setAdded(items.length)
    setText('')
    setInterim('')
  }

  return (
    <Card>
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <IconMic className="size-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base leading-6 font-bold tracking-tight">Say the orders</h2>
          <p className="text-[13px] leading-5 text-muted">
            Say each item as <span className="font-semibold text-ink-2">“2 teh tarik, 5.60”</span> with a short pause. Free, using
            your phone's speech recognition.
          </p>
        </div>
      </div>

      {supported && (
        <div className="mt-4">
          {listening ? (
            <Button variant="primary" className="w-full" onClick={stop} aria-live="polite">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-on-brand opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex size-2.5 rounded-full bg-on-brand" />
              </span>
              Listening… tap to stop
              <IconStop className="size-4" />
            </Button>
          ) : (
            <Button variant="primary" className="w-full" onClick={start}>
              <IconMic className="size-[18px]" />
              Start speaking
            </Button>
          )}
        </div>
      )}

      <label className="mt-3 block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">
          {supported ? 'What I heard (you can edit it)' : "Type, or tap your keyboard's 🎤 key and speak"}
        </span>
        <textarea
          className={`${inputClass} h-auto min-h-24 resize-y py-3 leading-6`}
          placeholder="teh tarik 2.80, roti canai 1.50, 2 milo ais 8.00"
          value={shown}
          readOnly={!!listening}
          onChange={(e) => {
            setText(e.target.value)
            setAdded(null)
          }}
        />
      </label>

      {error && (
        <div className="mt-3">
          <Banner tone="warn">{error}</Banner>
        </div>
      )}
      {added !== null && (
        <div className="mt-3">
          <Banner tone="ok" icon={<IconCheck className="size-4" />}>
            Added {added} item{added === 1 ? '' : 's'} to the list below.
          </Banner>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[13px] font-bold text-ink-2">
              {items.length} item{items.length === 1 ? '' : 's'} found
            </span>
            <span className="text-[13px] font-bold tabular-nums">{formatRM(total)}</span>
          </div>
          <ul className="space-y-1.5">
            {items.map((it, i) => (
              <li
                key={i}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[15px] ${
                  it.unsure ? 'border-warn-line bg-warn-soft' : 'border-line bg-subtle/60'
                }`}
              >
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {it.qty > 1 && <span className="text-muted">{it.qty}× </span>}
                  {it.name}
                </span>
                {it.unsure && <span className="shrink-0 text-xs font-bold text-warn">{it.priceSen ? 'check' : 'no price'}</span>}
                <span className="shrink-0 font-bold tabular-nums">{formatRM(it.priceSen)}</span>
              </li>
            ))}
          </ul>
          {unsureCount > 0 && (
            <p className="mt-2 text-[13px] leading-5 text-muted">
              Highlighted prices could be heard more than one way. Fix them in the text above, or after adding.
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setText('')
                setInterim('')
              }}
              disabled={!!listening}
            >
              Clear
            </Button>
            <Button variant="primary" className="flex-1" onClick={add} disabled={!!listening}>
              <IconPlus className="size-[18px]" />
              Add {items.length} item{items.length === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
