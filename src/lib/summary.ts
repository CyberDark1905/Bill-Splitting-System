import type { Bill } from '../types'
import { formatRM } from './money'
import type { Portion, SplitResult } from './split'

/** WhatsApp shows *text* as bold. */
const bold = (s: string) => `*${s}*`

function formatPortion(p: Portion): string {
  if (p.shareCount > 1) {
    const fraction = p.shareCount === 2 ? '½' : `1/${p.shareCount}`
    return `${p.label} (${fraction} of ${formatRM(p.fullSen)} = ${bold(formatRM(p.amountSen))})`
  }
  return `${p.label} (${bold(formatRM(p.amountSen))})`
}

export function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

const isMeName = (name: string) => name.trim().toLowerCase() === 'me'

/**
 * Builds the copy/paste text. Prices, tax/service and totals are wrapped in *asterisks*
 * so they show in bold on WhatsApp, and there's a blank line between people, e.g.
 *
 *   Ali: Nasi Lemak (*RM12.00*) + Teh Ais (*RM3.50*) + Tax/Service (*RM1.85*) = *RM17.35*
 *
 *   Abu: Mee Goreng (*RM10.00*) + Tax/Service (*RM1.85*) = *RM11.85*
 */
export function buildSummary(bill: Bill, result: SplitResult): string {
  const header = [bill.title.trim() || 'Bill', formatDate(bill.date)].filter(Boolean).join(' – ')

  const personLines: string[] = []
  for (const person of result.people) {
    const isPayer = person.friendId === bill.payerId
    if (isPayer && !bill.includePayerInText) continue
    if (person.items.length === 0 && person.charges.length === 0) continue

    const terms = person.items.map(formatPortion)
    if (person.charges.length > 0) {
      terms.push(`Tax/Service (${bold(formatRM(person.chargesSen))})`)
    }
    const name = isPayer && !isMeName(person.name) ? `${person.name} (me)` : person.name
    personLines.push(`${name}: ${terms.join(' + ')} = ${bold(formatRM(person.totalSen))}`)
  }

  const footer = [`Total: ${bold(formatRM(result.grandTotalSen))}`]
  const payer = bill.participants.find((p) => p.id === bill.payerId)
  if (payer) footer.push(`Please pay ${isMeName(payer.name) ? 'me' : payer.name} 🙏`)

  return [header, ...personLines, footer.join('\n')].join('\n\n')
}
