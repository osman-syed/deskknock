import { describe, it, expect } from 'vitest';
import { AVAILABLE, STATUS_COLORS, parseStatus, effectiveStatus, statusExpired, statusLabel, lastSeenText } from '../../src/core/status';

describe('status', () => {
  it('invalid input parses as available', () => {
    expect(parseStatus(undefined)).toEqual({ kind: 'available' });
    expect(parseStatus({ kind: 'x' })).toEqual({ kind: 'available' });
    expect(parseStatus('busy')).toEqual({ kind: 'available' });
  });
  it('invalid until is dropped, valid kept', () => {
    expect(parseStatus({ kind: 'busy', until: 'x' })).toEqual({ kind: 'busy' });
    expect(parseStatus({ kind: 'busy', until: 0 })).toEqual({ kind: 'busy' });
    expect(parseStatus({ kind: 'meeting', until: 1_700_000_000_000 })).toEqual({ kind: 'meeting', until: 1_700_000_000_000 });
  });
  it('expired until reads as available', () => {
    expect(effectiveStatus({ kind: 'busy', until: 1000 }, 2000)).toEqual(AVAILABLE);
    expect(effectiveStatus({ kind: 'busy', until: 3000 }, 2000)).toEqual({ kind: 'busy', until: 3000 });
  });
  it('labels', () => {
    const at = (h: number) => new Date(2026, 10, 12, h, 0, 0).getTime();
    expect(statusLabel({ kind: 'meeting', until: at(15) }, at(14))).toBe('In a meeting · till 15:00');
    expect(statusLabel({ kind: 'busy' }, 0)).toBe('Busy');
    expect(statusLabel({ kind: 'away' }, 0)).toBe('Away');
    expect(statusLabel({ kind: 'available' }, 0)).toBe('Available');
  });
  it('colours', () => {
    expect(STATUS_COLORS).toEqual({ available: '#22b35e', meeting: '#8b5cf6', busy: '#f59e0b', away: '#b8bdc6' });
  });
});

describe('lastSeenText', () => {
  const now = 10_000_000_000;
  const ago = (ms: number) => lastSeenText(now - ms, now);
  const M = 60_000, H = 60 * M, D = 24 * H;
  it('unknown is Offline', () => expect(lastSeenText(null, 0)).toBe('Offline'));
  it('formats by threshold', () => {
    expect(ago(30_000)).toBe('Last seen just now');
    expect(ago(5 * M)).toBe('Last seen 5m ago');
    expect(ago(3 * H)).toBe('Last seen 3h ago');
    expect(ago(30 * H)).toBe('Last seen yesterday');
    expect(ago(3 * D)).toBe('Last seen 3d ago');
    expect(ago(15 * D)).toBe('Last seen 2w ago');
  });
});

describe('statusExpired', () => {
  it('true only for a timed status whose until has passed', () => {
    expect(statusExpired({ kind: 'busy', until: 1000 }, 1000)).toBe(true);
    expect(statusExpired({ kind: 'busy', until: 1001 }, 1000)).toBe(false);
    expect(statusExpired({ kind: 'meeting' }, 1000)).toBe(false);
    expect(statusExpired(AVAILABLE, 1000)).toBe(false);
  });
});
