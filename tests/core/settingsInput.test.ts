import { describe, it, expect } from 'vitest';
import { sanitizeSettings } from '../../src/core/settingsInput';
import type { Settings } from '../../src/core/store';

const cur: Settings = { peerId: 'me', name: 'Me', muted: false, paused: false, port: 47321, manualPeers: [], messages: [{ text: 'Hi', replies: ['Yo'], pose: 'idle' }], characterId: 'c03', myStatus: { kind: 'available' } };
const base = { name: 'Me', muted: false, port: 47321, manualPeers: [] };

describe('sanitizeSettings messages', () => {
  it('undefined keeps current list', () => {
    expect(sanitizeSettings(base, cur)?.messages).toEqual(cur.messages);
  });
  it('null or non-array rejects the save', () => {
    expect(sanitizeSettings({ ...base, messages: null }, cur)).toBeNull();
    expect(sanitizeSettings({ ...base, messages: 'x' }, cur)).toBeNull();
  });
  it('sanitizes a provided list', () => {
    const r = sanitizeSettings({ ...base, messages: [{ text: 'A', replies: ['a', ' '], pose: 'idle' }, { text: '', replies: ['x'], pose: 'idle' }] }, cur);
    expect(r?.messages).toEqual([{ text: 'A', replies: ['a'], pose: 'idle' }]);
  });
});

describe('sanitizeSettings characterId', () => {
  it('is not editable: always keeps the current value', () => {
    expect(sanitizeSettings(base, cur)?.characterId).toBe('c03');
    expect(sanitizeSettings({ ...base, characterId: 'c09' }, cur)?.characterId).toBe('c03');
  });
});

describe('sanitizeSettings myStatus', () => {
  it('missing keeps current', () => {
    const c = { ...cur, myStatus: { kind: 'busy' as const } };
    expect(sanitizeSettings(base, c)?.myStatus).toEqual({ kind: 'busy' });
  });
  it('provided goes through parseStatus', () => {
    expect(sanitizeSettings({ ...base, myStatus: { kind: 'away', until: 5 } }, cur)?.myStatus).toEqual({ kind: 'away', until: 5 });
    expect(sanitizeSettings({ ...base, myStatus: { kind: 'zzz' } }, cur)?.myStatus).toEqual({ kind: 'available' });
  });
});
