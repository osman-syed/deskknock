import { describe, it, expect } from 'vitest';
import { PeerRegistry, supportsLongText } from '../../src/core/peers';
import { PROTOCOL_VERSION, decode, type Message } from '../../src/core/protocol';

const hello = (peerId: string, name: string, appVersion = '1.0.0', protocolVersion = PROTOCOL_VERSION) =>
  ({ t: 'hello' as const, peerId, name, appVersion, protocolVersion, characterId: 'c01' });

describe('supportsLongText', () => {
  it('is true only for parseable versions >= 0.5.0', () => {
    expect(supportsLongText('0.5.0')).toBe(true);
    expect(supportsLongText('1.0.0')).toBe(true);
    expect(supportsLongText('0.4.1')).toBe(false);
    expect(supportsLongText('')).toBe(false);
    expect(supportsLongText('garbage')).toBe(false);
  });
});

describe('PeerRegistry', () => {
  it('incompatible protocolVersion is marked compatible:false', () => {
    const r = new PeerRegistry();
    r.upsertFromHello(hello('a', 'A', '1.0.0', PROTOCOL_VERSION + 1));
    r.upsertFromHello(hello('b', 'B'));
    const l = r.list();
    expect(l.find((p) => p.peerId === 'a')!.compatible).toBe(false);
    expect(l.find((p) => p.peerId === 'b')!.compatible).toBe(true);
  });
  it('a 0.3.x hello (decoded leniently) shows the peer as incompatible, not dropped', () => {
    const r = new PeerRegistry();
    const raw = JSON.stringify({ t: 'hello', peerId: 'old', name: 'Old', appVersion: '0.3.0', protocolVersion: 2,
      character: { face: 'oval', skin: '#e8b58f', hair: 'short-2', hairColor: '#2b1d16', glasses: 'none', beard: 'none', shirt: '#3b6fe0' }, photoHash: null });
    const h = decode(raw);
    expect(h?.t).toBe('hello');
    r.upsertFromHello(h as Extract<Message, { t: 'hello' }>);
    const p = r.list().find((x) => x.peerId === 'old')!;
    expect(p.compatible).toBe(false);
    expect(p.characterId).toBe('');
  });
  it('peers with same name are separate', () => {
    const r = new PeerRegistry();
    r.upsertFromHello(hello('a', 'Sam'));
    r.upsertFromHello(hello('b', 'Sam'));
    expect(r.list()).toHaveLength(2);
  });
  it('newerAppVersionSeen returns highest semver above mine', () => {
    const r = new PeerRegistry();
    r.upsertFromHello(hello('a', 'A', '1.1.0'));
    r.upsertFromHello(hello('b', 'B', '1.3.0'));
    r.upsertFromHello(hello('c', 'C', '1.10.0-beta'));
    expect(r.newerAppVersionSeen('1.2.0')).toBe('1.10.0-beta');
    expect(r.newerAppVersionSeen('1.10.0')).toBeNull();
    expect(r.newerAppVersionSeen('2.0.0')).toBeNull();
  });
  it('sorts online first then name; emits changed; presence and online', () => {
    const r = new PeerRegistry();
    let n = 0;
    r.on('changed', () => n++);
    r.upsertFromHello(hello('a', 'Zed'));
    r.upsertFromHello(hello('b', 'Amy'));
    r.upsertFromHello(hello('c', 'Bob'));
    r.setOnline('a', true);
    r.setPresence('a', { paused: true, away: false });
    const l = r.list();
    expect(l.map((p) => p.name)).toEqual(['Zed', 'Amy', 'Bob']);
    expect(l[0]).toMatchObject({ online: true, paused: true, away: false });
    expect(n).toBe(5);
    r.setOnline('a', false);
    expect(r.list()[0].paused).toBe(false); // presence reset when offline
  });
  it('seeds from cached profiles as offline', () => {
    const r = new PeerRegistry([{ peerId: 'x', name: 'X', appVersion: '1.0.0', protocolVersion: 1, characterId: 'c01' }]);
    expect(r.list()[0]).toMatchObject({ peerId: 'x', online: false });
  });
  it('online state applies regardless of setOnline/hello order', () => {
    const r = new PeerRegistry();
    r.setOnline('x', true);
    r.upsertFromHello(hello('x', 'X'));
    expect(r.list()[0].online).toBe(true);
    const r2 = new PeerRegistry();
    r2.upsertFromHello(hello('y', 'Y'));
    r2.setOnline('y', true);
    expect(r2.list()[0].online).toBe(true);
  });
});

describe('PeerRegistry status', () => {
  it('setPresence status shows in list and resets when offline', () => {
    const r = new PeerRegistry();
    r.upsertFromHello(hello('a', 'A'));
    r.setOnline('a', true);
    expect(r.list()[0].status).toEqual({ kind: 'available' });
    r.setPresence('a', { paused: false, away: false, status: { kind: 'busy' } });
    expect(r.list()[0].status).toEqual({ kind: 'busy' });
    r.setOnline('a', false);
    expect(r.list()[0].status).toEqual({ kind: 'available' });
  });
  it('going offline records lastSeen and emits; already offline keeps it', () => {
    const r = new PeerRegistry();
    r.upsertFromHello(hello('a', 'A'));
    const seen: unknown[][] = [];
    r.on('lastSeen', (...a) => seen.push(a));
    expect(r.list()[0].lastSeen).toBeNull();
    r.setOnline('a', true);
    r.setOnline('a', false, 5000);
    expect(r.list()[0].lastSeen).toBe(5000);
    expect(seen).toEqual([['a', 5000]]);
    r.setOnline('a', false, 9000);
    expect(r.list()[0].lastSeen).toBe(5000);
    expect(seen).toHaveLength(1);
  });
  it('stampOnlineLastSeen records now for every online peer except self, and emits', () => {
    const r = new PeerRegistry();
    for (const id of ['a', 'b', 'me']) r.upsertFromHello(hello(id, id.toUpperCase()));
    r.setOnline('a', true);
    r.setOnline('me', true);
    const seen: unknown[][] = [];
    r.on('lastSeen', (...x) => seen.push(x));
    r.stampOnlineLastSeen(7000, 'me');
    expect(seen).toEqual([['a', 7000]]);
    expect(r.list().find((p) => p.peerId === 'a')!.lastSeen).toBe(7000);
    expect(r.list().find((p) => p.peerId === 'b')!.lastSeen).toBeNull();
    expect(r.list().find((p) => p.peerId === 'a')!.online).toBe(true);
  });
  it('cached lastSeen is loaded', () => {
    const r = new PeerRegistry([{ peerId: 'a', name: 'A', appVersion: '1.0.0', protocolVersion: PROTOCOL_VERSION, characterId: 'c01', lastSeen: 777 }]);
    expect(r.list()[0].lastSeen).toBe(777);
  });
});
