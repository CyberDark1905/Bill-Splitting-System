import { useEffect, useMemo, useRef, useState } from 'react'
import { formatRM } from '../lib/money'
import { parseSpokenOrders } from '../lib/parseSpoken'
import { isSpeechSupported, speechErrorMessage, startListening, type Listening } from '../lib/speech'
import { IconCheck, IconMic, IconPlus, IconStop } from './icons'
import { Banner, Button, Card, inputClass } from './ui'

const EXAMPLES = ['1 fried rice, 2 ringgit 80 cents', '2 ice water, 50 cents']

/**
 * "Say the orders": speak (or dictate / type) items with prices, check the list, add them.
 * Uses the phone's free built-in speech recognition where available; the text box works
 * everywhere with the keyboard's own 🎤 dictation key.
 */
export default function VoiceOrders({ onAdd }: { onAdd: (items: { name: string; qty: number; priceSen: number }[]) => void }) {
  const supported = useMemo(() => isSpeechSupported(), [])
  const [text, setText] = useState('')
  const [interim, setInterim] = useState('')
  const [phase, setPhase] = useState<'off' | 'starting' | 'live'>('off')
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<number | null>(null)
  const baseRef = useRef('')
  const listeningRef = useRef<Listening | null>(null)
  const listening = phase !== 'off'

  // Stop the microphone if you leave the page while it's on.
  useEffect(() => () => listeningRef.current?.stop(), [])

  const shown = interim ? `${text} ${interim}`.trim() : text
  const items = useMemo(() => parseSpokenOrders(shown), [shown])
  const total = items.reduce((s, i) => s + i.priceSen, 0)
  const unsureCount = items.filter((i) => i.unsure).length

  const start = () => {
    setError(null)
    setAdded(null)
    baseRef.current = text.trim()
    // New speech goes on a new line after anything already in the box.
    const withBase = (spoken: string) => [baseRef.current, spoken].filter(Boolean).join('\n')
    try {
      setPhase('starting')
      listeningRef.current = startListening({
        onReady: () => setPhase('live'),
        onText: (final, live) => {
          setText(withBase(final))
          setInterim(live)
        },
        onError: (code) => setError(speechErrorMessage(code)),
        onEnd: (final) => {
          setText(withBase(final))
          setInterim('')
          setPhase('off')
          listeningRef.current = null
        },
      })
    } catch (e) {
      setPhase('off')
      setError(e instanceof Error ? e.message : String(e))
    }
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
          <p className="text-[13px] leading-5 text-muted">Free, using your phone's speech recognition. Friends are matched after.</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-subtle/60 px-3.5 py-3">
        <p className="text-xs font-bold tracking-wide text-muted uppercase">Say it like this</p>
        <ul className="mt-1.5 space-y-1">
          {EXAMPLES.map((ex) => (
            <li key={ex} className="text-[15px] leading-6 font-semibold text-ink">
              “{ex}”
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[13px] leading-5 text-muted">
          Quantity, name, then price, with a short pause between items. The price is for the whole line; add{' '}
          <span className="font-semibold text-ink-2">“each”</span> if it's per item.
        </p>
      </div>

      {supported && (
        <div className="mt-3">
          {listening ? (
            <Button variant="primary" className="w-full" onClick={() => listeningRef.current?.stop()} aria-live="polite">
              <span className="relative flex size-2.5">
                {phase === 'live' && (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-on-brand opacity-60 motion-reduce:hidden" />
                )}
                <span className={`relative inline-flex size-2.5 rounded-full bg-on-brand ${phase === 'live' ? '' : 'opacity-50'}`} />
              </span>
              {phase === 'live' ? 'Listening, speak now' : 'Getting ready…'}
              <span className="ml-auto flex items-center gap-1 text-sm opacity-90">
                Stop <IconStop className="size-4" />
              </span>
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
          placeholder={EXAMPLES.join('\n')}
          value={shown}
          readOnly={listening}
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
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">{formatRM(it.priceSen)}</span>
                  {it.qty > 1 && it.priceSen > 0 && (
                    <span className="block text-xs text-muted tabular-nums">{formatRM(Math.round(it.priceSen / it.qty))} each</span>
                  )}
                </span>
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
              disabled={listening}
            >
              Clear
            </Button>
            <Button variant="primary" className="flex-1" onClick={add} disabled={listening}>
              <IconPlus className="size-[18px]" />
              Add {items.length} item{items.length === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
