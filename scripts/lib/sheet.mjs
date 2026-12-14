// Pure pixel helpers for importing a 3x3 Gemini character sheet. RGBA Uint8Array in, mutated/inspected.
export const FRAMES = ['idle', 'blink', 'wave1', 'wave2', 'coffee', 'yawn', 'help', 'thumbs', 'onesec']

/** Keys a solid magenta (#FF00FF) background: for characters that wear green, which keyGreen would cut out. */
export function keyMagenta(rgba) {
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]
    const spill = Math.min(r, b) - g
    if (spill > 90) rgba[i + 3] = 0
    else if (spill > 25) {
      rgba[i + 3] = Math.round((255 * (90 - spill)) / 65)
      rgba[i] = r - spill
      rgba[i + 2] = b - spill
    } else if (spill > 0) {
      rgba[i] = r - spill
      rgba[i + 2] = b - spill
    }
  }
}

export function keyGreen(rgba) {
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]
    const m = Math.max(r, b)
    const spill = g - m
    if (spill > 90) rgba[i + 3] = 0
    else if (spill > 25) {
      rgba[i + 3] = Math.round((255 * (90 - spill)) / 65)
      rgba[i + 1] = m
    } else if (spill > 0) rgba[i + 1] = m
  }
}

/** Longest run of contiguous opaque (alpha > 128) pixels in row y. */
function longestRun(rgba, w, y) {
  let best = 0, run = 0
  for (let x = 0; x < w; x++) {
    if (rgba[(y * w + x) * 4 + 3] > 128) { run++; if (run > best) best = run } else run = 0
  }
  return best
}

/** Highest row with an opaque pixel, or -1 when the cell is empty. */
export function firstOpaqueRow(rgba, w, h) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 128) return y
  }
  return -1
}

/** Lowest row with an opaque pixel, or -1 when the cell is empty. */
export function lowestOpaqueRow(rgba, w, h) {
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 128) return y
  }
  return -1
}

/**
 * Head anchor: { x, top }.
 * `top` ignores thin protrusions (e.g. a waving hand raised above the hair): within the top 30% of
 * the figure (first to last opaque row), find the widest opaque run; `top` is the first row whose
 * longest opaque run is at least 40% of that. `x` is the midpoint of the opaque extent over the
 * band of 18% of the cell height starting at `top`.
 */
export function headAnchor(rgba, w, h) {
  const first = firstOpaqueRow(rgba, w, h)
  if (first < 0) return null
  const last = lowestOpaqueRow(rgba, w, h)
  const zoneEnd = first + Math.max(1, Math.round(0.3 * (last - first + 1)))
  const runs = []
  for (let y = first; y < zoneEnd; y++) runs.push(longestRun(rgba, w, y))
  const widest = Math.max(...runs)
  const top = first + runs.findIndex((r) => r >= 0.4 * widest)
  const end = Math.min(h, top + Math.round(0.18 * h))
  let left = w, right = -1
  for (let y = top; y < end; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 128) { if (x < left) left = x; if (x > right) right = x }
    }
  }
  return { x: (left + right) / 2, top }
}

export function checkCell(rgba, w, h, index, bg = 'green') {
  const name = `cell ${index} (${FRAMES[index - 1]})`
  const opaque = (x, y) => rgba[(y * w + x) * 4 + 3] > 128
  let count = 0
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 128) count++
  if (count < 0.02 * w * h) return `${name} is empty`
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (rgba[(y * w + x) * 4 + 3] !== 0) return `${name} background isn't solid ${bg}`
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((x < 2 || x >= w - 2 || y < 2) && opaque(x, y)) return `${name} touches the edge — is the grid 3×3?`
    }
  }
  return null
}

// Gemini's grid lines are not exact thirds, so the waist cut of the pose above can bleed a row or
// two into the top of a cell. If the cell's top rows are opaque but a fully clear row follows
// within 2% of the cell height, those rows belong to the neighbour: clear them.
export function clearTopBleed(rgba, w, h) {
  const rowClear = (y) => {
    for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] !== 0) return false
    return true
  }
  if (rowClear(0)) return
  const limit = Math.max(1, Math.round(0.02 * h))
  for (let y = 1; y <= limit && y < h; y++) {
    if (rowClear(y)) {
      rgba.fill(0, 0, y * w * 4)
      return
    }
  }
}
