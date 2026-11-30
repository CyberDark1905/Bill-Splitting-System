/**
 * Image clean-up for receipt photos, on plain grayscale pixel arrays so the same code runs
 * in the browser (canvas) and in Node (sharp) for testing.
 *
 * 1. findReceiptBox: find the receipt paper (the biggest bright region) so the table, hands
 *    and shadows around it don't turn into OCR garbage at the ends of lines.
 * 2. adaptiveThreshold: black/white per neighbourhood instead of one global cut-off, so a
 *    shadow across half the receipt doesn't wipe out the text in it.
 */

export interface Gray {
  data: Uint8Array | Uint8ClampedArray
  width: number
  height: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * "How white is this pixel": the smallest of R, G and B. Receipt paper is white (all three
 * high); wooden tables, skin and coloured backgrounds have at least one low channel.
 * Works on RGB or RGBA data (`channels` = 3 or 4).
 */
export function toWhiteness(rgb: ArrayLike<number>, width: number, height: number, channels: number): Uint8Array {
  const out = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < out.length; i++, p += channels) {
    const r = rgb[p]
    const g = rgb[p + 1]
    const b = rgb[p + 2]
    out[i] = r < g ? (r < b ? r : b) : g < b ? g : b
  }
  return out
}

/** Otsu's method: the threshold that best separates dark from bright pixels. */
export function otsu(data: ArrayLike<number>): number {
  const hist = new Array<number>(256).fill(0)
  for (let i = 0; i < data.length; i++) hist[data[i]]++
  const total = data.length
  let sum = 0
  for (let t = 0; t < 256; t++) sum += t * hist[t]
  let sumB = 0
  let wB = 0
  let best = 0
  let threshold = 127
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > best) {
      best = between
      threshold = t
    }
  }
  return threshold
}

/**
 * Bounding box of the receipt: the largest connected bright region, found on a small copy
 * of the image. Returns null when nothing receipt-like stands out (then use the whole photo).
 */
export function findReceiptBox(img: Gray): Box | null {
  const scale = Math.min(1, 240 / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))

  // Downsample (box average).
  const small = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x / scale)
      const y0 = Math.floor(y / scale)
      const x1 = Math.min(img.width, Math.floor((x + 1) / scale))
      const y1 = Math.min(img.height, Math.floor((y + 1) / scale))
      let s = 0
      let n = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          s += img.data[yy * img.width + xx]
          n++
        }
      }
      small[y * w + x] = n ? s / n : 0
    }
  }

  // Paper is the bright side of the Otsu split. A bright background (steel table, light wood)
  // can join the paper into one blob covering most of the photo, so if that happens, split
  // again within the bright pixels and keep the tighter blob when it looks like a solid sheet.
  const t1 = otsu(small)
  const first = largestBrightBlob(small, w, h, t1)
  let chosen = first
  if (!first || (first.box.width * first.box.height) / (w * h) > 0.7) {
    const brighter = Array.from(small).filter((v) => v > t1)
    if (brighter.length > 0) {
      const second = largestBrightBlob(small, w, h, otsu(brighter))
      const fill = second ? second.area / (second.box.width * second.box.height) : 0
      if (second && second.area >= w * h * 0.05 && fill >= 0.5) chosen = second
    }
  }
  if (!chosen) return null
  const bestArea = chosen.area
  const bestBox = chosen.box

  // Must be a meaningful chunk of the photo, and not simply the whole frame.
  if (bestArea < w * h * 0.05) return null
  if (bestBox.width > w * 0.97 && bestBox.height > h * 0.97) return null

  const pad = 4 // small-image pixels of margin
  const x = Math.max(0, bestBox.x - pad)
  const y = Math.max(0, bestBox.y - pad)
  const x2 = Math.min(w, bestBox.x + bestBox.width + pad)
  const y2 = Math.min(h, bestBox.y + bestBox.height + pad)
  const left = Math.min(img.width - 1, Math.floor(x / scale))
  const top = Math.min(img.height - 1, Math.floor(y / scale))
  return {
    x: left,
    y: top,
    width: Math.max(1, Math.min(img.width - left, Math.ceil((x2 - x) / scale))),
    height: Math.max(1, Math.min(img.height - top, Math.ceil((y2 - y) / scale))),
  }
}

/** Largest 4-connected region brighter than `t` (after closing small text gaps), on a small image. */
function largestBrightBlob(small: Uint8Array, w: number, h: number, t: number): { box: Box; area: number } | null {
  const bright = new Uint8Array(w * h)
  for (let i = 0; i < small.length; i++) bright[i] = small[i] > t ? 1 : 0
  const closed = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let on = 0
      for (let dy = -1; dy <= 1 && !on; dy++)
        for (let dx = -1; dx <= 1 && !on; dx++) {
          const yy = y + dy
          const xx = x + dx
          if (yy >= 0 && yy < h && xx >= 0 && xx < w && bright[yy * w + xx]) on = 1
        }
      closed[y * w + x] = on
    }

  // Largest 4-connected component.
  const label = new Int32Array(w * h)
  const stack: number[] = []
  let bestArea = 0
  let bestBox: Box | null = null
  let next = 1
  for (let start = 0; start < closed.length; start++) {
    if (!closed[start] || label[start]) continue
    let minX = w
    let minY = h
    let maxX = 0
    let maxY = 0
    let area = 0
    label[start] = next
    stack.push(start)
    while (stack.length) {
      const p = stack.pop()!
      const x = p % w
      const y = (p - x) / w
      area++
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q < 0 || q >= closed.length) continue
        if ((q === p - 1 && x === 0) || (q === p + 1 && x === w - 1)) continue
        if (closed[q] && !label[q]) {
          label[q] = next
          stack.push(q)
        }
      }
    }
    next++
    if (area > bestArea) {
      bestArea = area
      bestBox = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
    }
  }
  return bestBox ? { box: bestBox, area: bestArea } : null
}

/** Stretch contrast so the darkest 1% become black and the brightest 1% white. In place. */
export function stretchContrast(data: Uint8Array | Uint8ClampedArray, lowPct = 0.01, highPct = 0.01): void {
  const hist = new Array<number>(256).fill(0)
  for (let i = 0; i < data.length; i++) hist[data[i]]++
  const lowCut = data.length * lowPct
  const highCut = data.length * highPct
  let lo = 0
  let below = 0
  while (lo < 255 && below + hist[lo] < lowCut) below += hist[lo++]
  let hi = 255
  let above = 0
  while (hi > 0 && above + hist[hi] < highCut) above += hist[hi--]
  const range = Math.max(1, hi - lo)
  for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, ((data[i] - lo) * 255) / range))
}

/** Width to scale the cropped receipt to: big enough text for OCR, small enough to stay fast. */
export function ocrTargetWidth(cropWidth: number): number {
  return Math.round(Math.max(1200, Math.min(2000, cropWidth * 3)))
}

/**
 * Bradley-Roth adaptive threshold: a pixel is ink if it is `sensitivity`% darker than the
 * average of its neighbourhood. Handles shadows and uneven light across the receipt.
 */
export function adaptiveThreshold(img: Gray, windowFraction = 1 / 16, sensitivity = 12): Uint8Array {
  const { width: w, height: h, data } = img
  // Uint32 is enough for up to ~16.8M pixels (255 * pixels < 2^32) and uses half the memory.
  const integral = (w * h < 16_000_000 ? new Uint32Array((w + 1) * (h + 1)) : new Float64Array((w + 1) * (h + 1)))
  for (let y = 1; y <= h; y++) {
    let row = 0
    for (let x = 1; x <= w; x++) {
      row += data[(y - 1) * w + (x - 1)]
      integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + row
    }
  }
  const half = Math.max(8, Math.round((w * windowFraction) / 2))
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half)
    const y1 = Math.min(h, y + half + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half)
      const x1 = Math.min(w, x + half + 1)
      const count = (x1 - x0) * (y1 - y0)
      const sum =
        integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0]
      out[y * w + x] = data[y * w + x] * count * 100 < sum * (100 - sensitivity) ? 0 : 255
    }
  }
  return out
}
