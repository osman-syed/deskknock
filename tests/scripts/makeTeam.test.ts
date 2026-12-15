import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, chmodSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseTeamConfig } from '../../src/core/teamConfig'

const script = resolve(__dirname, '../../scripts/make-team.mjs')
let dir: string
const run = (...args: string[]) => spawnSync('node', [script, ...args], { cwd: dir, encoding: 'utf8' })
const file = () => join(dir, 'team.json')
const mode = () => statSync(file()).mode & 0o777

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'mkteam-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('make-team.mjs', () => {
  it('URL only writes valid team.json with mode 0600', () => {
    const r = run('wss://r.example.com/ws')
    expect(r.status).toBe(0)
    const cfg = parseTeamConfig(readFileSync(file(), 'utf8'))
    expect(cfg?.relayUrl).toBe('wss://r.example.com/ws')
    expect(mode()).toBe(0o600)
  })
  it('refuses to overwrite without --force', () => {
    run('wss://r.example.com/ws')
    const before = readFileSync(file(), 'utf8')
    expect(run('wss://r.example.com/ws').status).toBe(1)
    expect(readFileSync(file(), 'utf8')).toBe(before)
  })
  it('--force writes a new secret and fixes permissions', () => {
    run('wss://r.example.com/ws')
    const before = readFileSync(file(), 'utf8')
    chmodSync(file(), 0o644)
    expect(run('wss://r.example.com/ws', '--force').status).toBe(0)
    expect(readFileSync(file(), 'utf8')).not.toBe(before)
    expect(mode()).toBe(0o600)
  })
  it('--out and flag-first ordering work', () => {
    const out = join(dir, 'o.json')
    expect(run('--out', out, 'wss://r.example.com/ws').status).toBe(0)
    expect(parseTeamConfig(readFileSync(out, 'utf8'))).not.toBeNull()
  })
  it('http url exits 1', () => {
    expect(run('http://r.example.com').status).toBe(1)
  })
  it('relay URL without exactly /ws, or without a host, exits 1 and writes nothing', () => {
    for (const u of ['wss://x.workers.dev', 'wss://x.workers.dev/ws/', 'wss:///ws', 'wss://x.workers.dev/ws?a=1']) {
      const r = run(u)
      expect(r.status, u).toBe(1)
      expect(r.stderr, u).toMatch(/\/ws/)
      expect(() => statSync(file()), u).toThrow()
    }
  })
})
