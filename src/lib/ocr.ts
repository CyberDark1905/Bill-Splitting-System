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
// Phone browsers cap canvas size/memory (iPhone Safari: ~16.7M pixels per canvas, and a
// shared budget across all canvases). Keep the image we hand to OCR well under that.
const OCR_MAX_PIXELS = 6_000_000

interface Picture {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

/**
 * Decode the photo. createImageBitmap is fastest, but some phone browsers reject certain
 * files or options, so fall back to a plain <img> (which also honours EXIF rotation).
 */
async function loadPicture(file: File): Promise<Picture> {
  try {
    const bitmap = await createImageBitmap(file)
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
  } catch {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch {
      URL.revokeObjectURL(url)
      throw new Error("This photo format couldn't be opened. Try a JPG/PNG, or a screenshot of the photo.")
    }
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  }
}

function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error(`Couldn't create a ${c.width}x${c.height} image on this phone (out of memory).`)
  return ctx
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function grayToCanvas(g: Gray): HTMLCanvasElement {
  const c = canvas(g.width, g.height)
  const ctx = context2d(c)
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
  const pic = await loadPicture(file)
  try {
    // 1. Find the receipt on a reduced copy.
    const scale = Math.min(1, ANALYSIS_MAX / Math.max(pic.width, pic.height))
    const aw = Math.max(1, Math.round(pic.width * scale))
    const ah = Math.max(1, Math.round(pic.height * scale))
    const a = canvas(aw, ah)
    const actx = context2d(a)
    actx.drawImage(pic.source, 0, 0, aw, ah)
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
    // Long receipts are tall: shrink if needed so the image stays within phone memory limits.
    let tw = ocrTargetWidth(sw)
    let th = Math.round((sh / sw) * tw)
    if (tw * th > OCR_MAX_PIXELS) {
      const k = Math.sqrt(OCR_MAX_PIXELS / (tw * th))
      tw = Math.round(tw * k)
      th = Math.round(th * k)
    }
    a.width = a.height = 0 // release the analysis canvas before allocating the next one
    const c = canvas(tw, th)
    const ctx = context2d(c)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(pic.source, sx, sy, sw, sh, 0, 0, tw, th)
    const px = ctx.getImageData(0, 0, tw, th).data

    // 3. Grayscale + contrast stretch.
    const gray = new Uint8Array(tw * th)
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = (px[p] * 299 + px[p + 1] * 587 + px[p + 2] * 114) / 1000
    }
    stretchContrast(gray)
    c.width = c.height = 0
    return { data: gray, width: tw, height: th }
  } finally {
    pic.close()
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
