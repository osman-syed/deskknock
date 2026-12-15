#!/usr/bin/env node
// Run before packaging: the installer must carry a valid team.json (relay address + team secret),
// unless DESKKNOCK_LAN_ONLY=1. Same rules as src/core/teamConfig.ts. Never prints the file's contents.
import { readFileSync } from 'node:fs'
import { relayUrlProblem } from './relay-url.mjs'

const LAN_ONLY = process.env.DESKKNOCK_LAN_ONLY === '1'

function problem() {
  let raw
  try {
    raw = readFileSync('team.json', 'utf8')
  } catch {
    return 'team.json not found in ' + process.cwd()
  }
  let v
  try {
    v = JSON.parse(raw)
  } catch {
    return 'team.json is not valid JSON'
  }
  if (!v || typeof v !== 'object') return 'team.json must be a JSON object'
  if (typeof v.relayUrl !== 'string') return 'team.json relayUrl must be a string'
  const urlProblem = relayUrlProblem(v.relayUrl)
  if (urlProblem) return `team.json ${urlProblem}`
  if (typeof v.secret !== 'string' || !/^[0-9a-f]{64}$/.test(v.secret)) return 'team.json secret must be 64 lowercase hex characters'
  return null
}

const p = problem()
if (!p) {
  console.log('team.json OK: the installer will include the team relay')
} else if (LAN_ONLY) {
  console.log(`DESKKNOCK_LAN_ONLY=1: building a LAN-only installer (${p})`)
} else {
  console.error(`check-team: ${p}.`)
  console.error('Create it with `node scripts/make-team.mjs wss://<relay-host>/ws` (see docs/RELAY.md),')
  console.error('or build a LAN-only installer with `DESKKNOCK_LAN_ONLY=1 npm run dist`.')
  process.exit(1)
}
