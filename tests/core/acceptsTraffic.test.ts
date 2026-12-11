import { describe, it, expect } from 'vitest';
import { acceptsTrafficFrom } from '../../src/core/acceptsTraffic';
import { DEFAULT_CHARACTER } from '../../src/core/character';
import type { PeerView } from '../../src/core/peers';

const mk = (over: Partial<PeerView> = {}): PeerView => ({
  peerId: 'a', name: 'Ali', appVersion: '0.3.0', protocolVersion: 1, character: DEFAULT_CHARACTER,
  photoHash: null, online: true, compatible: true, paused: false, away: false, ...over,
});

describe('acceptsTrafficFrom', () => {
  it('compatible peer → true', () => expect(acceptsTrafficFrom(mk())).toBe(true));
  it('incompatible peer → false', () => expect(acceptsTrafficFrom(mk({ compatible: false }))).toBe(false));
  it('unknown peer → false', () => expect(acceptsTrafficFrom(undefined)).toBe(false));
});
