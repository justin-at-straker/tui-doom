import {
  createImage,
  drawImage,
  drawShader,
  type Frame,
  freeImage,
  type Image,
  type Rect,
  setCell,
  updateImage,
} from "tui"

/**
 * Terminal video rendering modes:
 * - `half`: 1×2 half-blocks (`▀`) — 2 px/cell, exact per-pixel RGB
 * - `quad`: 2×2 Unicode quadrants (`▘▝▖▗...`) — 4 px/cell, 2× horizontal resolution
 * - `sext`: 2×3 Unicode sextants (`🬀..🬻`) — 6 px/cell, 3× total resolution
 * - `vga`:  True pixel RGBA via Kitty Graphics Protocol (`drawImage`) when `frame.graphics` is true
 */
export type VideoMode = "half" | "quad" | "sext" | "vga"

export const VIDEO_MODE_LABELS: Record<VideoMode, string> = {
  half: "HALF 1×2",
  quad: "QUAD 2×2",
  sext: "SEXT 2×3",
  vga: "VGA PX",
}

// 4x4 Bayer ordered dithering thresholds (matches tui's drawShader)
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const THRESHOLDS = BAYER.map((v) => (v + 0.5) / 16)

// 2x2 Quadrant code points indexed by 4-bit mask: bit0=TL, bit1=TR, bit2=BL, bit3=BR
export const QUADRANT_CHARS = new Uint32Array([
  0x0020, // 0000: space
  0x2598, // 0001: ▘ TL
  0x259d, // 0010: ▝ TR
  0x2580, // 0011: ▀ TL+TR
  0x2596, // 0100: ▖ BL
  0x258c, // 0101: ▌ TL+BL
  0x259e, // 0110: ▞ TR+BL
  0x259b, // 0111: ▛ TL+TR+BL
  0x2597, // 1000: ▗ BR
  0x259a, // 1001: ▚ TL+BR
  0x2590, // 1010: ▐ TR+BR
  0x259c, // 1011: ▜ TL+TR+BR
  0x2584, // 1100: ▄ BL+BR
  0x2599, // 1101: ▙ TL+BL+BR
  0x259f, // 1110: ▟ TR+BL+BR
  0x2588, // 1111: █ ALL
])

// 2x3 Sextant code points indexed by 6-bit mask:
// bit0=TL, bit1=TR, bit2=ML, bit3=MR, bit4=BL, bit5=BR
export const SEXTANT_CHARS = new Uint32Array(64)
for (let m = 0; m < 64; m++) {
  if (m === 0) {
    SEXTANT_CHARS[m] = 0x0020
  } else if (m === 21) {
    SEXTANT_CHARS[m] = 0x258c // ▌ left half
  } else if (m === 42) {
    SEXTANT_CHARS[m] = 0x2590 // ▐ right half
  } else if (m === 63) {
    SEXTANT_CHARS[m] = 0x2588 // █ full block
  } else {
    const offset = m - 1 - (m > 21 ? 1 : 0) - (m > 42 ? 1 : 0)
    SEXTANT_CHARS[m] = 0x1fb00 + offset
  }
}

export interface Framebuffer {
  mode: VideoMode
  width: number
  height: number
  /** Physical width/height ratio of one pixel (1.0 = square, 0.5 = 1:2 tall, 0.75 = 3:4). */
  pixelAspect: number
  pixels: Int32Array
  /** Reusable RGBA buffer & tui Image handle for `vga` Kitty Graphics mode. */
  rgba: Uint8Array
  image: Image | null
}

// Pre-allocated scratch buffers for zero-allocation cell quantization
const cellR = new Uint8Array(6)
const cellG = new Uint8Array(6)
const cellB = new Uint8Array(6)

export function createFramebuffer(mode: VideoMode = "quad"): Framebuffer {
  return {
    mode,
    width: 0,
    height: 0,
    pixelAspect: pixelAspectForMode(mode),
    pixels: new Int32Array(1),
    rgba: new Uint8Array(4),
    image: null,
  }
}

export function pixelAspectForMode(mode: VideoMode): number {
  // Standard terminal cell is ~1 wide x 2 tall.
  // half (1x2) -> pixel is 1.0 x 1.0 (aspect 1.0)
  // quad (2x2) -> pixel is 0.5 x 1.0 (aspect 0.5)
  // sext (2x3) -> pixel is 0.5 x 0.667 (aspect 0.75)
  // vga        -> true square pixels (aspect 1.0)
  switch (mode) {
    case "quad":
      return 0.5
    case "sext":
      return 0.75
    case "half":
    case "vga":
      return 1.0
  }
}

export function availableVideoModes(hasGraphics: boolean): VideoMode[] {
  return hasGraphics ? ["vga", "quad", "half", "sext"] : ["quad", "half", "sext"]
}

export function nextVideoMode(current: VideoMode, hasGraphics: boolean): VideoMode {
  const modes = availableVideoModes(hasGraphics)
  const idx = modes.indexOf(current)
  return modes[(idx + 1) % modes.length] ?? "quad"
}

export function resizeFramebuffer(
  fb: Framebuffer,
  columns: number,
  rows: number,
  mode: VideoMode = fb.mode,
  cellSize?: { width: number; height: number } | null,
): boolean {
  const cols = Math.max(1, columns | 0)
  const rws = Math.max(1, rows | 0)

  let width: number
  let height: number
  let pixelAspect: number

  if (mode === "vga") {
    // Authentic high-res VGA/HD pixel grid capped for silky 60 FPS software raycasting
    const physW = cellSize ? cols * cellSize.width : cols * 8
    const physH = cellSize ? rws * cellSize.height : rws * 16
    const maxW = 360
    const maxH = 220
    const scale = Math.min(1, maxW / Math.max(1, physW), maxH / Math.max(1, physH))
    width = Math.max(64, Math.round(physW * scale))
    height = Math.max(40, Math.round(physH * scale))
    pixelAspect = 1.0
  } else if (mode === "sext") {
    width = cols * 2
    height = rws * 3
    pixelAspect = cellSize ? (cellSize.width / 2) / (cellSize.height / 3) : 0.75
  } else if (mode === "quad") {
    width = cols * 2
    height = rws * 2
    pixelAspect = cellSize ? (cellSize.width / 2) / (cellSize.height / 2) : 0.5
  } else {
    width = cols
    height = rws * 2
    pixelAspect = cellSize ? cellSize.width / (cellSize.height / 2) : 1.0
  }

  // Clamp aspect to sane range in case terminal reports odd cellSize
  pixelAspect = Math.max(0.35, Math.min(1.5, pixelAspect))

  const changed = fb.mode !== mode || fb.width !== width || fb.height !== height
  fb.mode = mode
  fb.pixelAspect = pixelAspect
  if (!changed) {
    return false
  }
  fb.width = width
  fb.height = height
  fb.pixels = new Int32Array(width * height)
  if (mode === "vga") {
    fb.rgba = new Uint8Array(width * height * 4)
  }
  return true
}

export function clearFramebuffer(fb: Framebuffer, color: number): void {
  fb.pixels.fill(color & 0xffffff)
}

export function mixColor(a: number, b: number, t: number): number {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t
  const ar = (a >> 16) & 255
  const ag = (a >> 8) & 255
  const ab = a & 255
  const br = (b >> 16) & 255
  const bg = (b >> 8) & 255
  const bb = b & 255
  const r = (ar + (br - ar) * k + 0.5) | 0
  const g = (ag + (bg - ag) * k + 0.5) | 0
  const bl = (ab + (bb - ab) * k + 0.5) | 0
  return (r << 16) | (g << 8) | bl
}

export function scaleColor(color: number, factor: number): number {
  const f = factor <= 0 ? 0 : factor
  const r = Math.min(255, (((color >> 16) & 255) * f + 0.5) | 0)
  const g = Math.min(255, (((color >> 8) & 255) * f + 0.5) | 0)
  const b = Math.min(255, ((color & 255) * f + 0.5) | 0)
  return (r << 16) | (g << 8) | b
}

export function plot(fb: Framebuffer, x: number, y: number, color: number, alpha = 1): void {
  const px = x | 0
  const py = y | 0
  if (px < 0 || py < 0 || px >= fb.width || py >= fb.height || alpha <= 0) {
    return
  }
  const idx = py * fb.width + px
  fb.pixels[idx] = alpha >= 1 ? color & 0xffffff : mixColor(fb.pixels[idx] ?? 0, color, alpha)
}

export function fillBox(
  fb: Framebuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  alpha = 1,
): void {
  const left = Math.max(0, x | 0)
  const top = Math.max(0, y | 0)
  const right = Math.min(fb.width, (x + w) | 0)
  const bottom = Math.min(fb.height, (y + h) | 0)
  if (left >= right || top >= bottom || alpha <= 0) {
    return
  }
  if (alpha >= 1) {
    const c = color & 0xffffff
    for (let py = top; py < bottom; py++) {
      fb.pixels.fill(c, py * fb.width + left, py * fb.width + right)
    }
    return
  }
  for (let py = top; py < bottom; py++) {
    const row = py * fb.width
    for (let px = left; px < right; px++) {
      fb.pixels[row + px] = mixColor(fb.pixels[row + px] ?? 0, color, alpha)
    }
  }
}

export function fillDisc(
  fb: Framebuffer,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  alpha = 1,
): void {
  if (radius <= 0 || alpha <= 0) {
    return
  }
  const rx = radius / fb.pixelAspect
  const ry = radius
  const minX = Math.max(0, Math.floor(cx - rx - 1))
  const maxX = Math.min(fb.width - 1, Math.ceil(cx + rx + 1))
  const minY = Math.max(0, Math.floor(cy - ry - 1))
  const maxY = Math.min(fb.height - 1, Math.ceil(cy + ry + 1))
  for (let py = minY; py <= maxY; py++) {
    const dy = (py + 0.5 - cy) / ry
    const row = py * fb.width
    for (let px = minX; px <= maxX; px++) {
      const dx = (px + 0.5 - cx) / rx
      const norm = Math.hypot(dx, dy)
      const cov = Math.max(0, Math.min(1, (1 - norm) * radius + 0.5))
      if (cov > 0) {
        const a = cov * alpha
        fb.pixels[row + px] =
          a >= 1 ? color & 0xffffff : mixColor(fb.pixels[row + px] ?? 0, color, a)
      }
    }
  }
}

export function drawLine(
  fb: Framebuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  alpha = 1,
): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    plot(fb, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, color, alpha)
  }
}

export function tintFramebuffer(fb: Framebuffer, color: number, alpha: number): void {
  if (alpha <= 0.01) {
    return
  }
  const pixels = fb.pixels
  const len = fb.width * fb.height
  for (let i = 0; i < len; i++) {
    pixels[i] = mixColor(pixels[i] ?? 0, color, alpha)
  }
}

/**
 * Fast 2-color per-cell quantizer (max-variance channel split + 1 k-means refinement step).
 * Packs `(mask, fg, bg)` into caller without heap allocation.
 */
function quantizeCell(
  count: number,
  glyphs: Uint32Array,
  frame: Frame,
  col: number,
  row: number,
): void {
  let minR = 255
  let maxR = 0
  let minG = 255
  let maxG = 0
  let minB = 255
  let maxB = 0

  for (let i = 0; i < count; i++) {
    const r = cellR[i] ?? 0
    const g = cellG[i] ?? 0
    const b = cellB[i] ?? 0
    if (r < minR) minR = r
    if (r > maxR) maxR = r
    if (g < minG) minG = g
    if (g > maxG) maxG = g
    if (b < minB) minB = b
    if (b > maxB) maxB = b
  }

  const spanR = maxR - minR
  const spanG = maxG - minG
  const spanB = maxB - minB
  const maxSpan = spanR >= spanG ? (spanR >= spanB ? spanR : spanB) : spanG >= spanB ? spanG : spanB

  const bayerIdx = ((row & 3) << 2) | (col & 3)
  const th = THRESHOLDS[bayerIdx] ?? 0.5

  // Smooth/near-uniform cell fast path: average all sub-pixels into a clean solid block
  // so subtle shading never turns into noisy high-contrast cell speckles.
  if (maxSpan <= 10) {
    let sumR = 0
    let sumG = 0
    let sumB = 0
    for (let i = 0; i < count; i++) {
      sumR += cellR[i] ?? 0
      sumG += cellG[i] ?? 0
      sumB += cellB[i] ?? 0
    }
    const avg =
      (((sumR / count + 0.5) | 0) << 16) |
      (((sumG / count + 0.5) | 0) << 8) |
      ((sumB / count + 0.5) | 0)
    setCell(frame.cells, col, row, 0x2588, frame.styles.rgb(avg, avg, th, th))
    return
  }

  // Initial partition along widest RGB channel
  let fgR = 0
  let fgG = 0
  let fgB = 0
  let fgN = 0
  let bgR = 0
  let bgG = 0
  let bgB = 0
  let bgN = 0

  const useR = spanR >= spanG && spanR >= spanB
  const useG = !useR && spanG >= spanB
  const mid = useR ? (minR + maxR) * 0.5 : useG ? (minG + maxG) * 0.5 : (minB + maxB) * 0.5

  for (let i = 0; i < count; i++) {
    const r = cellR[i] ?? 0
    const g = cellG[i] ?? 0
    const b = cellB[i] ?? 0
    const v = useR ? r : useG ? g : b
    if (v >= mid) {
      fgR += r
      fgG += g
      fgB += b
      fgN++
    } else {
      bgR += r
      bgG += g
      bgB += b
      bgN++
    }
  }

  if (fgN === 0 || bgN === 0) {
    const c = ((cellR[0] ?? 0) << 16) | ((cellG[0] ?? 0) << 8) | (cellB[0] ?? 0)
    setCell(frame.cells, col, row, 0x2588, frame.styles.rgb(c, c, th, th))
    return
  }

  let cFgR = fgR / fgN
  let cFgG = fgG / fgN
  let cFgB = fgB / fgN
  let cBgR = bgR / bgN
  let cBgG = bgG / bgN
  let cBgB = bgB / bgN

  // One k-means refinement pass in full 3D RGB space for crisp diagonal/color edges
  fgR = 0
  fgG = 0
  fgB = 0
  fgN = 0
  bgR = 0
  bgG = 0
  bgB = 0
  bgN = 0
  let mask = 0

  for (let i = 0; i < count; i++) {
    const r = cellR[i] ?? 0
    const g = cellG[i] ?? 0
    const b = cellB[i] ?? 0
    const dFg = (r - cFgR) ** 2 + (g - cFgG) ** 2 + (b - cFgB) ** 2
    const dBg = (r - cBgR) ** 2 + (g - cBgG) ** 2 + (b - cBgB) ** 2
    if (dFg <= dBg) {
      mask |= 1 << i
      fgR += r
      fgG += g
      fgB += b
      fgN++
    } else {
      bgR += r
      bgG += g
      bgB += b
      bgN++
    }
  }

  if (fgN > 0) {
    cFgR = fgR / fgN
    cFgG = fgG / fgN
    cFgB = fgB / fgN
  }
  if (bgN > 0) {
    cBgR = bgR / bgN
    cBgG = bgG / bgN
    cBgB = bgB / bgN
  }

  const fgCol = (((cFgR + 0.5) | 0) << 16) | (((cFgG + 0.5) | 0) << 8) | ((cFgB + 0.5) | 0)
  const bgCol = (((cBgR + 0.5) | 0) << 16) | (((cBgG + 0.5) | 0) << 8) | ((cBgB + 0.5) | 0)
  const codePoint = glyphs[mask] ?? 0x2588
  setCell(frame.cells, col, row, codePoint, frame.styles.rgb(fgCol, bgCol, th, th))
}

function presentSubpixelBlocks(
  frame: Frame,
  rect: Rect,
  fb: Framebuffer,
  subRows: 2 | 3,
  glyphs: Uint32Array,
): void {
  const pixels = fb.pixels
  const w = fb.width
  const h = fb.height
  const cols = Math.min(rect.columns, w >> 1)
  const rows = Math.min(rect.rows, Math.floor(h / subRows))
  const count = subRows === 2 ? 4 : 6

  for (let row = 0; row < rows; row++) {
    const py0 = row * subRows
    const row0 = py0 * w
    const row1 = (py0 + 1) * w
    const row2 = subRows === 3 ? (py0 + 2) * w : 0
    const screenY = rect.y + row

    for (let col = 0; col < cols; col++) {
      const px0 = col * 2
      const p0 = pixels[row0 + px0] ?? 0
      const p1 = pixels[row0 + px0 + 1] ?? 0
      const p2 = pixels[row1 + px0] ?? 0
      const p3 = pixels[row1 + px0 + 1] ?? 0

      cellR[0] = (p0 >> 16) & 255
      cellG[0] = (p0 >> 8) & 255
      cellB[0] = p0 & 255
      cellR[1] = (p1 >> 16) & 255
      cellG[1] = (p1 >> 8) & 255
      cellB[1] = p1 & 255
      cellR[2] = (p2 >> 16) & 255
      cellG[2] = (p2 >> 8) & 255
      cellB[2] = p2 & 255
      cellR[3] = (p3 >> 16) & 255
      cellG[3] = (p3 >> 8) & 255
      cellB[3] = p3 & 255

      if (subRows === 3) {
        const p4 = pixels[row2 + px0] ?? 0
        const p5 = pixels[row2 + px0 + 1] ?? 0
        cellR[4] = (p4 >> 16) & 255
        cellG[4] = (p4 >> 8) & 255
        cellB[4] = p4 & 255
        cellR[5] = (p5 >> 16) & 255
        cellG[5] = (p5 >> 8) & 255
        cellB[5] = p5 & 255
      }

      quantizeCell(count, glyphs, frame, rect.x + col, screenY)
    }
  }
}

function presentVgaImage(frame: Frame, rect: Rect, fb: Framebuffer): void {
  const len = fb.width * fb.height
  if (fb.rgba.length !== len * 4) {
    fb.rgba = new Uint8Array(len * 4)
  }
  const pixels = fb.pixels
  const rgba = fb.rgba
  for (let i = 0; i < len; i++) {
    const c = pixels[i] ?? 0
    const at = i * 4
    rgba[at] = (c >> 16) & 255
    rgba[at + 1] = (c >> 8) & 255
    rgba[at + 2] = c & 255
    rgba[at + 3] = 255
  }

  if (!fb.image) {
    fb.image = createImage(rgba, fb.width, fb.height)
  } else {
    updateImage(fb.image, rgba, fb.width, fb.height)
  }
  drawImage(frame, rect, fb.image)
}

export function releaseFramebufferResources(frame: Frame, fb: Framebuffer): void {
  if (fb.image) {
    freeImage(frame, fb.image)
    fb.image = null
  }
}

export function presentFramebuffer(frame: Frame, rect: Rect, fb: Framebuffer): void {
  if (fb.mode === "vga" && frame.graphics) {
    presentVgaImage(frame, rect, fb)
    return
  }
  if (fb.mode === "sext") {
    presentSubpixelBlocks(frame, rect, fb, 3, SEXTANT_CHARS)
    return
  }
  if (fb.mode === "quad") {
    presentSubpixelBlocks(frame, rect, fb, 2, QUADRANT_CHARS)
    return
  }
  const pixels = fb.pixels
  const w = fb.width
  drawShader(frame, rect, (x, y) => pixels[y * w + x] ?? 0)
}
