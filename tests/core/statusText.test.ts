import { describe, it, expect } from 'vitest';
import { statusText } from '../../src/core/statusText';
import type { PeerView } from '../../src/core/peers';

const peer: PeerView = {
  peerId: 'b', name: 'Sara', appVersion: '0.1.0', protocolVersion: 1, characterId: 'c01', online: true, compatible: true, paused: false, away: false, status: { kind: 'available' }, lastSeen: null,
};
const NOW = new Date(2026, 10, 12, 14, 0, 0).getTime();

describe('statusText', () => {
  it('offline → disabled', () => {
    expect(statusText({ kind: 'idle', canKnock: true }, { ...peer, online: false }, NOW).knockEnabled).toBe(false);
  });
  it('incompatible → Needs update, disabled', () => {
    expect(statusText({ kind: 'idle', canKnock: true }, { ...peer, compatible: false }, NOW))
      .toEqual({ label: 'Needs update', knockEnabled: false });
  });
  it('paused peer → Paused, disabled', () => {
    expect(statusText({ kind: 'idle', canKnock: true }, { ...peer, paused: true }, NOW))
      .toEqual({ label: 'Paused', knockEnabled: false });
  });
  it('paused view → Paused, disabled', () => {
    expect(statusText({ kind: 'paused' }, peer, NOW)).toEqual({ label: 'Paused', knockEnabled: false });
  });
  it('knocking → Knocking…', () => {
    expect(statusText({ kind: 'knocking' }, peer, NOW)).toEqual({ label: 'Knocking…', knockEnabled: false });
    expect(statusText({ kind: 'shown' }, peer, NOW).label).toBe('Knocking…');
    expect(statusText({ kind: 'queued' }, peer, NOW).label).toBe('Knocking…');
  });
  it('not-answered → Not answered yet', () => {
    expect(statusText({ kind: 'not-answered' }, peer, NOW)).toEqual({ label: 'Not answered yet', knockEnabled: false });
  });
  it('busy until 14:05 local → Busy until 14:05', () => {
    const until = new Date(2026, 10, 12, 14, 5, 0).getTime();
    expect(statusText({ kind: 'busy', until, canKnock: false, at: NOW }, peer, NOW))
      .toEqual({ label: 'Busy until 14:05', knockEnabled: false });
  });
  it('busy zero-pads hours', () => {
    const until = new Date(2026, 10, 12, 9, 7, 0).getTime();
    expect(statusText({ kind: 'busy', until, canKnock: true, at: NOW }, peer, NOW))
      .toEqual({ label: 'Busy until 09:07', knockEnabled: true });
  });
  it('away → Away', () => {
    expect(statusText({ kind: 'away' }, peer, NOW)).toEqual({ label: 'Away', knockEnabled: false });
  });
  it('coming → Coming, follows canKnock', () => {
    expect(statusText({ kind: 'coming', canKnock: false, at: NOW }, peer, NOW)).toEqual({ label: 'Coming', knockEnabled: false });
    expect(statusText({ kind: 'coming', canKnock: true, at: NOW }, peer, NOW)).toEqual({ label: 'Coming', knockEnabled: true });
  });
  it('text view → "after standup" quoted', () => {
    expect(statusText({ kind: 'text', text: 'after standup', canKnock: false, at: NOW }, peer, NOW)).toEqual({ label: '"after standup"', knockEnabled: false });
    expect(statusText({ kind: 'text', text: 'after standup', canKnock: true, at: NOW }, peer, NOW).knockEnabled).toBe(true);
  });
  it('dismissed → falls through to the idle status at any age', () => {
    expect(statusText({ kind: 'dismissed', canKnock: true, at: NOW }, peer, NOW)).toEqual({ label: '', knockEnabled: true });
    expect(statusText({ kind: 'dismissed', canKnock: false, at: NOW }, { ...peer, status: { kind: 'meeting' } }, NOW))
      .toEqual({ label: 'In a meeting', knockEnabled: false });
  });
  it('answered views show the reply for 60 s, then the idle status', () => {
    const meeting = { ...peer, status: { kind: 'meeting' as const } };
    expect(statusText({ kind: 'text', text: 'ok', canKnock: true, at: NOW - 30_000 }, meeting, NOW).label).toBe('"ok"');
    expect(statusText({ kind: 'text', text: 'ok', canKnock: true, at: NOW - 61_000 }, meeting, NOW))
      .toEqual({ label: 'In a meeting', knockEnabled: true });
    expect(statusText({ kind: 'coming', canKnock: true, at: NOW - 61_000 }, peer, NOW).label).toBe('');
    expect(statusText({ kind: 'busy', until: NOW + 300_000, canKnock: false, at: NOW - 61_000 }, { ...peer, away: true }, NOW))
      .toEqual({ label: 'Away', knockEnabled: false });
  });
  it('idle during cooldown → disabled', () => {
    expect(statusText({ kind: 'idle', canKnock: false }, peer, NOW).knockEnabled).toBe(false);
  });
  it('idle and online → enabled', () => {
    expect(statusText({ kind: 'idle', canKnock: true }, peer, NOW).knockEnabled).toBe(true);
  });
  it('peer state wins over the view', () => {
    expect(statusText({ kind: 'coming', canKnock: true, at: NOW }, { ...peer, compatible: false }, NOW).label).toBe('Needs update');
    expect(statusText({ kind: 'knocking' }, { ...peer, online: false }, NOW).knockEnabled).toBe(false);
  });
});

describe('statusText my-status', () => {
  const idle = { kind: 'idle' as const, canKnock: true };
  it('idle + meeting until 15:00', () => {
    const until = new Date(2026, 10, 12, 15, 0, 0).getTime();
    expect(statusText(idle, { ...peer, status: { kind: 'meeting', until } }, NOW))
      .toEqual({ label: 'In a meeting · till 15:00', knockEnabled: true });
  });
  it('expired status shows nothing', () => {
    expect(statusText(idle, { ...peer, status: { kind: 'busy', until: NOW - 1 } }, NOW).label).toBe('');
  });
  it('paused wins over status', () => {
    expect(statusText(idle, { ...peer, paused: true, status: { kind: 'busy' } }, NOW).label).toBe('Paused');
  });
  it('locked away wins over status', () => {
    expect(statusText(idle, { ...peer, away: true, status: { kind: 'busy' } }, NOW).label).toBe('Away');
  });
  it('knocking view wins over status', () => {
    expect(statusText({ kind: 'knocking' }, { ...peer, status: { kind: 'busy' } }, NOW).label).toBe('Knocking…');
  });
});
