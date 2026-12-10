#!/usr/bin/env node
// Usage: node scripts/make-team.mjs wss://<relay-host>/ws [--out <path>] [--force]
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, writeFileSync } from 'node:fs'
import { relayUrlProblem } from './relay-url.mjs'

const args = process.argv.slice(2)
let force = false
let out = 'team.json'
let relayUrl
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--force') force = true
  else if (args[i] === '--out') out = args[++i]
  else if (!args[i].startsWith('--')) relayUrl = args[i]
}

const usage = 'Usage: node scripts/make-team.mjs wss://<relay-host>/ws [--out <path>] [--force]'
if (!relayUrl) {
  console.error(usage)
  process.exit(1)
}
const urlProblem = relayUrlProblem(relayUrl)
if (urlProblem) {
  console.error(`${urlProblem}.\n${usage}`)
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
chmodSync(out, 0o600)
console.log(`Wrote ${out}`)
