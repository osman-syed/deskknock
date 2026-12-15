import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../src/core/store';
import { STARTER_MESSAGES } from '../../src/core/messages';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'dk-store-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('Store', () => {
  it('first run creates peerId and port 47321', () => {
    const s = new Store(dir).loadSettings();
    expect(s.peerId).toMatch(/^[0-9a-f-]{36}$/);
    expect(s.port).toBe(47321);
    expect(s.manualPeers).toEqual([]);
  });
  it('freshInstall is true only when no settings.json with a peerId existed when the Store was created', () => {
    const st = new Store(dir);
    expect(st.freshInstall).toBe(true);
    st.loadSettings();
    expect(st.freshInstall).toBe(true);
    expect(new Store(dir).freshInstall).toBe(false);
  });
  it('an upgrade from 0.3.x (settings with a peerId, no characterId) is not a fresh install', () => {
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ peerId: 'p', name: 'Ann' }));
    expect(new Store(dir).freshInstall).toBe(false);
  });
  it('peerId stable across loads', () => {
    expect(new Store(dir).loadSettings().peerId).toBe(new Store(dir).loadSettings().peerId);
  });
  it('settings without characterId load an empty characterId', () => {
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ peerId: 'p', name: 'Ann' }));
    expect(new Store(dir).loadSettings().characterId).toBe('');
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ peerId: 'p', characterId: 42 }));
    expect(new Store(dir).loadSettings().characterId).toBe('');
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ peerId: 'p', characterId: 'c03' }));
    expect(new Store(dir).loadSettings().characterId).toBe('c03');
  });
  it('a peer cached by 0.3.x loads with an empty characterId', () => {
    const old = {
      peerId: 'p1', name: 'Bob', appVersion: '0.3.0', protocolVersion: 2, photoHash: null,
      character: { face: 'oval', skin: '#e8b58f', hair: 'short-2', hairColor: '#2b1d16', glasses: 'none', beard: 'none', shirt: '#3b6fe0' },
    };
    writeFileSync(join(dir, 'peers.json'), JSON.stringify([old, { peerId: 7 }]));
    expect(new Store(dir).loadCachedPeers()).toEqual([
      { peerId: 'p1', name: 'Bob', appVersion: '0.3.0', protocolVersion: 2, characterId: '', lastSeen: null },
    ]);
  });
  it('round-trips settings and peers', () => {
    const st = new Store(dir);
    const s = { ...st.loadSettings(), name: 'Ann', muted: true };
    st.saveSettings(s);
    expect(new Store(dir).loadSettings()).toEqual(s);
    const peer = { peerId: 'p1', name: 'Bob', appVersion: '1.0.0', protocolVersion: 3, characterId: 'c02' };
    st.cachePeer(peer);
    expect(st.loadCachedPeers()).toEqual([{ ...peer, lastSeen: null }]);
  });
  it('leaves old character.json, photo.png and peer-photos/ alone', () => {
    writeFileSync(join(dir, 'character.json'), '{}');
    writeFileSync(join(dir, 'photo.png'), 'x');
    const st = new Store(dir);
    st.saveSettings(st.loadSettings());
    expect(existsSync(join(dir, 'character.json'))).toBe(true);
    expect(existsSync(join(dir, 'photo.png'))).toBe(true);
    expect(existsSync(join(dir, 'peer-photos'))).toBe(false);
  });
});

describe('Store settings', () => {
  describe('messages', () => {
    it('seeds starter list when absent', () => {
      expect(new Store(dir).loadSettings().messages).toEqual(STARTER_MESSAGES);
    });
    it('keeps empty list', () => {
      writeFileSync(join(dir, 'settings.json'), JSON.stringify({ peerId: 'p', messages: [] }));
      expect(new Store(dir).loadSettings().messages).toEqual([]);
    });
    it('rejects over-limit messages on load', () => {
      const msgs = Array.from({ length: 12 }, (_, i) => ({ text: `m${i}`, replies: ['ok'] }));
      msgs[2] = { text: 'x'.repeat(150), replies: ['ok'] };
      writeFileSync(join(dir, 'settings.json'), JSON.stringify({ peerId: 'p', messages: msgs }));
      const got = new Store(dir).loadSettings().messages;
      expect(got).toHaveLength(10);
      expect(got.some((m) => m.text.length > 100)).toBe(false);
    });
  });
});

describe('Store myStatus', () => {
  it('defaults to available and round-trips', () => {
    const st = new Store(dir);
    const s = st.loadSettings();
    expect(s.myStatus).toEqual({ kind: 'available' });
    st.saveSettings({ ...s, myStatus: { kind: 'busy', until: 1_700_000_000_000 } });
    expect(new Store(dir).loadSettings().myStatus).toEqual({ kind: 'busy', until: 1_700_000_000_000 });
  });
  it('lastSeen survives cachePeer; corrupt lastSeen loads as null', () => {
    const st = new Store(dir);
    const p = { peerId: 'a', name: 'A', appVersion: '1.0.0', protocolVersion: 3, characterId: 'c01' };
    st.cachePeer(p);
    expect(st.loadCachedPeers()[0].lastSeen).toBeNull();
    st.setLastSeen('a', 4242);
    st.cachePeer({ ...p, name: 'A2' });
    expect(st.loadCachedPeers()[0]).toMatchObject({ name: 'A2', lastSeen: 4242 });
    writeFileSync(join(dir, 'peers.json'), JSON.stringify([{ ...p, lastSeen: 'x' }, { ...p, peerId: 'b', lastSeen: -5 }]));
    expect(st.loadCachedPeers().map((x) => x.lastSeen)).toEqual([null, null]);
  });
});
