import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve(__dirname, '../../scripts/check-team.mjs')
const SECRET = 'ab'.repeat(32)
let dir: string
const run = (env: Record<string, string> = {}) => {
  const e = { ...process.env, ...env }
  if (!('DESKKNOCK_LAN_ONLY' in env)) delete e.DESKKNOCK_LAN_ONLY
  return spawnSync('node', [script], { cwd: dir, encoding: 'utf8', env: e })
}
const write = (v: unknown) => writeFileSync(join(dir, 'team.json'), typeof v === 'string' ? v : JSON.stringify(v))

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'chkteam-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('check-team.mjs', () => {
  it('exits 1 with a clear message when team.json is missing', () => {
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/team\.json/)
    expect(r.stderr).toMatch(/DESKKNOCK_LAN_ONLY=1/)
  })
  it('exits 0 with a valid team.json and does not print the secret', () => {
    write({ relayUrl: 'wss://r.example.com/ws', secret: SECRET })
    const r = run()
    expect(r.status).toBe(0)
    expect(r.stdout + r.stderr).not.toContain(SECRET)
  })
  it('exits 0 without team.json when DESKKNOCK_LAN_ONLY=1', () => {
    expect(run({ DESKKNOCK_LAN_ONLY: '1' }).status).toBe(0)
  })
  it('exits 1 for an invalid team.json without printing its contents', () => {
    const bad = 'ABCD'.repeat(16)
    write({ relayUrl: 'wss://r.example.com/ws', secret: bad })
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).not.toContain(bad)
  })
  it('exits 1 for a non-wss url and for broken JSON', () => {
    write({ relayUrl: 'https://r.example.com/ws', secret: SECRET })
    expect(run().status).toBe(1)
    write('{not json')
    expect(run().status).toBe(1)
  })
  it('DESKKNOCK_LAN_ONLY other than 1 does not bypass the check', () => {
    expect(run({ DESKKNOCK_LAN_ONLY: 'yes' }).status).toBe(1)
  })
  it('exits 1 for a relay URL without exactly /ws or without a host, naming the problem', () => {
    for (const relayUrl of ['wss://x.workers.dev', 'wss://x.workers.dev/ws/', 'wss:///ws', 'wss://x.workers.dev/ws#a']) {
      write({ relayUrl, secret: SECRET })
      const r = run()
      expect(r.status, relayUrl).toBe(1)
      expect(r.stderr, relayUrl).toMatch(/relayUrl/)
      expect(r.stdout + r.stderr).not.toContain(SECRET)
    }
  })
})
