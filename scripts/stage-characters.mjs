#!/usr/bin/env node
// Run before packaging: merges the public cast (resources/characters, committed) with the
// private cast (resources/characters-private, git-ignored: fan-art characters that must never
// reach the public repo) into .cast-staging/, which electron-builder ships as `characters`.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const PUBLIC = 'resources/characters'
const PRIVATE = 'resources/characters-private'
const STAGE = '.cast-staging'

const readCast = (dir) => JSON.parse(readFileSync(join(dir, 'cast.json'), 'utf8')).characters

rmSync(STAGE, { recursive: true, force: true })
mkdirSync(STAGE, { recursive: true })
cpSync(PUBLIC, STAGE, { recursive: true })
const cast = readCast(PUBLIC)

if (existsSync(join(PRIVATE, 'cast.json'))) {
  const ids = new Set(cast.map((c) => c.id))
  for (const c of readCast(PRIVATE)) {
    if (ids.has(c.id)) {
      console.error(`private character id "${c.id}" clashes with a public one`)
      process.exit(1)
    }
    cpSync(join(PRIVATE, c.id), join(STAGE, c.id), { recursive: true })
    cast.push(c)
  }
  console.log(`cast: ${cast.length} characters (${readCast(PRIVATE).length} private)`)
} else {
  console.log(`cast: ${cast.length} characters (no private cast)`)
}
writeFileSync(join(STAGE, 'cast.json'), JSON.stringify({ characters: cast }, null, 2) + '\n')
