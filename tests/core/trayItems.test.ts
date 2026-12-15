import { describe, it, expect } from 'vitest';
import { trayHeader, trayTeammateItems, TRAY_EMPTY_LABEL, type TrayChoice } from '../../src/core/trayItems';
import type { KnockMessage } from '../../src/core/messages';
import type { PeerView } from '../../src/core/peers';
import type { OutgoingView } from '../../src/core/knockEngine';

const mk = (peerId: string, name: string, over: Partial<PeerView> = {}): PeerView => ({
  peerId, name, appVersion: '0.1.0', protocolVersion: 1, characterId: 'c01', online: true, compatible: true, paused: false, away: false, status: { kind: 'available' }, lastSeen: null, ...over,
});
const NOW = new Date(2026, 10, 12, 14, 0, 0).getTime();
const MSGS: KnockMessage[] = [
  { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' },
  { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' },
];
const one = (p: PeerView, v?: OutgoingView, msgs: readonly KnockMessage[] = []) =>
  trayTeammateItems([p], v ? { [p.peerId]: v } : {}, NOW, 'me', msgs)[0];
const KNOCK: TrayChoice[] = [{ label: 'Just knock', kind: 'plain' }, { label: '✏️ Custom…', kind: 'custom' }];
const CANCEL: TrayChoice[] = [{ label: 'Cancel', kind: 'cancel' }];

describe('trayTeammateItems', () => {
  it('empty list → no items', () => {
    expect(trayTeammateItems([], {}, NOW, 'me', [])).toEqual([]);
  });
  it('excludes self and keeps the given (online-first, by name) order', () => {
    const peers = [mk('a', 'Ali'), mk('me', 'Osman'), mk('z', 'Zed'), mk('b', 'Bea', { online: false })];
    expect(trayTeammateItems(peers, {}, NOW, 'me', []).map((i) => i.peerId)).toEqual(['a', 'z', 'b']);
  });
  it('idle online peer → green dot alone, knock enabled, carries the character', () => {
    expect(one(mk('a', 'Ali'))).toEqual({
      peerId: 'a', label: '🟢  Ali', dot: '🟢', enabled: true, choices: KNOCK, characterId: 'c01',
    });
  });
  it('dismissed → the idle status and its dot', () => {
    expect(one(mk('a', 'Ali'), { kind: 'dismissed', canKnock: true, at: NOW })).toMatchObject({
      label: '🟢  Ali', dot: '🟢', enabled: true, choices: KNOCK,
    });
    expect(one(mk('a', 'Ali', { status: { kind: 'away' } }), { kind: 'dismissed', canKnock: true, at: NOW })).toMatchObject({
      label: '🔴  Ali  ·  Away', dot: '🔴',
    });
  });
  it('text reply shows for 60 s, then the idle status and its dot', () => {
    const meeting = mk('a', 'Ali', { status: { kind: 'meeting' } });
    expect(one(meeting, { kind: 'text', text: 'ok', canKnock: true, at: NOW - 30_000 })).toMatchObject({
      label: '🟢  Ali  ·  "ok"', dot: '🟢',
    });
    expect(one(meeting, { kind: 'text', text: 'ok', canKnock: true, at: NOW - 61_000 })).toMatchObject({
      label: '🟡  Ali  ·  In a meeting', dot: '🟡', enabled: true, choices: KNOCK,
    });
  });
  it('coming → 🟢 Coming', () => {
    expect(one(mk('a', 'Ali'), { kind: 'coming', canKnock: false, at: NOW })).toMatchObject({
      label: '🟢  Ali  ·  Coming', dot: '🟢', enabled: false, choices: [],
    });
  });
  it('text view → 🟢 "…"', () => {
    expect(one(mk('a', 'Ali'), { kind: 'text', text: 'after standup', canKnock: false, at: NOW })).toMatchObject({
      label: '🟢  Ali  ·  "after standup"', dot: '🟢', enabled: false, choices: [],
    });
  });
  for (const kind of ['knocking', 'shown', 'queued'] as const) {
    it(`${kind} → 🟡 Knocking… · Cancel`, () => {
      expect(one(mk('a', 'Ali'), { kind })).toMatchObject({
        label: '🟡  Ali  ·  Knocking… · Cancel', dot: '🟡', enabled: true, choices: CANCEL,
      });
    });
  }
  it('not-answered → 🟡 Not answered yet · Cancel', () => {
    expect(one(mk('a', 'Ali'), { kind: 'not-answered' })).toMatchObject({
      label: '🟡  Ali  ·  Not answered yet · Cancel', dot: '🟡', enabled: true, choices: CANCEL,
    });
  });
  it('busy → 🟡 Busy until hh:mm, knock only once allowed', () => {
    const until = new Date(2026, 10, 12, 14, 5, 0).getTime();
    expect(one(mk('a', 'Ali'), { kind: 'busy', until, canKnock: false, at: NOW })).toMatchObject({
      label: '🟡  Ali  ·  Busy until 14:05', dot: '🟡', enabled: false, choices: [],
    });
    expect(one(mk('a', 'Ali'), { kind: 'busy', until, canKnock: true, at: NOW })).toMatchObject({ enabled: true, choices: KNOCK });
  });
  it('away peer (idle) → 🔴 Away, still knockable', () => {
    expect(one(mk('a', 'Ali', { away: true }))).toMatchObject({
      label: '🔴  Ali  ·  Away', dot: '🔴', enabled: true, choices: KNOCK,
    });
  });
  it('away view (outstanding knock) → 🔴 Away · Cancel', () => {
    expect(one(mk('a', 'Ali'), { kind: 'away' })).toMatchObject({
      label: '🔴  Ali  ·  Away · Cancel', dot: '🔴', enabled: true, choices: CANCEL,
    });
  });
  it('paused peer → 🔴 Paused, disabled', () => {
    expect(one(mk('a', 'Ali', { paused: true }))).toMatchObject({
      label: '🔴  Ali  ·  Paused', dot: '🔴', enabled: false, choices: [],
    });
  });
  it('paused view → 🔴 Paused, disabled', () => {
    expect(one(mk('a', 'Ali'), { kind: 'paused' })).toMatchObject({
      label: '🔴  Ali  ·  Paused', dot: '🔴', enabled: false, choices: [],
    });
  });
  it('incompatible peer → ⚪ Needs update, disabled', () => {
    expect(one(mk('a', 'Ali', { compatible: false }))).toMatchObject({
      label: '⚪  Ali  ·  Needs update', dot: '⚪', enabled: false, choices: [],
    });
  });
  it('offline peer → ⚪ Offline, disabled (even with a stale outgoing view)', () => {
    expect(one(mk('a', 'Ali', { online: false }), { kind: 'knocking' })).toMatchObject({
      label: '⚪  Ali  ·  Offline', dot: '⚪', enabled: false, choices: [],
    });
  });
  it('knockable row has Just knock, messages, Custom', () => {
    expect(one(mk('a', 'Ali'), undefined, MSGS).choices).toEqual([
      { label: 'Just knock', kind: 'plain' },
      { label: 'Coffee? ☕', kind: 'message', enabled: true, message: MSGS[0] },
      { label: 'Need help 🙏', kind: 'message', enabled: true, message: MSGS[1] },
      { label: '✏️ Custom…', kind: 'custom' },
    ]);
  });
  it('pending row has only Cancel', () => {
    expect(one(mk('a', 'Ali'), { kind: 'knocking' }, MSGS)).toMatchObject({ enabled: true, choices: CANCEL });
  });
  it('disabled row has no choices', () => {
    expect(one(mk('a', 'Ali', { paused: true }), undefined, MSGS)).toMatchObject({ enabled: false, choices: [] });
    expect(one(mk('a', 'Ali', { online: false }), undefined, MSGS)).toMatchObject({ enabled: false, choices: [] });
  });
  it('empty message list → Just knock and Custom only', () => {
    expect(one(mk('a', 'Ali'), undefined, []).choices).toEqual(KNOCK);
  });
  it('sanitises untrusted names', () => {
    expect(one(mk('a', 'Bad\nName‮' + 'x'.repeat(100))).label).toBe('🟢  Bad Name ' + 'x'.repeat(30) + '…');
  });
  it('unnamed peer → "Unnamed"', () => {
    expect(one(mk('a', '')).label).toBe('🟢  Unnamed');
  });
});

describe('trayHeader', () => {
  it('no teammates → "TEAM" and the empty row', () => {
    expect(trayHeader([], 'me')).toBe('TEAM');
    expect(trayHeader([mk('me', 'Osman')], 'me')).toBe('TEAM');
    expect(TRAY_EMPTY_LABEL).toBe('No teammates yet');
  });
  it('counts online teammates, self excluded', () => {
    const peers = [mk('a', 'Ali'), mk('me', 'Osman'), mk('z', 'Zed', { paused: true }), mk('b', 'Bea', { online: false })];
    expect(trayHeader(peers, 'me')).toBe('TEAM · 2 online');
  });
  it('all teammates offline → "TEAM · 0 online"', () => {
    expect(trayHeader([mk('b', 'Bea', { online: false })], 'me')).toBe('TEAM · 0 online');
  });
});

describe('tray dot for my-status', () => {
  it('idle + meeting/busy → 🟡, away → 🔴', () => {
    expect(one(mk('b', 'B', { status: { kind: 'meeting' } }), { kind: 'idle', canKnock: true }).dot).toBe('🟡');
    expect(one(mk('b', 'B', { status: { kind: 'busy' } }), { kind: 'idle', canKnock: true }).dot).toBe('🟡');
    expect(one(mk('b', 'B', { status: { kind: 'away' } }), { kind: 'idle', canKnock: true }).dot).toBe('🔴');
  });
});

describe('long saved messages', () => {
  const long: KnockMessage = { text: 'a'.repeat(50), replies: ['Ok'], pose: 'idle' };
  const msgChoice = (p: PeerView) => one(p, undefined, [long]).choices.find((c) => c.kind === 'message') as Extract<TrayChoice, { kind: 'message' }>;
  it('disables a long saved message for a 0.4.x peer', () => {
    const c = msgChoice(mk('a', 'Ali', { appVersion: '0.4.1' }));
    expect(c.enabled).toBe(false);
    expect(c.label).toBe('a'.repeat(39) + '… (needs update)');
    expect(c.message).toEqual(long);
  });
  it('keeps a long saved message enabled for a 0.5.0 peer and shortens its label to 40 with …', () => {
    const c = msgChoice(mk('a', 'Ali', { appVersion: '0.5.0' }));
    expect(c.enabled).toBe(true);
    expect(c.label).toBe('a'.repeat(39) + '…');
  });
});
