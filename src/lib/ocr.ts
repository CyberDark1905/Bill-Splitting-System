import { parseReceipt, scoreParse, type ParsedReceipt } from './parseReceipt'
import { adaptiveThreshold, findReceiptBox, ocrTargetWidth, stretchContrast, toWhiteness, type Gray } from './receiptImage'

export type OcrProgress = (status: string, progress: number | null) => void

export interface ScanResult {
  /** Raw OCR text of the reading that was kept (shown under "What the scanner read") */
  text: string
  parsed: ParsedReceipt
}

// Phone photos can be 4000px+. Analyse a copy no bigger than this (long side).
const ANALYSIS_MAX = 2400

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function grayToCanvas(g: Gray): HTMLCanvasElement {
  const c = canvas(g.width, g.height)
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(g.width, g.height)
  for (let i = 0, p = 0; i < g.data.length; i++, p += 4) {
    img.data[p] = img.data[p + 1] = img.data[p + 2] = g.data[i]
    img.data[p + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

/**
 * Crop the photo to the receipt paper and return a large, contrast-stretched grayscale image.
 * The crop is re-drawn from the full-resolution photo so no detail is lost.
 */
async function prepare(file: File): Promise<Gray> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    // 1. Find the receipt on a reduced copy.
    const scale = Math.min(1, ANALYSIS_MAX / Math.max(bitmap.width, bitmap.height))
    const aw = Math.round(bitmap.width * scale)
    const ah = Math.round(bitmap.height * scale)
    const a = canvas(aw, ah)
    const actx = a.getContext('2d', { willReadFrequently: true })!
    actx.drawImage(bitmap, 0, 0, aw, ah)
    const rgba = actx.getImageData(0, 0, aw, ah).data
    const box = findReceiptBox({ data: toWhiteness(rgba, aw, ah, 4), width: aw, height: ah }) ?? {
      x: 0,
      y: 0,
      width: aw,
      height: ah,
    }

    // 2. Re-draw just the receipt from the original photo at OCR-friendly size.
    const sx = box.x / scale
    const sy = box.y / scale
    const sw = box.width / scale
    const sh = box.height / scale
    const tw = ocrTargetWidth(sw)
    const th = Math.round((sh / sw) * tw)
    const c = canvas(tw, th)
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, tw, th)
    const px = ctx.getImageData(0, 0, tw, th).data

    // 3. Grayscale + contrast stretch.
    const gray = new Uint8Array(tw * th)
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = (px[p] * 299 + px[p + 1] * 587 + px[p + 2] * 114) / 1000
    }
    stretchContrast(gray)
    return { data: gray, width: tw, height: th }
  } finally {
    bitmap.close()
  }
}

function isPerfect(p: ParsedReceipt): boolean {
  const items = p.items.reduce((s, i) => s + i.priceSen, 0)
  const charges = p.charges.reduce((s, c) => s + c.amountSen, 0)
  return p.items.length > 0 && p.subtotalSen === items && (p.totalSen === null || p.totalSen === items + charges)
}

/**
 * Read a receipt photo on the device. Runs two readings (plain contrast, then shadow-cleaned)
 * and keeps the one whose items best match the receipt's printed subtotal and total.
 */
export async function scanReceipt(file: File, onProgress: OcrProgress): Promise<ScanResult> {
  onProgress('Finding the receipt in your photo', null)
  const gray = await prepare(file)

  onProgress('Loading text reader (first time can take a moment)', null)
  // Loaded lazily so the app opens fast; the library is only needed when scanning.
  const { createWorker, PSM } = await import('tesseract.js')
  let pass = 1
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(`Reading receipt (pass ${pass} of 2)`, (pass - 1 + m.progress) / 2)
    },
  })
  try {
    await worker.setParameters({
      // "Single uniform block of text" keeps each receipt row on one line.
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    })

    const first = await worker.recognize(grayToCanvas(gray))
    let best: ScanResult = { text: first.data.text, parsed: parseReceipt(first.data.text) }
    if (isPerfect(best.parsed)) return best

    // Second reading with shadows evened out; keep whichever fits the receipt's totals better.
    pass = 2
    const cleaned: Gray = { data: adaptiveThreshold(gray), width: gray.width, height: gray.height }
    const second = await worker.recognize(grayToCanvas(cleaned))
    const alt: ScanResult = { text: second.data.text, parsed: parseReceipt(second.data.text) }
    if (scoreParse(alt.parsed) > scoreParse(best.parsed)) best = alt
    return best
  } finally {
    await worker.terminate()
  }
}
