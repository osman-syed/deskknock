import { describe, it, expect } from 'vitest';
import { sanitizeSettings } from '../../src/core/settingsInput';
import type { Settings } from '../../src/core/store';

const cur: Settings = { peerId: 'me', name: 'Me', muted: false, paused: false, port: 47321, manualPeers: [], messages: [{ text: 'Hi', replies: ['Yo'], pose: 'idle' }], characterId: 'c03', myStatus: { kind: 'available' } };
const CAST = ['c01', 'c03', 'c05'] as const;
const base = { name: 'Me', muted: false, port: 47321, manualPeers: [] };

describe('sanitizeSettings messages', () => {
  it('undefined keeps current list', () => {
    expect(sanitizeSettings(base, cur, CAST)?.messages).toEqual(cur.messages);
  });
  it('null or non-array rejects the save', () => {
    expect(sanitizeSettings({ ...base, messages: null }, cur, CAST)).toBeNull();
    expect(sanitizeSettings({ ...base, messages: 'x' }, cur, CAST)).toBeNull();
  });
  it('sanitizes a provided list', () => {
    const r = sanitizeSettings({ ...base, messages: [{ text: 'A', replies: ['a', ' '], pose: 'idle' }, { text: '', replies: ['x'], pose: 'idle' }] }, cur, CAST);
    expect(r?.messages).toEqual([{ text: 'A', replies: ['a'], pose: 'idle' }]);
  });
});

describe('sanitizeSettings characterId', () => {
  it('missing keeps the current value', () => {
    expect(sanitizeSettings(base, cur, CAST)?.characterId).toBe('c03');
  });
  it('accepted only when it is in the cast', () => {
    expect(sanitizeSettings({ ...base, characterId: 'c05' }, cur, CAST)?.characterId).toBe('c05');
    expect(sanitizeSettings({ ...base, characterId: 'c09' }, cur, CAST)?.characterId).toBe('c03');
    expect(sanitizeSettings({ ...base, characterId: 'c05' }, cur, [])?.characterId).toBe('c03');
    expect(sanitizeSettings({ ...base, characterId: 5 }, cur, CAST)?.characterId).toBe('c03');
    expect(sanitizeSettings({ ...base, characterId: '../x' }, cur, [...CAST, '../x'])?.characterId).toBe('c03');
  });
});

describe('sanitizeSettings untrusted fields', () => {
  it('never takes peerId or paused from the renderer', () => {
    const r = sanitizeSettings({ ...base, peerId: 'evil', paused: true }, cur, CAST);
    expect(r?.peerId).toBe('me');
    expect(r?.paused).toBe(false);
  });
});

describe('sanitizeSettings myStatus', () => {
  it('missing keeps current', () => {
    const c = { ...cur, myStatus: { kind: 'busy' as const } };
    expect(sanitizeSettings(base, c, CAST)?.myStatus).toEqual({ kind: 'busy' });
  });
  it('provided goes through parseStatus', () => {
    expect(sanitizeSettings({ ...base, myStatus: { kind: 'away', until: 5 } }, cur, CAST)?.myStatus).toEqual({ kind: 'away', until: 5 });
    expect(sanitizeSettings({ ...base, myStatus: { kind: 'zzz' } }, cur, CAST)?.myStatus).toEqual({ kind: 'available' });
  });
});
