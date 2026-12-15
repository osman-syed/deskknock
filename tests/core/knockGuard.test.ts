import { describe, it, expect } from 'vitest';
import { knockRefusal, refusalText, customMessage, engineRefusal, fitsPeer } from '../../src/core/knockGuard';
import type { PeerView } from '../../src/core/peers';

const mk = (over: Partial<PeerView> = {}): PeerView => ({
  peerId: 'a', name: 'Ali', appVersion: '0.3.0', protocolVersion: 1, characterId: 'c01', online: true, compatible: true, paused: false, away: false, status: { kind: 'available' }, lastSeen: null, ...over,
});

describe('knockRefusal', () => {
  it('knockable peer → null', () => {
    expect(knockRefusal('a', 'me', mk())).toBeNull();
    expect(knockRefusal('a', 'me', mk({ away: true }))).toBeNull();
  });
  it('self or a non-string id → self', () => {
    expect(knockRefusal('me', 'me', mk({ peerId: 'me' }))).toBe('self');
    expect(knockRefusal(42, 'me', undefined)).toBe('self');
  });
  it('unknown or offline peer → offline (wins over the rest)', () => {
    expect(knockRefusal('a', 'me', undefined)).toBe('offline');
    expect(knockRefusal('a', 'me', mk({ online: false, compatible: false, paused: true }))).toBe('offline');
  });
  it('incompatible → incompatible; paused → paused', () => {
    expect(knockRefusal('a', 'me', mk({ compatible: false, paused: true }))).toBe('incompatible');
    expect(knockRefusal('a', 'me', mk({ paused: true }))).toBe('paused');
  });
});

describe('refusalText', () => {
  it('maps each refusal to its copy', () => {
    expect(refusalText('offline', 'Sara')).toBe('Sara is offline');
    expect(refusalText('paused', 'Sara')).toBe('Sara has paused knocks');
    expect(refusalText('incompatible', 'Sara')).toBe('Sara needs to update DeskKnock');
    expect(refusalText('busy', 'Sara')).toBe("You're already knocking Sara");
    expect(refusalText('cooldown', 'Sara')).toBe('Sara just answered — try again in a moment');
    expect(refusalText('self', 'Sara')).toBe("You can't knock yourself");
  });
});

describe('engineRefusal', () => {
  it('unanswered knock → busy', () => {
    for (const kind of ['knocking', 'shown', 'queued', 'away', 'not-answered'] as const) {
      expect(engineRefusal({ kind })).toBe('busy');
    }
  });
  it('just answered → cooldown', () => {
    expect(engineRefusal({ kind: 'coming', canKnock: false, at: 0 })).toBe('cooldown');
    expect(engineRefusal({ kind: 'busy', until: 1, canKnock: false, at: 0 })).toBe('cooldown');
    expect(engineRefusal({ kind: 'text', text: 'x', canKnock: false, at: 0 })).toBe('cooldown');
    expect(engineRefusal({ kind: 'dismissed', canKnock: false, at: 0 })).toBe('cooldown');
  });
  it('engine sees the peer paused / offline → paused / offline', () => {
    expect(engineRefusal({ kind: 'paused' })).toBe('paused');
    expect(engineRefusal({ kind: 'idle', canKnock: false })).toBe('offline');
    expect(engineRefusal(undefined)).toBe('offline');
  });
});

describe('customMessage', () => {
  it('cleans to 100 chars and carries the plain replies', () => {
    expect(customMessage(' lunch\nat 1? ')).toEqual({ text: 'lunch at 1?', replies: ['Coming', 'Busy · 5 min'], pose: 'idle' });
    expect(customMessage('x'.repeat(150))?.text).toBe('x'.repeat(99) + '…');
  });
  it('empty after cleaning → null', () => {
    expect(customMessage('  \n ')).toBeNull();
  });
  it('carries the chosen pose', () => {
    expect(customMessage('lunch?', 'coffee')).toEqual({ text: 'lunch?', replies: ['Coming', 'Busy · 5 min'], pose: 'coffee' });
  });
});

describe('fitsPeer / tooLong', () => {
  it('refuses 30 skin-tone thumbs to a 0.4.1 peer (60 code points)', () => {
    expect(fitsPeer('👍🏽'.repeat(30), { appVersion: '0.4.1' }, 'message')).toBe(false);
    expect(fitsPeer('👍🏽'.repeat(20), { appVersion: '0.4.1' }, 'message')).toBe(true);
    expect(fitsPeer('👍🏽'.repeat(30), { appVersion: '0.5.0' }, 'message')).toBe(true);
    expect(fitsPeer('x'.repeat(80), { appVersion: '0.4.1' }, 'reply')).toBe(true);
    expect(fitsPeer('x'.repeat(81), { appVersion: '0.4.1' }, 'reply')).toBe(false);
  });
  it('refusalText tooLong', () => {
    expect(refusalText('tooLong', 'Stark')).toBe('Stark needs DeskKnock 0.5 for longer messages.');
  });
});
