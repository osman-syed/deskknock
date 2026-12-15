import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { deriveTeamKeys, seal, open } from '../../src/core/teamCrypto'

const S1 = 'a'.repeat(64)
const S2 = 'b'.repeat(64)

describe('teamCrypto', () => {
  it('deriveTeamKeys is deterministic', () => {
    const a = deriveTeamKeys(S1)
    const b = deriveTeamKeys(S1)
    expect(a.authToken).toBe(b.authToken)
    expect(a.roomId).toBe(b.roomId)
    expect(a.payloadKey.equals(b.payloadKey)).toBe(true)
    expect(a.payloadKey.length).toBe(32)
  })
  it('rejects invalid secrets', () => {
    expect(() => deriveTeamKeys('abcd')).toThrow()
    expect(() => deriveTeamKeys('Z'.repeat(64))).toThrow()
  })
  it('roomId equals sha256(authToken)', () => {
    const k = deriveTeamKeys(S1)
    expect(k.roomId).toBe(createHash('sha256').update(k.authToken, 'utf8').digest('hex'))
  })
  it('different secrets give different roomId and payloadKey', () => {
    const a = deriveTeamKeys(S1)
    const b = deriveTeamKeys(S2)
    expect(a.roomId).not.toBe(b.roomId)
    expect(a.payloadKey.equals(b.payloadKey)).toBe(false)
  })
  it('seal/open round-trips unicode', () => {
    const { payloadKey } = deriveTeamKeys(S1)
    const msg = 'hej \u{1F6AA} knock åäö 你好'
    expect(open(payloadKey, seal(payloadKey, msg))).toBe(msg)
  })
  it('open rejects tampered', () => {
    const { payloadKey } = deriveTeamKeys(S1)
    const buf = Buffer.from(seal(payloadKey, 'hello'), 'base64')
    buf[14] ^= 1
    expect(open(payloadKey, buf.toString('base64'))).toBeNull()
  })
  it('open rejects wrong key', () => {
    const sealed = seal(deriveTeamKeys(S1).payloadKey, 'hello')
    expect(open(deriveTeamKeys(S2).payloadKey, sealed)).toBeNull()
  })
  it('open rejects garbage', () => {
    const { payloadKey } = deriveTeamKeys(S1)
    expect(open(payloadKey, '!!')).toBeNull()
    expect(open(payloadKey, '')).toBeNull()
  })
  it('seal uses fresh nonce', () => {
    const { payloadKey } = deriveTeamKeys(S1)
    expect(seal(payloadKey, 'x')).not.toBe(seal(payloadKey, 'x'))
  })
})
