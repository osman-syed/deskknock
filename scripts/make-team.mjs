#!/usr/bin/env node
// Usage: node scripts/make-team.mjs <relayUrl> [--out <path>] [--force]
import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const force = args.includes('--force')
const outIdx = args.indexOf('--out')
const out = outIdx >= 0 ? args[outIdx + 1] : 'team.json'
const relayUrl = args.find((a, i) => !a.startsWith('--') && i !== outIdx + 1)

if (!relayUrl || !relayUrl.startsWith('wss://')) {
  console.error('Usage: node scripts/make-team.mjs wss://<relay-host> [--out <path>] [--force]')
  process.exit(1)
}
if (!out) {
  console.error('--out needs a path')
  process.exit(1)
}
if (existsSync(out) && !force) {
  console.error(`${out} already exists; pass --force to overwrite`)
  process.exit(1)
}
const secret = randomBytes(32).toString('hex')
writeFileSync(out, JSON.stringify({ relayUrl, secret }, null, 2) + '\n', { mode: 0o600 })
console.log(`Wrote ${out}`)
