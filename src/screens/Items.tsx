import { useRef, useState } from 'react'
import { IconCamera, IconCheck, IconImage, IconPlus, IconReceipt, IconTrash } from '../components/icons'
import { Banner, Button, Card, IconButton, MoneyInput, Progress, SectionTitle, inputClass } from '../components/ui'
import { formatRM, parseMoney, percentOf } from '../lib/money'
import VoiceOrders from '../components/VoiceOrders'
import { useStore } from '../store/useStore'
import type { Bill, Charge, Item } from '../types'

export default function Items({ bill }: { bill: Bill }) {
  const addItems = useStore((s) => s.addItems)
  const addCharges = useStore((s) => s.addCharges)
  const updateBill = useStore((s) => s.updateBill)

  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const [scanStatus, setScanStatus] = useState<{ text: string; progress: number | null } | null>(null)
  const [scanMessage, setScanMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [rawText, setRawText] = useState('')
  const [editing, setEditing] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  const subtotal = bill.items.reduce((s, i) => s + i.priceSen, 0)
  const chargesTotal = bill.charges.reduce((s, c) => s + c.amountSen, 0)
  const total = subtotal + chargesTotal
  const mismatch = bill.receiptTotalSen !== null && bill.receiptTotalSen !== total

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setScanMessage(null)
    setScanStatus({ text: 'Starting', progress: null })
    try {
      const { scanReceipt } = await import('../lib/ocr')
      const { text, parsed } = await scanReceipt(file, (t, p) => setScanStatus({ text: t, progress: p }))
      setRawText(text)
      addItems(bill.id, parsed.items)
      addCharges(bill.id, parsed.charges)
      if (parsed.totalSen !== null && bill.receiptTotalSen === null) {
        updateBill(bill.id, { receiptTotalSen: parsed.totalSen })
      }
      const found = parsed.items.reduce((s, i) => s + i.priceSen, 0)
      const count = `${parsed.items.length} item${parsed.items.length === 1 ? '' : 's'}${
        parsed.charges.length ? ` and ${parsed.charges.length} charge${parsed.charges.length === 1 ? '' : 's'}` : ''
      }`
      setScanMessage(
        parsed.items.length === 0
          ? { ok: false, text: "Couldn't find any items. Try a flatter, brighter photo, or add them by hand below." }
          : parsed.subtotalSen !== null && parsed.subtotalSen === found
            ? { ok: true, text: `Found ${count}. They add up to the receipt's subtotal of ${formatRM(found)}.` }
            : parsed.subtotalSen !== null
              ? {
                  ok: false,
                  text: `Found ${count} worth ${formatRM(found)}, but the receipt's subtotal is ${formatRM(
                    parsed.subtotalSen,
                  )}. Something was misread: compare the list below with the receipt.`,
                }
              : { ok: true, text: `Found ${count}. Give the names and prices a quick check.` },
      )
    } catch (err) {
      console.error(err)
      const reason = err instanceof Error ? err.message : String(err)
      setScanMessage({
        ok: false,
        text: !navigator.onLine
          ? "You're offline. The first scan needs internet to download the text reader (after that it works offline). You can still add items by hand."
          : `Scanning failed: ${reason || 'unknown error'}. You can still add items by hand.`,
      })
    } finally {
      setScanStatus(null)
      if (cameraRef.current) cameraRef.current.value = ''
      if (galleryRef.current) galleryRef.current.value = ''
    }
  }

  const sen = parseMoney(price)
  const canAdd = !!name.trim() && sen !== null && sen > 0
  const addManual = () => {
    if (!canAdd) return
    addItems(bill.id, [{ name: name.trim(), priceSen: sen!, qty }])
    setName('')
    setQty(1)
    setPrice('')
    nameRef.current?.focus()
  }

  return (
    <div className="space-y-3">
      {/* Scan */}
      <Card>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <IconReceipt className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base leading-6 font-bold tracking-tight">Scan the receipt</h2>
            <p className="text-[13px] leading-5 text-muted">Lay it flat, fill the frame, avoid shadows. Runs on your phone.</p>
          </div>
        </div>

        {scanStatus ? (
          <div className="mt-4 rounded-xl bg-subtle p-4" aria-live="polite">
            <div className="mb-2 flex justify-between text-[13px] font-semibold text-ink-2">
              <span>{scanStatus.text}…</span>
              {scanStatus.progress !== null && <span className="tabular-nums">{Math.round(scanStatus.progress * 100)}%</span>}
            </div>
            {scanStatus.progress === null ? (
              <div className="h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full w-1/3 animate-pulse rounded-full bg-brand" />
              </div>
            ) : (
              <Progress value={scanStatus.progress * 100} label="Scanning progress" />
            )}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={() => cameraRef.current?.click()}>
              <IconCamera className="size-[18px]" />
              Take photo
            </Button>
            <Button onClick={() => galleryRef.current?.click()}>
              <IconImage className="size-[18px]" />
              Upload
            </Button>
          </div>
        )}

        {scanMessage && (
          <div className="mt-3">
            <Banner tone={scanMessage.ok ? 'ok' : 'warn'}>{scanMessage.text}</Banner>
          </div>
        )}
        {rawText && (
          <details className="mt-3 text-[13px] text-muted">
            <summary className="min-h-11 py-3 font-semibold text-ink-2">What the scanner read</summary>
            <pre className="max-h-60 overflow-auto rounded-xl bg-subtle p-3 text-xs whitespace-pre-wrap text-ink-2">{rawText}</pre>
          </details>
        )}
      </Card>

      {/* Voice */}
      <VoiceOrders onAdd={(items) => addItems(bill.id, items)} />

      {/* Items */}
      <Card>
        <SectionTitle
          hint={bill.items.length ? 'Tap an item to edit it' : 'Scan above or add items by hand'}
          right={<span className="text-base font-bold tabular-nums">{formatRM(subtotal)}</span>}
        >
          Items <span className="font-semibold text-muted">· {bill.items.length}</span>
        </SectionTitle>

        {bill.items.length > 0 && (
          <ul className="-mx-1 mb-3 divide-y divide-line">
            {bill.items.map((item) => (
              <ItemRow
                key={item.id}
                bill={bill}
                item={item}
                open={editing === item.id}
                onOpen={() => setEditing((e) => (e === item.id ? null : item.id))}
              />
            ))}
          </ul>
        )}

        <form
          aria-label="Add an item"
          className="space-y-2 rounded-xl border border-dashed border-line-strong bg-subtle/60 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            addManual()
          }}
        >
          <input
            ref={nameRef}
            aria-label="Item name"
            className={inputClass}
            placeholder="Item name, e.g. Teh Ais"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex gap-2">
            <Stepper value={qty} onChange={setQty} />
            <div className="relative min-w-0 flex-1">
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[13px] font-semibold text-muted">
                RM
              </span>
              <input
                inputMode="decimal"
                aria-label={qty > 1 ? 'Total price for all' : 'Price'}
                className={`${inputClass} pl-11 text-right font-semibold tabular-nums`}
                placeholder={qty > 1 ? 'Total' : '0.00'}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
            <button
              type="submit"
              aria-label="Add item"
              disabled={!canAdd}
              className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-press active:scale-95 disabled:bg-line disabled:text-muted disabled:active:scale-100"
            >
              <IconPlus className="size-5" />
            </button>
          </div>
        </form>
      </Card>

      {/* Charges */}
      <Card>
        <SectionTitle
          hint="Who shares each one is picked on the Match step"
          right={<span className="text-base font-bold tabular-nums">{formatRM(chargesTotal)}</span>}
        >
          Service, tax & discounts
        </SectionTitle>

        {bill.charges.length > 0 && (
          <ul className="mb-3 space-y-2">
            {bill.charges.map((c) => (
              <ChargeEditor key={c.id} bill={bill} charge={c} subtotal={subtotal} />
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          {QUICK_CHARGES.filter((q) => q.percent === null || !bill.charges.some((c) => c.label === q.label)).map((q) => (
            <Button
              key={q.label}
              size="sm"
              variant="soft"
              onClick={() =>
                addCharges(bill.id, [
                  { label: q.label, percent: q.percent, amountSen: q.percent === null ? 0 : percentOf(subtotal, q.percent) },
                ])
              }
            >
              <IconPlus className="size-4" />
              {q.label}
            </Button>
          ))}
        </div>
        <p className="mt-3 text-[13px] leading-5 text-muted">
          % is of the items total ({formatRM(subtotal)}) and updates automatically. Enter discounts as minus amounts,
          e.g. -2.00.
        </p>
      </Card>

      {/* Totals */}
      <Card>
        <dl className="space-y-2 text-[15px]">
          <Row label="Items" value={formatRM(subtotal)} />
          <Row label="Service, tax & discounts" value={formatRM(chargesTotal)} />
          <div className="flex items-baseline justify-between border-t border-line pt-3">
            <dt className="font-bold">Total</dt>
            <dd className="text-2xl font-extrabold tracking-tight tabular-nums">{formatRM(total)}</dd>
          </div>
        </dl>
        <label className="mt-4 flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-ink-2">Total printed on receipt</span>
          <MoneyInput
            className="w-36"
            label="Total printed on receipt"
            placeholder="Optional"
            valueSen={bill.receiptTotalSen}
            onCommit={(v) => updateBill(bill.id, { receiptTotalSen: v })}
          />
        </label>
        {mismatch && (
          <div className="mt-3">
            <Banner tone="warn">
              Off by <b>{formatRM(Math.abs(bill.receiptTotalSen! - total))}</b> from the receipt. Check for a missing or
              misread line.
            </Banner>
          </div>
        )}
        {bill.receiptTotalSen !== null && !mismatch && (
          <p className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-brand">
            <IconCheck className="size-4" /> Matches the receipt
          </p>
        )}
      </Card>
    </div>
  )
}

function ItemRow({ bill, item, open, onOpen }: { bill: Bill; item: Item; open: boolean; onOpen: () => void }) {
  const updateItem = useStore((s) => s.updateItem)
  const removeItem = useStore((s) => s.removeItem)
  const unit = item.qty > 1 ? Math.round(item.priceSen / item.qty) : null

  return (
    <li className={open ? 'py-2' : ''}>
      {!open ? (
        <button
          type="button"
          onClick={onOpen}
          aria-expanded={false}
          className="flex min-h-14 w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left transition-colors duration-150 hover:bg-subtle/70 active:bg-subtle"
        >
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold">{item.name || 'Untitled item'}</div>
            {unit !== null && (
              <div className="text-[13px] text-muted">
                {item.qty} × {formatRM(unit)}
              </div>
            )}
          </div>
          {item.qty > 1 && (
            <span className="rounded-md bg-subtle px-1.5 py-0.5 text-xs font-bold text-ink-2">×{item.qty}</span>
          )}
          <span className="text-[15px] font-bold tabular-nums">{formatRM(item.priceSen)}</span>
        </button>
      ) : (
        <div className="space-y-2 rounded-xl border border-brand-line bg-brand-soft/40 p-3">
          <input
            autoFocus
            aria-label="Item name"
            className={inputClass}
            value={item.name}
            onChange={(e) => updateItem(bill.id, item.id, { name: e.target.value })}
          />
          <div className="flex items-center gap-2">
            <Stepper value={item.qty} onChange={(q) => updateItem(bill.id, item.id, { qty: q })} />
            <MoneyInput
              className="min-w-0 flex-1"
              label="Price"
              valueSen={item.priceSen}
              onCommit={(v) => v !== null && v > 0 && updateItem(bill.id, item.id, { priceSen: v })}
            />
          </div>
          <div className="flex justify-between gap-2">
            <Button size="sm" variant="danger" onClick={() => removeItem(bill.id, item.id)}>
              <IconTrash className="size-4" /> Delete
            </Button>
            <Button size="sm" variant="primary" onClick={onOpen}>
              <IconCheck className="size-4" /> Done
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

const QUICK_CHARGES: { label: string; percent: number | null }[] = [
  { label: 'Service 10%', percent: 10 },
  { label: 'SST 6%', percent: 6 },
  { label: 'SST 8%', percent: 8 },
  { label: 'Discount', percent: null },
  { label: 'Rounding', percent: null },
]

/** Always-editable charge: name, then either "% of items" or a fixed RM amount. */
function ChargeEditor({ bill, charge, subtotal }: { bill: Bill; charge: Charge; subtotal: number }) {
  const updateCharge = useStore((s) => s.updateCharge)
  const removeCharge = useStore((s) => s.removeCharge)
  const isPercent = charge.percent != null

  const setMode = (percentMode: boolean) => {
    if (percentMode === isPercent) return
    if (percentMode) {
      // Start from the current amount's percentage (1 decimal), or 10% if there's nothing yet.
      const guess = subtotal > 0 && charge.amountSen > 0 ? Math.round((charge.amountSen / subtotal) * 1000) / 10 : 10
      updateCharge(bill.id, charge.id, { percent: guess })
    } else {
      updateCharge(bill.id, charge.id, { percent: null })
    }
  }

  return (
    <li className="rounded-xl border border-line bg-subtle/60 p-3">
      <div className="flex items-center gap-1">
        <input
          aria-label="Charge name"
          className={`${inputClass} h-11 font-semibold`}
          value={charge.label}
          onChange={(e) => updateCharge(bill.id, charge.id, { label: e.target.value })}
        />
        <IconButton label={`Remove ${charge.label}`} className="hover:bg-owed-soft hover:text-owed" onClick={() => removeCharge(bill.id, charge.id)}>
          <IconTrash className="size-[18px]" />
        </IconButton>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <div role="group" aria-label="Charge type" className="flex h-11 shrink-0 gap-0.5 overflow-hidden rounded-xl border border-line-strong bg-surface p-0.5 text-[13px] font-bold">
          {[
            { key: true, label: '%' },
            { key: false, label: 'RM' },
          ].map((m) => (
            <button
              key={m.label}
              type="button"
              aria-pressed={isPercent === m.key}
              aria-label={m.key ? 'Percentage of items' : 'Fixed amount'}
              onClick={() => setMode(m.key)}
              className={`relative w-11 rounded-[10px] transition-colors duration-150 after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] ${
                isPercent === m.key ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {isPercent ? (
          <>
            <PercentInput value={charge.percent!} onCommit={(p) => updateCharge(bill.id, charge.id, { percent: p })} />
            <span aria-hidden="true" className="flex-1 text-right text-sm text-muted">
              =
            </span>
            <span className="text-[15px] font-bold tabular-nums">{formatRM(charge.amountSen)}</span>
          </>
        ) : (
          <MoneyInput
            allowNegative
            label={`${charge.label} amount`}
            className="min-w-0 flex-1"
            valueSen={charge.amountSen}
            onCommit={(v) => updateCharge(bill.id, charge.id, { amountSen: v ?? 0 })}
          />
        )}
      </div>
    </li>
  )
}

function PercentInput({ value, onCommit }: { value: number; onCommit: (p: number) => void }) {
  const [text, setText] = useState(String(value))
  const [prev, setPrev] = useState(value)
  if (value !== prev) {
    setPrev(value)
    setText(String(value))
  }
  const commit = () => {
    const p = Number(text.replace(',', '.').replace('%', '').trim())
    if (Number.isFinite(p) && p >= 0 && p <= 100) onCommit(Math.round(p * 100) / 100)
    else setText(String(value))
  }
  return (
    <div className="relative w-20 shrink-0">
      <input
        aria-label="Percent"
        inputMode="decimal"
        className={`${inputClass} h-11 pr-7 text-right font-semibold tabular-nums`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] font-semibold text-muted">
        %
      </span>
    </div>
  )
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div role="group" aria-label="Quantity" className="flex h-12 shrink-0 items-center rounded-xl border border-line-strong bg-surface">
      <button
        type="button"
        aria-label="Decrease quantity"
        className="h-full w-11 rounded-l-xl text-lg font-semibold text-ink-2 transition-colors duration-150 hover:bg-subtle disabled:text-line-strong"
        disabled={value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
      >
        −
      </button>
      <span aria-live="polite" className="w-6 text-center text-[15px] font-bold tabular-nums">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        className="h-full w-11 rounded-r-xl text-lg font-semibold text-ink-2 transition-colors duration-150 hover:bg-subtle"
        onClick={() => onChange(Math.min(99, value + 1))}
      >
        +
      </button>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-ink-2">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
