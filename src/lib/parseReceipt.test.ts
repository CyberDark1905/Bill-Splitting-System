import { describe, expect, it } from 'vitest'
import { parseReceipt, scoreParse } from './parseReceipt'

const sum = (xs: { priceSen?: number; amountSen?: number }[]) =>
  xs.reduce((s, x) => s + (x.priceSen ?? x.amountSen ?? 0), 0)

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

describe('parseReceipt: simple layout', () => {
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

  it('reads subtotal and total and skips cash/change', () => {
    expect(r.subtotalSen).toBe(5040)
    expect(r.totalSen).toBe(5645)
    expect(sum(r.items) + sum(r.charges)).toBe(5645)
  })

  it('ignores lines without prices and OCR noise', () => {
    const noisy = parseReceipt('--- 12.00\nhello world\n| ~ 3.00\nKopi O 2.20\nAyam Goreng - 9.00')
    expect(noisy.items).toEqual([
      { name: 'Kopi O', priceSen: 220, qty: 1 },
      { name: 'Ayam Goreng', priceSen: 900, qty: 1 },
    ])
  })
})

describe('parseReceipt: Hubbo POS (unit price + line total, priced add-ons)', () => {
  it('reads a clean scan', () => {
    const r = parseReceipt(`
Bill Summary
Item                      U.P (RM)   Price (RM)
2x Teh Halia                 4.50       9.00
1x Teh O Limau               3.80       3.80
- Hot                        0.00       0.00
LESS SWEET
1x Hookah (Basic Bong)      18.00      18.00
- Premium Flavour-           5.00       5.00
Alfakher Maui Melon
3x Teh Tarik                 3.80      11.40
- Hot                        0.00       0.00
4x Mineral Water             3.50      14.00
- Hot                        0.00       0.00
                       Subtotal       61.20
              5% Service Charge        3.06
                       Rounding       -0.01
                          Total       64.25
Powered by HUBBO POS`)
    expect(r.items).toEqual([
      { name: 'Teh Halia', priceSen: 900, qty: 2 },
      { name: 'Teh O Limau', priceSen: 380, qty: 1 },
      { name: 'Hookah (Basic Bong)', priceSen: 2300, qty: 1 }, // + premium flavour
      { name: 'Teh Tarik', priceSen: 1140, qty: 3 },
      { name: 'Mineral Water', priceSen: 1400, qty: 4 },
    ])
    expect(r.charges).toEqual([
      { label: '5% Service Charge', amountSen: 306 },
      { label: 'Rounding', amountSen: -1 },
    ])
    expect(r.subtotalSen).toBe(6120)
    expect(r.totalSen).toBe(6425)
    expect(sum(r.items)).toBe(6120)
  })

  it('copes with real OCR junk and fills in an unreadable service charge', () => {
    // What the phone's OCR actually produced from a photo of this receipt type.
    const r = parseReceipt(`
Staff   : Sashinr 12:32 AW
pal PENT
1X Teh Halla                  4.50       4.50    . .
1x Hookah (Basic Bong)        18.00       18.00
_ Sinbad Special - Mango       0.00       0.00 TW
Mirage
2x Fresh Apple                 6.90       13.80
- Normal                     0.00        0.00     |
LESS SUGAR
9x Mineral Water               3.50       10.50
- Iced                       0.00        0.00
Subtotal       46.80
5% Service Charge        2.
Rounding       +U.     -.
Total      49.15   .
Powered by HUBBO POS         pe _`)
    expect(r.items).toEqual([
      { name: 'Teh Halla', priceSen: 450, qty: 1 },
      { name: 'Hookah (Basic Bong)', priceSen: 1800, qty: 1 },
      { name: 'Fresh Apple', priceSen: 1380, qty: 2 },
      { name: 'Mineral Water', priceSen: 1050, qty: 3 }, // "9x" misread, fixed from 10.50 / 3.50
    ])
    expect(sum(r.items)).toBe(4680)
    expect(r.charges).toEqual([{ label: 'Service / tax (unreadable line)', amountSen: 235 }])
    expect(sum(r.items) + sum(r.charges)).toBe(4915)
  })

  it('joins a price that OCR split onto the next line', () => {
    const r = parseReceipt(`
Item                  U.P (RM) Price (RM)
2x Teh Halia                   4.50        9.00 meme
BN 1x Teh 0 Linau           3.80     3.80 ol
- Hot                    0.00      000 Ei SEE,
LESS SHEET                                Td Wee CN
BN 1x Hookah (Basic Bong)        18.00       18.00    ey TY \\
- Premium Flavour-           5.00       500 Re eel]
Alfakher Maui Melon                               =
4x Mineral Water             3.5               Ee
-                      50     14.00 BF eae
      ~ Subtotal       61.20      A AE
bX Service Charge      3.06     pe a
Rounding       -0.01        =     eX:
Total      64.25         SE`)
    expect(r.items.map((i) => [i.name, i.priceSen, i.qty])).toEqual([
      ['Teh Halia', 900, 2],
      ['Teh 0 Linau', 380, 1],
      ['Hookah (Basic Bong)', 2300, 1],
      ['Mineral Water', 1400, 4],
    ])
    expect(r.totalSen).toBe(6425)
  })
})

describe('parseReceipt: McDonald’s (deal lines, tax after total)', () => {
  it('applies the app deal to its item and treats service tax as a charge', () => {
    const r = parseReceipt(`
TAX INVOICE
ORD #86 -CSO #31- 24/11/2026 16:40:52
ITY ITEM                          TOTAL
1 MA AyamGrgSpicy               13.63
—     McD App Deals                -13.63
1 M Spicy Deluxe Burger         16.84
1 S Boz HotMilo                0.80
1 M Fries
1 No Add-On
1 No, Thanks
Subtotal                         17.64
TakeOut Total (incl Tax)          18.70
Visa                             18.70
:      TOTAL B% Service Tax               1.06`)
    expect(r.items).toEqual([
      { name: 'MA AyamGrgSpicy (deal)', priceSen: 0, qty: 1 },
      { name: 'M Spicy Deluxe Burger', priceSen: 1684, qty: 1 },
      { name: 'S Boz HotMilo', priceSen: 80, qty: 1 },
    ])
    expect(r.charges).toEqual([{ label: 'B% Service Tax', amountSen: 106 }])
    expect(r.subtotalSen).toBe(1764)
    expect(r.totalSen).toBe(1870)
    expect(sum(r.items) + sum(r.charges)).toBe(1870)
  })
})

describe('parseReceipt: FeedMe POS (qty first, /ea notes, included add-ons)', () => {
  it('reads a clean scan and ignores "+" add-ons that are already in the price', () => {
    const r = parseReceipt(`
Invoice no: 237482                ORDER
Date: 24/09/2026 22:24              38
Table Pax: 1
Qty  Item                         Price (MYR)
2    Bru Coffee (Takeaway) (0.00/ea)    10.80
     TA: Ikat Tepi +0.30
     50%
     Ice + 0.70
     P11 Bru Coffee + 4.40
2    T1 Cutting Tea (2.70/ea)            5.40
     Dine In
1    Maggie Goreng (0.00/ea)             8.00
     Biasa + 8.00
1    D2 Brown Sugar Appam (3.50/ea)      3.50
6    Qty
     Subtotal                           27.70
     Bill rounding                       0.00
Total (MYR)                             27.70
Balance                                 27.70`)
    expect(r.items).toEqual([
      { name: 'Bru Coffee (Takeaway)', priceSen: 1080, qty: 2 },
      { name: 'T1 Cutting Tea', priceSen: 540, qty: 2 },
      { name: 'Maggie Goreng', priceSen: 800, qty: 1 },
      { name: 'D2 Brown Sugar Appam', priceSen: 350, qty: 1 },
    ])
    expect(r.charges).toEqual([])
    expect(r.totalSen).toBe(2770)
    expect(sum(r.items)).toBe(2770)
  })

  it('skips leading OCR junk before the quantity', () => {
    const r = parseReceipt(`
Qty  Item                                Price (MYR)
Rat: nd 2 Bru Coffee (Takeaway) (0.00/ea)          10.80 Bes
fr 5     {        TA: Ikat Tepl +0.30                           fase or B=
pi.   \\ 2  T1icCutting Tea (2.70/ea)                  5.40 SEs      a
Subtotal 16.20`)
    expect(r.items.map((i) => [i.name, i.priceSen, i.qty])).toEqual([
      ['Bru Coffee (Takeaway)', 1080, 2],
      ['T1icCutting Tea', 540, 2],
    ])
  })
})

describe('parseReceipt: two-line items (name, then unit / qty / total)', () => {
  it('joins each name with the price line under it', () => {
    const r = parseReceipt(`
Operation Hour: 01.00pm-03.00am
Order: 11:50 PM (Pre Bill)
Date: Sep 05,2026 12:09 AM
Item Price           Qty            Total(MYR)
Mineral Water
3.00                  3               9.00
Thai Green Tea (COLD)
8.50                  2              17.00
Teh O Limau (COLD)
5.00                  1               5.00
Icy Lemon Tea
28.00                 1 g            28.00
Subtotal                             59.00
+Service Charges, 10%                 5.90
Grand total                          64.90
Thank You! Come Again`)
    expect(r.items).toEqual([
      { name: 'Mineral Water', priceSen: 900, qty: 3 },
      { name: 'Thai Green Tea (COLD)', priceSen: 1700, qty: 2 },
      { name: 'Teh O Limau (COLD)', priceSen: 500, qty: 1 },
      { name: 'Icy Lemon Tea', priceSen: 2800, qty: 1 },
    ])
    expect(r.charges).toEqual([{ label: 'Service Charges, 10%', amountSen: 590 }])
    expect(r.totalSen).toBe(6490)
  })
})

describe('parseReceipt: repairs', () => {
  it('restores a line total that OCR dropped, using the printed subtotal', () => {
    const r = parseReceipt(`
Item                  U.P (RM) Price (RM)
2x Teh Halia                   4.50        9.00
3x Teh Tarik                 3.80       1        a ——
4x Mineral Water             3.50      14.00
Subtotal       34.40
Total 34.40`)
    expect(r.items.find((i) => i.name === 'Teh Tarik')).toEqual({ name: 'Teh Tarik', priceSen: 1140, qty: 3 })
    expect(sum(r.items)).toBe(3440)
  })
})

describe('parseReceipt: clipped OCR words', () => {
  it('still recognises a misspelt subtotal line instead of making it an item', () => {
    const r = parseReceipt('Qty Item Price\n2 Bru Coffee 10.80\n1 Maggle Goreng 8.00\naL Fa ubtota 18.80\nTotal (MYR) 18.80')
    expect(r.items.map((i) => i.name)).toEqual(['Bru Coffee', 'Maggle Goreng'])
    expect(r.subtotalSen).toBe(1880)
  })
})

describe('scoreParse', () => {
  it('prefers a parse whose items add up to the printed subtotal', () => {
    const good = parseReceipt('Item Price\nTeh 3.00\nKopi 2.00\nSubtotal 5.00\nTotal 5.00')
    const bad = parseReceipt('Item Price\nTeh 3.00\nSubtotal 5.00\nTotal 5.00')
    expect(scoreParse(good)).toBeGreaterThan(scoreParse(bad))
  })
})
