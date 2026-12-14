import { describe, it, expect } from 'vitest';
import { AVAILABLE, STATUS_COLORS, parseStatus, effectiveStatus, statusLabel } from '../../src/core/status';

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
