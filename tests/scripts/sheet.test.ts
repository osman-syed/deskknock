import { describe, it, expect } from 'vitest'
import { keyGreen, keyMagenta, headAnchor, checkCell, clearTopBleed, FRAMES } from '../../scripts/lib/sheet.mjs'

const px = (...v: number[]) => new Uint8Array(v)
const blank = (w: number, h: number) => new Uint8Array(w * h * 4)
function block(w: number, h: number, x0: number, y0: number, x1: number, y1: number) {
  const a = blank(w, h)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a.set([200, 150, 120, 255], (y * w + x) * 4)
  return a
}

describe('keyMagenta', () => {
  it('removes pure magenta', () => {
    const a = px(255, 0, 255, 255)
    keyMagenta(a)
    expect(a[3]).toBe(0)
  })
  it('keeps green hair and skin opaque and unchanged', () => {
    const a = px(30, 160, 60, 255, 200, 150, 120, 255)
    keyMagenta(a)
    expect(Array.from(a)).toEqual([30, 160, 60, 255, 200, 150, 120, 255])
  })
  it('semi-keys spill 80 and despills red and blue', () => {
    const a = px(140, 40, 120, 255)
    keyMagenta(a)
    expect(a[3]).toBe(39)
    expect([a[0], a[2]]).toEqual([60, 40])
  })
})

describe('keyGreen', () => {
  it('removes pure green', () => {
    const a = px(0, 255, 0, 255)
    keyGreen(a)
    expect(a[3]).toBe(0)
  })
  it('semi-keys spill 80 and despills green', () => {
    const a = px(40, 120, 40, 255)
    keyGreen(a)
    expect(a[3]).toBe(39)
    expect(a[1]).toBe(40)
  })
  it('leaves skin untouched', () => {
    const a = px(200, 150, 120, 255)
    keyGreen(a)
    expect(Array.from(a)).toEqual([200, 150, 120, 255])
  })
})

describe('headAnchor', () => {
  it('finds top and centre x', () => {
    expect(headAnchor(block(100, 100, 40, 10, 59, 39), 100, 100)).toEqual({ x: 49.5, top: 10 })
  })
  it('returns null when empty', () => {
    expect(headAnchor(blank(100, 100), 100, 100)).toBeNull()
  })
  it('ignores a thin raised hand above the head: top is the head top', () => {
    const a = block(100, 100, 40, 30, 59, 59) // head
    for (let y = 60; y <= 99; y++) for (let x = 25; x <= 74; x++) a.set([30, 40, 90, 255], (y * 100 + x) * 4) // body
    for (let y = 10; y <= 29; y++) for (let x = 49; x <= 51; x++) a.set([200, 150, 120, 255], (y * 100 + x) * 4) // hand
    expect(headAnchor(a, 100, 100)).toEqual({ x: 49.5, top: 30 })
  })
  it('ignores a thin hand raised beside the head', () => {
    const a = block(100, 100, 40, 30, 59, 59)
    for (let y = 60; y <= 99; y++) for (let x = 25; x <= 74; x++) a.set([30, 40, 90, 255], (y * 100 + x) * 4)
    for (let y = 8; y <= 50; y++) for (let x = 64; x <= 66; x++) a.set([200, 150, 120, 255], (y * 100 + x) * 4)
    expect(headAnchor(a, 100, 100)?.top).toBe(30)
  })
})

describe('checkCell', () => {
  it('flags empty cells', () => {
    expect(checkCell(blank(100, 100), 100, 100, 5)).toBe('cell 5 (coffee) is empty')
  })
  it('flags edge contact', () => {
    expect(checkCell(block(100, 100, 0, 10, 59, 80), 100, 100, 1)).toContain('cell 1 (idle) touches the edge')
  })
  it('flags non-green background', () => {
    const a = block(100, 100, 30, 20, 70, 90)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) a.set([10, 10, 10, 255], (y * 100 + x) * 4)
    expect(checkCell(a, 100, 100, 2)).toBe("cell 2 (blink) background isn't solid green")
    expect(checkCell(a, 100, 100, 2, 'magenta')).toBe("cell 2 (blink) background isn't solid magenta")
  })
  it('accepts a centred block', () => {
    expect(checkCell(block(100, 100, 30, 20, 70, 90), 100, 100, 1)).toBeNull()
  })
})

describe('FRAMES', () => {
  it('lists nine frames in order', () => {
    expect(FRAMES).toEqual(['idle', 'blink', 'wave1', 'wave2', 'coffee', 'yawn', 'help', 'thumbs', 'onesec'])
  })
})

describe('clearTopBleed', () => {
  it('clears a thin strip from the cell above that is separated by a clear row', () => {
    const a = block(100, 100, 40, 30, 59, 99) // figure
    for (let x = 20; x <= 80; x++) a.set([30, 40, 90, 255], x * 4) // 1-row bleed at y=0
    clearTopBleed(a, 100, 100)
    expect(checkCell(a, 100, 100, 7)).toBeNull()
    expect(headAnchor(a, 100, 100)?.top).toBe(30)
  })
  it('leaves a figure that really reaches the top alone', () => {
    const a = block(100, 100, 40, 0, 59, 99)
    clearTopBleed(a, 100, 100)
    expect(checkCell(a, 100, 100, 7)).toMatch(/touches the edge/)
  })
  it('leaves a band thicker than 2% of the cell alone', () => {
    const a = block(100, 100, 40, 30, 59, 99)
    for (let y = 0; y < 5; y++) for (let x = 20; x <= 80; x++) a.set([30, 40, 90, 255], (y * 100 + x) * 4)
    clearTopBleed(a, 100, 100)
    expect(checkCell(a, 100, 100, 7)).toMatch(/touches the edge/)
  })
})
