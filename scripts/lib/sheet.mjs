// Pure pixel helpers for importing a 3x3 Gemini character sheet. RGBA Uint8Array in, mutated/inspected.
export const FRAMES = ['idle', 'blink', 'wave1', 'wave2', 'coffee', 'yawn', 'help', 'thumbs', 'onesec']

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

export function headAnchor(rgba, w, h) {
  let top = -1
  for (let y = 0; y < h && top < 0; y++) {
    for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 128) { top = y; break }
  }
  if (top < 0) return null
  const end = Math.min(h, top + Math.round(0.18 * h))
  let left = w, right = -1
  for (let y = top; y < end; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 128) { if (x < left) left = x; if (x > right) right = x }
    }
  }
  return { x: (left + right) / 2, top }
}

export function checkCell(rgba, w, h, index) {
  const name = `cell ${index} (${FRAMES[index - 1]})`
  const opaque = (x, y) => rgba[(y * w + x) * 4 + 3] > 128
  let count = 0
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 128) count++
  if (count < 0.02 * w * h) return `${name} is empty`
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (rgba[(y * w + x) * 4 + 3] !== 0) return `${name} background isn't solid green`
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((x < 2 || x >= w - 2 || y < 2) && opaque(x, y)) return `${name} touches the edge — is the grid 3×3?`
    }
  }
  return null
}
