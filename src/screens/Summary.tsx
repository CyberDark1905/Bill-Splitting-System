import { useState } from 'react'
import { IconCheck, IconCopy, IconWallet } from '../components/icons'
import { Avatar, Banner, Button, Card, Progress, SectionTitle, Toggle, WhatsAppText, copyText } from '../components/ui'
import { formatRM } from '../lib/money'
import { computeSplit } from '../lib/split'
import { buildSummary } from '../lib/summary'
import { useStore } from '../store/useStore'
import type { Bill } from '../types'

export default function Summary({ bill }: { bill: Bill }) {
  const setPaid = useStore((s) => s.setPaid)
  const updateBill = useStore((s) => s.updateBill)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)

  const result = computeSplit(bill)
  const text = buildSummary(bill, result)
  const owers = result.people.filter((p) => p.friendId !== bill.payerId && p.totalSen !== 0)
  const paidCount = owers.filter((p) => bill.paid[p.friendId]).length
  const owedToYou = owers.filter((p) => !bill.paid[p.friendId]).reduce((s, p) => s + p.totalSen, 0)
  const receiptMismatch = bill.receiptTotalSen !== null && bill.receiptTotalSen !== result.grandTotalSen
  const indexOf = new Map(bill.participants.map((p, i) => [p.id, i]))

  const onCopy = async () => {
    const ok = await copyText(text)
    setCopied(ok ? 'ok' : 'fail')
    setTimeout(() => setCopied(null), 2000)
  }

  return (
    <div className="space-y-3">
      {/* Totals block */}
      <Card>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[13px] leading-5 text-muted">Bill total</p>
            <p className="mt-1 font-mono text-[32px] leading-none font-medium tracking-[-0.02em] tabular-nums">
              {formatRM(result.grandTotalSen)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[13px] leading-5 text-muted">To collect</p>
            <p className="mt-1 font-mono text-xl leading-none font-medium tabular-nums">{formatRM(owedToYou)}</p>
          </div>
        </div>
      </Card>

      {result.balanced && !receiptMismatch ? (
        <Banner tone="ok" icon={<IconCheck className="size-4" />}>
          Everything's matched and adds up to <b>{formatRM(result.grandTotalSen)}</b>.
        </Banner>
      ) : (
        <Banner tone="warn">
          <ul className="space-y-1">
            {result.unassignedItems.length > 0 && (
              <li>
                <b>Not matched:</b> {result.unassignedItems.map((i) => i.name).join(', ')}
              </li>
            )}
            {result.unassignedCharges.length > 0 && (
              <li>
                <b>Nobody sharing:</b> {result.unassignedCharges.map((c) => c.label).join(', ')}
              </li>
            )}
            {receiptMismatch && (
              <li>
                Bill is {formatRM(result.grandTotalSen)} but the receipt says {formatRM(bill.receiptTotalSen!)}
              </li>
            )}
            <li>Totals below only cover what's matched ({formatRM(result.assignedTotalSen)}).</li>
          </ul>
        </Banner>
      )}

      {/* Message */}
      <Card>
        <SectionTitle hint="Bold amounts stay bold when pasted into WhatsApp">Message</SectionTitle>
        {/* The message, printed as a receipt slip */}
        <div className="slip-shadow">
          <div className="slip rounded-t-xl px-4 pt-4">
            <div className="max-h-[420px] overflow-auto font-mono text-sm leading-6 whitespace-pre-wrap [&_strong]:font-medium">
              <WhatsAppText text={text} />
            </div>
          </div>
        </div>
        <div className="mt-4 border-t border-line pt-1">
          <Toggle
            label="Include my own share"
            checked={bill.includePayerInText}
            onChange={() => updateBill(bill.id, { includePayerInText: !bill.includePayerInText })}
          />
        </div>
        <Button variant="primary" size="lg" className="mt-2 w-full" onClick={onCopy}>
          {copied === 'ok' ? <IconCheck className="size-5" /> : <IconCopy className="size-5" />}
          <span aria-live="polite">
            {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy failed, select the text instead' : 'Copy message'}
          </span>
        </Button>
      </Card>

      {/* Paid back */}
      <Card>
        <SectionTitle
          hint={owedToYou > 0 ? `${formatRM(owedToYou)} still to collect` : owers.length ? 'Everyone has paid you back' : undefined}
          right={
            <span
              className={`font-mono text-[13px] leading-6 tabular-nums ${
                owers.length > 0 && paidCount === owers.length ? 'text-brand-ink' : 'text-muted'
              }`}
            >
              {paidCount}/{owers.length} paid
            </span>
          }
        >
          Paid back
        </SectionTitle>
        {owers.length > 0 && (
          <div className="mb-2">
            <Progress value={(paidCount / owers.length) * 100} label={`${paidCount} of ${owers.length} paid back`} />
          </div>
        )}

        <ul className="divide-y divide-line">
          {result.people.map((p) => {
            const isPayer = p.friendId === bill.payerId
            const paid = !!bill.paid[p.friendId]
            const lines = [
              ...p.items.map((i) => ({
                label: i.shareCount > 1 ? `${i.label} (${i.shareCount === 2 ? '½' : `1/${i.shareCount}`})` : i.label,
                amount: i.amountSen,
              })),
              ...(p.charges.length ? [{ label: 'Tax/Service', amount: p.chargesSen }] : []),
            ]
            return (
              <li key={p.friendId} className="py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar name={p.name} index={indexOf.get(p.friendId) ?? 0} muted={paid} />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-[15px] font-medium ${paid ? 'text-muted line-through' : ''}`}>{p.name}</div>
                    {isPayer ? (
                      <div className="flex items-center gap-1 text-xs font-medium text-muted">
                        <IconWallet className="size-3.5" /> Paid the bill
                      </div>
                    ) : (
                      p.totalSen !== 0 && (
                        <div className={`text-xs font-medium ${paid ? 'text-brand' : 'text-owed'}`}>
                          {paid ? 'Paid back' : 'Owes you'}
                        </div>
                      )
                    )}
                  </div>
                  <div className={`text-base font-semibold font-mono tabular-nums ${paid ? 'text-muted' : ''}`}>{formatRM(p.totalSen)}</div>
                </div>

                {lines.length > 0 ? (
                  <dl className="mt-2 ml-[52px] space-y-0.5 text-[13px] text-muted">
                    {lines.map((l, idx) => (
                      <div key={idx} className="flex justify-between gap-3">
                        <dt className="truncate">{l.label}</dt>
                        <dd className="font-mono tabular-nums">{formatRM(l.amount)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-1 ml-[52px] text-[13px] text-muted">Nothing matched</p>
                )}

                {!isPayer && p.totalSen !== 0 && (
                  <button
                    type="button"
                    onClick={() => setPaid(bill.id, p.friendId, !paid)}
                    aria-pressed={paid}
                    aria-label={paid ? `${p.name} has paid, tap to undo` : `Mark ${p.name} as paid`}
                    className={`mt-3 ml-[52px] inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98] ${
                      paid
                        ? 'bg-brand-soft text-brand-ink hover:bg-brand-soft/70'
                        : 'border border-line-strong bg-surface text-ink hover:bg-subtle'
                    }`}
                  >
                    {paid && <IconCheck className="size-4" />}
                    {paid ? 'Paid' : 'Mark as paid'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
