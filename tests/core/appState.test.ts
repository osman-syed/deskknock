import { describe, it, expect } from 'vitest'
import { relayLabel } from '../../src/core/appState'

describe('relayLabel', () => {
  it('connected', () => {
    expect(relayLabel('connected')).toBe('Team relay: connected')
  })
  it('unreachable', () => {
    expect(relayLabel('unreachable')).toBe('Team relay unreachable — same-network teammates only')
  })
  it('connecting shows nothing', () => {
    expect(relayLabel('connecting')).toBeNull()
  })
  it('off shows nothing', () => {
    expect(relayLabel('off')).toBeNull()
  })
})
