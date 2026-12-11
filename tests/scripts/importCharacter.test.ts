import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp, { type OverlayOptions } from 'sharp'

const script = resolve(__dirname, '../../scripts/import-character.mjs')
const FRAMES = ['idle', 'blink', 'wave1', 'wave2', 'coffee', 'yawn', 'help', 'thumbs', 'onesec']
let dir: string
let sheet: string
let badSheet: string
const run = (...args: string[]) => spawnSync('node', [script, ...args], { encoding: 'utf8' })

async function makeSheet(path: string, emptyCell?: number) {
  const overlays: OverlayOptions[] = []
  for (let i = 0; i < 9; i++) {
    if (i === emptyCell) continue
    const ox = (i % 3) * 300
    const oy = Math.floor(i / 3) * 300
    overlays.push({ input: { create: { width: 140, height: 200, channels: 3, background: '#101840' } }, left: ox + 80, top: oy + 100 })
    overlays.push({ input: { create: { width: 60, height: 60, channels: 3, background: '#e0b090' } }, left: ox + 120, top: oy + 40 })
  }
  await sharp({ create: { width: 900, height: 900, channels: 3, background: '#00ff00' } }).composite(overlays).png().toFile(path)
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'impchar-'))
  sheet = join(dir, 'sheet.png')
  badSheet = join(dir, 'bad.png')
  await makeSheet(sheet)
  await makeSheet(badSheet, 4)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('import-character.mjs', () => {
  it('imports a sheet and upserts cast.json', async () => {
    const out = join(dir, 'out')
    const r = run(sheet, 't1', '--label', 'Test', '--out', out)
    expect(r.status, r.stderr).toBe(0)
    for (const f of FRAMES) {
      const file = join(out, 't1', `${f}.webp`)
      expect(existsSync(file)).toBe(true)
      const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      expect([info.width, info.height]).toEqual([350, 350])
      expect(data[3]).toBe(0)
    }
    expect(existsSync(join(out, 't1', 'face32.png'))).toBe(true)
    expect(existsSync(join(out, 't1', 'face64.png'))).toBe(true)
    expect(JSON.parse(readFileSync(join(out, 'cast.json'), 'utf8'))).toEqual({ characters: [{ id: 't1', label: 'Test' }] })
    expect(run(sheet, 't2', '--out', out).status).toBe(0)
    expect(JSON.parse(readFileSync(join(out, 'cast.json'), 'utf8')).characters).toEqual([
      { id: 't1', label: 'Test' },
      { id: 't2', label: 't2' }
    ])
  })
  it('re-importing an existing id without --label keeps its label; --label overrides', () => {
    const out = join(dir, 'out-label')
    expect(run(sheet, 'k1', '--label', 'Navy hoodie', '--out', out).status).toBe(0)
    expect(run(sheet, 'k1', '--out', out).status).toBe(0)
    expect(JSON.parse(readFileSync(join(out, 'cast.json'), 'utf8')).characters).toEqual([{ id: 'k1', label: 'Navy hoodie' }])
    expect(run(sheet, 'k1', '--label', 'Other', '--out', out).status).toBe(0)
    expect(JSON.parse(readFileSync(join(out, 'cast.json'), 'utf8')).characters).toEqual([{ id: 'k1', label: 'Other' }])
  })
  it('places the figure so its lowest opaque row is the frame bottom, in every frame', async () => {
    const out = join(dir, 'out-bottom')
    expect(run(sheet, 'b1', '--out', out).status).toBe(0)
    for (const f of FRAMES) {
      const { data } = await sharp(join(out, 'b1', `${f}.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      expect(data[(349 * 350 + 175) * 4 + 3], f).toBeGreaterThan(200)
    }
  })
  it('rejects a sheet with an empty cell and writes nothing', () => {
    const out = join(dir, 'out2')
    const r = run(badSheet, 't3', '--out', out)
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('cell 5 (coffee) is empty')
    expect(existsSync(join(out, 't3'))).toBe(false)
  })
  it('rejects a bad id', () => {
    expect(run(sheet, '../x', '--out', join(dir, 'out3')).status).toBe(1)
  })
  it('rejects a missing sheet', () => {
    expect(run(join(dir, 'nope.png'), 't4', '--out', join(dir, 'out4')).status).toBe(1)
  })
})
