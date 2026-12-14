import { describe, it, expect } from 'vitest'
import { relayPill } from '../../src/core/appState'

describe('relayPill', () => {
  it('connected: short text, full text in the title', () => {
    expect(relayPill('connected')).toEqual({ text: 'Relay on', title: 'Team relay: connected' })
  })
  it('unreachable: short text, full text in the title', () => {
    expect(relayPill('unreachable')).toEqual({ text: 'Relay down', title: 'Team relay unreachable — same-network teammates only' })
  })
  it('connecting shows nothing', () => {
    expect(relayPill('connecting')).toBeNull()
  })
  it('off shows nothing', () => {
    expect(relayPill('off')).toBeNull()
  })
})
