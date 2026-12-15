import { describe, it, expect } from 'vitest'
import { parseTeamConfig } from '../../src/core/teamConfig'

const secret = 'ab'.repeat(32)

describe('parseTeamConfig', () => {
  it('valid parses', () => {
    expect(parseTeamConfig(JSON.stringify({ relayUrl: 'wss://r.example.com/ws', secret }))).toEqual({
      relayUrl: 'wss://r.example.com/ws',
      secret
    })
  })
  it('http url rejected', () => {
    expect(parseTeamConfig(JSON.stringify({ relayUrl: 'https://r.example.com', secret }))).toBeNull()
  })
  it('short secret rejected', () => {
    expect(parseTeamConfig(JSON.stringify({ relayUrl: 'wss://r.example.com/ws', secret: 'abcd' }))).toBeNull()
  })
  it('non-json gives null', () => {
    expect(parseTeamConfig('not json')).toBeNull()
  })
  it('relay URL must be wss://<host>/ws exactly', () => {
    const bad = [
      'wss://x.workers.dev',
      'wss://x.workers.dev/',
      'wss://x.workers.dev/ws/',
      'wss://x.workers.dev/wss',
      'wss://x.workers.dev/ws?token=1',
      'wss://x.workers.dev/ws?',
      'wss://x.workers.dev/ws#frag',
      'wss://user:pw@x.workers.dev/ws',
      'wss:///ws',
      'wss://',
      'ws://x.workers.dev/ws',
      'wss x.workers.dev/ws'
    ]
    for (const relayUrl of bad) expect(parseTeamConfig(JSON.stringify({ relayUrl, secret })), relayUrl).toBeNull()
    for (const relayUrl of ['wss://x.workers.dev/ws', 'wss://relay.example.com:8443/ws']) {
      expect(parseTeamConfig(JSON.stringify({ relayUrl, secret }))?.relayUrl, relayUrl).toBe(relayUrl)
    }
  })
})
