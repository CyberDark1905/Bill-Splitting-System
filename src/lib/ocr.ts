export type OcrProgress = (status: string, progress: number | null) => void

/**
 * Prepare a phone photo for OCR: resize to a sensible width, convert to grayscale and
 * stretch the contrast. This makes a big difference on faint thermal-printer receipts.
 */
async function preprocess(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file)
  const targetWidth = bitmap.width > 1800 ? 1800 : bitmap.width < 1000 ? 1400 : bitmap.width
  const scale = targetWidth / bitmap.width
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  const gray = new Uint8ClampedArray(d.length / 4)
  const hist = new Array<number>(256).fill(0)
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000
    gray[j] = g
    hist[gray[j]]++
  }
  // Stretch between the 2nd and 98th percentile.
  const total = gray.length
  let lo = 0
  let hi = 255
  const cutoff = total * 0.02
  let below = 0
  while (lo < 255 && below + hist[lo] < cutoff) below += hist[lo++]
  let above = 0
  while (hi > 0 && above + hist[hi] < cutoff) above += hist[hi--]
  const range = Math.max(1, hi - lo)
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = ((gray[j] - lo) * 255) / range
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** Run on-device OCR on a receipt photo and return the raw text. */
export async function scanReceipt(file: File, onProgress: OcrProgress): Promise<string> {
  onProgress('Preparing photo', null)
  const canvas = await preprocess(file)

  onProgress('Loading text reader (first time can take a moment)', null)
  // Loaded lazily so the app opens fast; the library is only needed when scanning.
  const { createWorker, PSM } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress('Reading receipt', m.progress)
    },
  })
  try {
    // "Single uniform block of text" keeps each receipt row on one line.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(canvas)
    return data.text
  } finally {
    await worker.terminate()
  }
}
