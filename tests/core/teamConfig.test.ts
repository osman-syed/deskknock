import { describe, it, expect } from 'vitest'
import { parseTeamConfig } from '../../src/core/teamConfig'

const secret = 'ab'.repeat(32)

describe('parseTeamConfig', () => {
  it('valid parses', () => {
    expect(parseTeamConfig(JSON.stringify({ relayUrl: 'wss://r.example.com', secret }))).toEqual({
      relayUrl: 'wss://r.example.com',
      secret
    })
  })
  it('http url rejected', () => {
    expect(parseTeamConfig(JSON.stringify({ relayUrl: 'https://r.example.com', secret }))).toBeNull()
  })
  it('short secret rejected', () => {
    expect(parseTeamConfig(JSON.stringify({ relayUrl: 'wss://r.example.com', secret: 'abcd' }))).toBeNull()
  })
  it('non-json gives null', () => {
    expect(parseTeamConfig('not json')).toBeNull()
  })
})
