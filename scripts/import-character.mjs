#!/usr/bin/env node
// Usage: node scripts/import-character.mjs <sheet.png> <id> [--label "<text>"] [--out <charactersDir>]
// Splits a 3x3 Gemini sheet (poses on solid #00FF00) into 9 keyed, aligned 350x350 webp frames plus face icons.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { FRAMES, checkCell, headAnchor, keyGreen } from './lib/sheet.mjs'

const OUT_SIZE = 350
const ANCHOR_Y = 0.06 // head top, as a fraction of the cell width, on the aligned canvas
const FACE_SIDE = 0.34 // face crop side, as a fraction of the cell width
const FACE_PAD = 0.02 // space above the head in the face crop

const usage = 'Usage: node scripts/import-character.mjs <sheet.png> <id> [--label "<text>"] [--out <charactersDir>]'

function fail(msg) {
  console.error(msg)
  process.exit(1)
}

const args = process.argv.slice(2)
let label
let out = 'resources/characters'
const pos = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--label') label = args[++i]
  else if (args[i] === '--out') out = args[++i]
  else pos.push(args[i])
}
const [sheetPath, id] = pos
if (!sheetPath || !id || pos.length > 2 || out === undefined) fail(usage)
if (!/^[a-z0-9-]{1,32}$/.test(id)) fail(`invalid id "${id}" (use 1-32 chars of a-z, 0-9, -)`)
label = label ?? id
if (label.length < 1 || label.length > 40) fail('label must be 1-40 characters')
if (!existsSync(sheetPath)) fail(`sheet not found: ${sheetPath}`)

try {
  const { data, info } = await sharp(sheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width
  const H = info.height
  const sheet = new Uint8Array(data.buffer, data.byteOffset, data.length)

  // Gemini watermark: bottom-right square, painted green before keying.
  const wm = Math.round(0.068 * W)
  for (let y = H - wm; y < H; y++) {
    for (let x = W - wm; x < W; x++) sheet.set([0, 255, 0, 255], (y * W + x) * 4)
  }

  const cells = []
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const x0 = Math.round((c * W) / 3)
      const x1 = Math.round(((c + 1) * W) / 3)
      const y0 = Math.round((r * H) / 3)
      const y1 = Math.round(((r + 1) * H) / 3)
      const w = x1 - x0
      const h = y1 - y0
      const rgba = new Uint8Array(w * h * 4)
      for (let y = 0; y < h; y++) rgba.set(sheet.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4), y * w * 4)
      keyGreen(rgba)
      cells.push({ rgba, w, h })
    }
  }

  for (let i = 0; i < 9; i++) {
    const err = checkCell(cells[i].rgba, cells[i].w, cells[i].h, i + 1)
    if (err) fail(err)
  }

  const anchors = cells.map((c) => headAnchor(c.rgba, c.w, c.h))
  const tops = anchors.map((a) => a.top).sort((a, b) => a - b)
  const median = tops[4]
  for (let i = 0; i < 9; i++) {
    if (Math.abs(anchors[i].top - median) > 0.08 * cells[i].h) fail(`head positions differ too much (cell ${i + 1})`)
  }

  // Align every cell so its head anchor lands at (cellW/2, 0.06*cellW) on a cell-sized transparent canvas.
  const cw = cells[0].w
  const ch = cells[0].h
  const side = Math.max(cw, ch)
  const targetX = side / 2
  const targetY = Math.round(ANCHOR_Y * cw)
  const canvases = cells.map((cell, i) => {
    const canvas = new Uint8Array(side * side * 4)
    const dx = Math.round(targetX - anchors[i].x)
    const dy = targetY - anchors[i].top
    for (let y = 0; y < cell.h; y++) {
      const ty = y + dy
      if (ty < 0 || ty >= side) continue
      for (let x = 0; x < cell.w; x++) {
        const tx = x + dx
        if (tx < 0 || tx >= side) continue
        const s = (y * cell.w + x) * 4
        canvas.set(cell.rgba.subarray(s, s + 4), (ty * side + tx) * 4)
      }
    }
    return canvas
  })

  const raw = { raw: { width: side, height: side, channels: 4 } }
  const webps = await Promise.all(
    canvases.map((c) =>
      sharp(c, raw).resize(OUT_SIZE, OUT_SIZE).webp({ quality: 82, alphaQuality: 90 }).toBuffer()
    )
  )

  const faceSide = Math.round(FACE_SIDE * cw)
  const faceLeft = Math.min(Math.max(0, Math.round(targetX - faceSide / 2)), side - faceSide)
  const faceTop = Math.min(Math.max(0, targetY - Math.round(FACE_PAD * cw)), side - faceSide)
  const face = sharp(canvases[0], raw).extract({ left: faceLeft, top: faceTop, width: faceSide, height: faceSide })
  const face32 = await face.clone().resize(32, 32).png().toBuffer()
  const face64 = await face.clone().resize(64, 64).png().toBuffer()

  // Everything computed; now write.
  mkdirSync(join(out, id), { recursive: true })
  FRAMES.forEach((f, i) => writeFileSync(join(out, id, `${f}.webp`), webps[i]))
  writeFileSync(join(out, id, 'face32.png'), face32)
  writeFileSync(join(out, id, 'face64.png'), face64)

  const castPath = join(out, 'cast.json')
  const cast = existsSync(castPath) ? JSON.parse(readFileSync(castPath, 'utf8')) : { characters: [] }
  const entry = cast.characters.find((e) => e.id === id)
  if (entry) entry.label = label
  else cast.characters.push({ id, label })
  writeFileSync(castPath, JSON.stringify(cast, null, 2) + '\n')
  console.log(`imported ${id} (${label}) into ${join(out, id)}`)
} catch (e) {
  fail(e instanceof Error ? e.message : String(e))
}
