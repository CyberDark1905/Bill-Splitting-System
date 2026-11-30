// Dev tool: run receipt photos through OCR outside the browser to compare preprocessing modes.
// Usage: node scripts/ocr-bench.mjs <mode> <image> [image...]
//   mode "current"  = what the app does today (grayscale + global contrast stretch, PSM 6)
//   mode "improved" = candidate pipeline (see preprocessImproved)
import sharp from 'sharp'
import { createWorker, PSM } from 'tesseract.js'
import { parseReceipt, scoreParse } from '../src/lib/parseReceipt.ts'
import { adaptiveThreshold, findReceiptBox, toWhiteness } from '../src/lib/receiptImage.ts'

const [mode, ...files] = process.argv.slice(2)
if (!mode || files.length === 0) {
  console.error('usage: node scripts/ocr-bench.mjs <current|improved> <image...>')
  process.exit(1)
}

async function preprocessCurrent(file) {
  const img = sharp(file).rotate()
  const { width } = await img.metadata()
  const target = width > 1800 ? 1800 : width < 1000 ? 1400 : width
  return img.resize({ width: target }).grayscale().normalise({ lower: 2, upper: 98 }).png().toBuffer()
}

// Candidate pipeline: crop to the receipt, upscale so text is big, then (optionally)
// adaptive threshold to remove shadows.
async function preprocessImproved(file, binarize = true) {
  const rgb = await sharp(file).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const { width, height } = rgb.info
  const whiteness = toWhiteness(rgb.data, width, height, rgb.info.channels)
  const box = findReceiptBox({ data: whiteness, width, height }) ?? { x: 0, y: 0, width, height }
  if (process.env.DEBUG) console.error('box', box, 'of', width, 'x', height)
  const targetWidth = Math.max(1200, Math.min(2000, box.width * 3))
  const resized = await sharp(rgb.data, { raw: { width, height, channels: rgb.info.channels } })
    .extract({ left: box.x, top: box.y, width: box.width, height: box.height })
    .resize({ width: targetWidth, kernel: 'lanczos3' })
    .toColourspace('b-w')
    .normalise({ lower: 1, upper: 99 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (resized.info.channels !== 1) throw new Error(`expected 1 channel, got ${resized.info.channels}`)
  let pixels = resized.data
  if (binarize) pixels = adaptiveThreshold({ data: pixels, width: resized.info.width, height: resized.info.height })
  return sharp(Buffer.from(pixels), { raw: { width: resized.info.width, height: resized.info.height, channels: 1 } })
    .png()
    .toBuffer()
}

const worker = await createWorker('eng', 1)
await worker.setParameters({
  tessedit_pageseg_mode: process.env.PSM ?? PSM.SINGLE_BLOCK,
  preserve_interword_spaces: '1',
  user_defined_dpi: '300',
})
for (const file of files) {
  const buf =
    mode === 'improved'
      ? await preprocessImproved(file)
      : mode === 'crop'
        ? await preprocessImproved(file, false)
        : await preprocessCurrent(file)
  if (process.env.SAVE) await sharp(buf).toFile(`${process.env.SAVE}/${file.split(/[\\/]/).pop()}.${mode}.png`)
  if (process.env.PARSE) {
    const { data } = await worker.recognize(buf)
    const p = parseReceipt(data.text)
    const items = p.items.reduce((s, i) => s + i.priceSen, 0)
    const charges = p.charges.reduce((s, c) => s + c.amountSen, 0)
    console.log(`\n### ${file.split(/[\\/]/).pop()} [${mode}] score ${Math.round(scoreParse(p))}`)
    for (const i of p.items) console.log(`  ${i.qty}x ${i.name}  ${(i.priceSen / 100).toFixed(2)}`)
    for (const c of p.charges) console.log(`  [charge] ${c.label}  ${(c.amountSen / 100).toFixed(2)}`)
    console.log(`  items ${(items / 100).toFixed(2)} | subtotal ${p.subtotalSen === null ? '?' : (p.subtotalSen / 100).toFixed(2)} | items+charges ${((items + charges) / 100).toFixed(2)} | total ${p.totalSen === null ? '?' : (p.totalSen / 100).toFixed(2)}`)
    continue
  }
  const { data } = await worker.recognize(buf)
  console.log(`\n===== ${file.split(/[\\/]/).pop()} (${mode}, confidence ${Math.round(data.confidence)}) =====`)
  console.log(data.text)
}
await worker.terminate()
