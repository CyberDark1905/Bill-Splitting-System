import { describe, expect, it } from 'vitest'
import { parseReceipt } from './parseReceipt'

const SAMPLE = `
RESTORAN NASI KANDAR MAJU
No 12, Jalan SS2/24, Petaling Jaya
Tel: 03-7877 1234
SST Reg: W10-1808-32000123
Table: 7      Pax: 10
--------------------------------
Nasi Lemak Ayam           12.00
2x Teh Ais                 7.00
Mee Goreng Mamak          10.50 SR
Roti Canai 3 x 1.80        5.40
Milo Ais Jug              15.00
Plain Water                0.50
--------------------------------
Subtotal                  50.40
Service Charge 10%         5.04
SST 6%                     3.02
Discount                  (2.00)
Rounding                  -0.01
TOTAL                     56.45
Cash                     100.00
Change                    43.55
Thank you! Please come again
`

describe('parseReceipt', () => {
  const r = parseReceipt(SAMPLE)

  it('finds the food and drink items with quantities', () => {
    expect(r.items).toEqual([
      { name: 'Nasi Lemak Ayam', priceSen: 1200, qty: 1 },
      { name: 'Teh Ais', priceSen: 700, qty: 2 },
      { name: 'Mee Goreng Mamak', priceSen: 1050, qty: 1 },
      { name: 'Roti Canai', priceSen: 540, qty: 3 },
      { name: 'Milo Ais Jug', priceSen: 1500, qty: 1 },
      { name: 'Plain Water', priceSen: 50, qty: 1 },
    ])
  })

  it('puts service, SST, discount and rounding under charges', () => {
    expect(r.charges).toEqual([
      { label: 'Service Charge 10%', amountSen: 504 },
      { label: 'SST 6%', amountSen: 302 },
      { label: 'Discount', amountSen: -200 },
      { label: 'Rounding', amountSen: -1 },
    ])
  })

  it('reads the receipt total and skips cash/change/subtotal', () => {
    expect(r.totalSen).toBe(5645)
    const items = r.items.reduce((s, i) => s + i.priceSen, 0)
    const charges = r.charges.reduce((s, c) => s + c.amountSen, 0)
    expect(items + charges).toBe(5645)
  })

  it('ignores lines without prices and OCR noise', () => {
    const noisy = parseReceipt('--- 12.00\nhello world\n| ~ 3.00\nKopi O 2.20\nAyam Goreng - 9.00')
    expect(noisy.items).toEqual([
      { name: 'Kopi O', priceSen: 220, qty: 1 },
      { name: 'Ayam Goreng', priceSen: 900, qty: 1 },
    ])
  })
})
