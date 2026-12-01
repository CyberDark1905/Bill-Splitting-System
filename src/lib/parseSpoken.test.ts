import { describe, expect, it } from 'vitest'
import { parseSpokenOrders } from './parseSpoken'

const brief = (text: string) => parseSpokenOrders(text).map((i) => `${i.qty}x ${i.name} ${(i.priceSen / 100).toFixed(2)}${i.unsure ? ' ?' : ''}`)

describe('parseSpokenOrders: how speech-to-text returns orders (one run of words)', () => {
  it('splits a continuous sentence at each price', () => {
    expect(brief('two teh tarik five sixty nasi lemak twelve fifty milo ais four ringgit')).toEqual([
      '2x Teh Tarik 5.60',
      '1x Nasi Lemak 12.50',
      '1x Milo Ais 4.00',
    ])
  })

  it('understands the common ways of saying a price', () => {
    expect(brief('roti canai one fifty')).toEqual(['1x Roti Canai 1.50'])
    expect(brief('nasi lemak twelve ringgit fifty sen')).toEqual(['1x Nasi Lemak 12.50'])
    expect(brief('nasi lemak twelve ringgit and fifty cents')).toEqual(['1x Nasi Lemak 12.50'])
    expect(brief('mee goreng RM ten')).toEqual(['1x Mee Goreng 10.00'])
    expect(brief('mee goreng rm 9.90')).toEqual(['1x Mee Goreng 9.90'])
    expect(brief('kopi o two point two')).toEqual(['1x Kopi O 2.20'])
    expect(brief('kopi o two point two zero')).toEqual(['1x Kopi O 2.20'])
    expect(brief('teh o limau three eighty')).toEqual(['1x Teh O Limau 3.80'])
    expect(brief('plain water fifty sen')).toEqual(['1x Plain Water 0.50'])
    expect(brief('kuih one oh five')).toEqual(['1x Kuih 1.05'])
    expect(brief('steamboat set one hundred twenty')).toEqual(['1x Steamboat Set 120.00 ?'])
    expect(brief('hookah eighteen ringgit')).toEqual(['1x Hookah 18.00'])
    expect(brief('teh tarik twenty five fifty')).toEqual(['1x Teh Tarik 25.50'])
  })

  it('reads quantities in front of the name', () => {
    expect(brief('3 teh tarik 11.40')).toEqual(['3x Teh Tarik 11.40'])
    expect(brief('2x roti canai 3.00')).toEqual(['2x Roti Canai 3.00'])
    expect(brief('four times mineral water fourteen ringgit')).toEqual(['4x Mineral Water 14.00'])
    expect(brief('dua milo ais eight ringgit')).toEqual(['2x Milo Ais 8.00'])
    expect(brief('one roti canai one fifty')).toEqual(['1x Roti Canai 1.50'])
  })

  it('flags a lone whole number as a price to check', () => {
    expect(brief('milo ais four nasi lemak twelve fifty')).toEqual(['1x Milo Ais 4.00 ?', '1x Nasi Lemak 12.50'])
  })

  it('treats "sixty two teh tarik" as 60 sen, then a quantity, and flags it', () => {
    expect(brief('nasi lemak twelve sixty two teh tarik five sixty')).toEqual([
      '1x Nasi Lemak 12.60 ?',
      '2x Teh Tarik 5.60',
    ])
    // ...but "twelve sixty five" at the end is just RM12.65
    expect(brief('nasi lemak twelve sixty five')).toEqual(['1x Nasi Lemak 12.65'])
  })

  it('fixes common mishearings of Malaysian food names', () => {
    expect(brief('tea tarik two eighty roti chanai one fifty nasi le mak twelve')).toEqual([
      '1x Teh Tarik 2.80',
      '1x Roti Canai 1.50',
      '1x Nasi Lemak 12.00 ?',
    ])
    expect(brief('milo ice four ringgit me goreng nine ringgit')).toEqual(['1x Milo Ais 4.00', '1x Mee Goreng 9.00'])
  })

  it('uses separator words and punctuation from dictation', () => {
    expect(brief('Teh tarik, 2.80. Roti canai, 1.50. Next nasi lemak 12.50')).toEqual([
      '1x Teh Tarik 2.80',
      '1x Roti Canai 1.50',
      '1x Nasi Lemak 12.50',
    ])
    expect(brief('teh tarik 2.80\nroti canai 1.50')).toEqual(['1x Teh Tarik 2.80', '1x Roti Canai 1.50'])
  })

  it('reads the "1 fried rice 2 ringgit 80 cents" style, however the phone writes it', () => {
    const want = ['1x Fried Rice 2.80', '2x Ice Water 0.50']
    expect(brief('1 fried rice 2 ringgit 80 cents 2 ice water 50 cents')).toEqual(want)
    expect(brief('one fried rice two ringgit eighty cents two ice water fifty cents')).toEqual(want)
    expect(brief('1 Fried rice, 2 ringgit 80 cents. 2 Ice water, 50 cents.')).toEqual(want)
    expect(brief('1 fried rice $2.80 2 ice water 50¢')).toEqual(want)
    expect(brief('1 fried rice 2 ringgit $0.80 2 ice water $0.50')).toEqual(want)
    // iPhone/Android in US English often write the cents as "$.80"
    expect(brief('1 Fried rice two ringgit $.80 2 ice water $.50')).toEqual(want)
    expect(brief('1 fried rice 2 ringgit and $.80 cents 2 ice water 50 cents')).toEqual(want)
    expect(brief('1 fried rice 2 ringgit .80 2 ice water .50')).toEqual(want)
    expect(brief('1 fried rice 2 ringgit 0.80 cents 2 ice water 0.50 cents')).toEqual(want)
    expect(brief('1 fried rice RM2 $.80 2 ice water $.50')).toEqual(want)
    expect(brief('1 fried rice 2 ringgit 80 2 ice water 50 sen')).toEqual(want)
    // common mishearings: "to" for two, "ring it", "sense"
    expect(brief('one fried rice to ringgit eighty cents to ice water fifty cents')).toEqual(want)
    expect(brief('1 fried rice 2 ring it 80 sense 2 ice water 50 sense')).toEqual(want)
    expect(brief('1 fried rice 2 ringgits 80 cents 2 ice water 50 cents')).toEqual(want)
  })

  it('does not swallow the next quantity after ringgit', () => {
    expect(brief('one chicken chop fifteen ringgit three teh o ais seven ringgit fifty cents')).toEqual([
      '1x Chicken Chop 15.00',
      '3x Teh O Ais 7.50',
    ])
    expect(brief('one fried rice two ringgit eighty two ice water fifty cents')).toEqual([
      '1x Fried Rice 2.80 ?',
      '2x Ice Water 0.50',
    ])
    expect(brief('nasi lemak five ringgit five cents')).toEqual(['1x Nasi Lemak 5.05'])
  })

  it('multiplies a price said with "each"', () => {
    expect(brief('2 ice water 50 cents each')).toEqual(['2x Ice Water 1.00'])
    expect(brief('2 ice water each 50 cents')).toEqual(['2x Ice Water 1.00'])
    expect(brief('1 fried rice 2 ringgit 80 cents each')).toEqual(['1x Fried Rice 2.80'])
  })

  it('keeps an item with no price so it can be filled in', () => {
    expect(brief('teh tarik next roti canai one fifty')).toEqual(['1x Teh Tarik 0.00 ?', '1x Roti Canai 1.50'])
  })

  it('ignores filler words', () => {
    expect(brief('and the nasi lemak is twelve fifty')).toEqual(['1x Nasi Lemak 12.50'])
  })

  it('returns nothing for empty or price-only input', () => {
    expect(parseSpokenOrders('')).toEqual([])
    expect(parseSpokenOrders('twelve fifty')).toEqual([])
  })
})
