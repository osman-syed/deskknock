import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';
import { Router, type PeerLink } from '../../src/main/router';
import type { Message } from '../../src/core/protocol';

class Fake extends EventEmitter implements PeerLink {
  up = new Set<string>();
  sendOk = true;
  sent: Array<[string, Message]> = [];
  broadcasts: Message[] = [];
  isConnected(id: string) { return this.up.has(id); }
  peers() { return [...this.up]; }
  send(id: string, m: Message) { this.sent.push([id, m]); return this.up.has(id) && this.sendOk; }
  broadcast(m: Message) { this.broadcasts.push(m); }
  come(id: string) { this.up.add(id); this.emit('online', id, true); }
  go(id: string) { this.up.delete(id); this.emit('online', id, false); }
}
const msg = { t: 'knock' } as unknown as Message;
function setup(withRelay = true) {
  const lan = new Fake(), relay = new Fake();
  const r = new Router(lan, withRelay ? relay : null);
  const ev: Array<[string, boolean]> = [];
  r.on('online', (id, on) => ev.push([id, on]));
  return { lan, relay, r, ev };
}

describe('Router', () => {
  it('online once when both paths come up', () => {
    const { lan, relay, ev } = setup();
    lan.come('a'); relay.come('a');
    expect(ev).toEqual([['a', true]]);
  });
  it('lan drop while relay up keeps peer online without offline event', () => {
    const { lan, relay, r, ev } = setup();
    lan.come('a'); relay.come('a'); lan.go('a');
    expect(ev).toEqual([['a', true]]);
    expect(r.isConnected('a')).toBe(true);
  });
  it('offline only when both down', () => {
    const { lan, relay, r, ev } = setup();
    lan.come('a'); relay.come('a'); lan.go('a'); relay.go('a');
    expect(ev).toEqual([['a', true], ['a', false]]);
    expect(r.isConnected('a')).toBe(false);
  });
  it('send prefers lan', () => {
    const { lan, relay, r } = setup();
    lan.come('a'); relay.come('a');
    expect(r.send('a', msg)).toBe(true);
    expect(lan.sent).toHaveLength(1);
    expect(relay.sent).toHaveLength(0);
  });
  it('send falls back to relay when lan.send returns false', () => {
    const { lan, relay, r } = setup();
    lan.come('a'); relay.come('a'); lan.sendOk = false;
    expect(r.send('a', msg)).toBe(true);
    expect(relay.sent).toHaveLength(1);
  });
  it('send returns false when no path', () => {
    const { r } = setup();
    expect(r.send('zz', msg)).toBe(false);
  });
  it('broadcast uses one path per peer', () => {
    const { lan, relay, r } = setup();
    lan.come('a'); relay.come('a'); relay.come('b'); relay.come('c');
    r.broadcast(msg);
    expect(lan.sent.map(([id]) => id)).toEqual(['a']);
    // b and c need the relay but a is relay-connected too -> per-peer sends, no relay broadcast
    expect(relay.sent.map(([id]) => id)).toEqual(['b', 'c']);
    expect(relay.broadcasts).toHaveLength(0);
  });
  it('broadcast uses a single relay frame when every relay peer needs the relay', () => {
    const { lan, relay, r } = setup();
    lan.come('a'); relay.come('b'); relay.come('c');
    r.broadcast(msg);
    expect(relay.broadcasts).toHaveLength(1);
    expect(relay.sent).toHaveLength(0);
    expect(lan.sent.map(([id]) => id)).toEqual(['a']);
  });
  it('lan-only peer works with relay disabled and enabled', () => {
    const { lan, r, ev } = setup(false);
    lan.come('a');
    expect(r.send('a', msg)).toBe(true);
    r.broadcast(msg);
    expect(lan.sent).toHaveLength(2);
    const relay = new Fake();
    r.setRelay(relay);
    expect(r.send('a', msg)).toBe(true);
    expect(relay.sent).toHaveLength(0);
    relay.come('a');
    expect(ev).toEqual([['a', true]]);
  });
  it('messages and hello from either path are forwarded; photo is not', () => {
    const { lan, relay, r } = setup();
    const got: unknown[][] = [];
    r.on('message', (...a) => got.push(['m', ...a]));
    r.on('hello', (...a) => got.push(['h', ...a]));
    r.on('photo', (...a) => got.push(['p', ...a]));
    lan.emit('message', 'a', msg);
    relay.emit('message', 'b', msg);
    relay.emit('hello', 'b', { x: 1 });
    lan.emit('photo', 'a', 'hash', Buffer.from('x'));
    expect(got.map((g) => g[0])).toEqual(['m', 'm', 'h']);
  });
  it('setRelay(null) takes a relay-only peer offline once; lan peer stays', () => {
    const { lan, relay, r, ev } = setup();
    relay.come('a'); lan.come('b'); relay.come('b');
    ev.length = 0;
    r.setRelay(null);
    expect(ev).toEqual([['a', false]]);
    relay.emit('message', 'a', msg);
    relay.come('a');
    expect(ev).toEqual([['a', false]]);
    expect(r.isConnected('b')).toBe(true);
  });
  it('seeds from an already-connected relay (constructor and setRelay)', () => {
    const lan = new Fake(), relay = new Fake();
    relay.up.add('x');
    const r = new Router(lan, relay);
    expect(r.isConnected('x')).toBe(true);
    r.broadcast(msg);
    expect(relay.broadcasts).toHaveLength(1);

    const lan2 = new Fake(), relay2 = new Fake();
    const r2 = new Router(lan2, null);
    const ev: Array<[string, boolean]> = [];
    r2.on('online', (id, on) => ev.push([id, on]));
    relay2.up.add('x');
    r2.setRelay(relay2);
    expect(ev).toEqual([['x', true]]);
    r2.broadcast(msg);
    expect(relay2.broadcasts).toHaveLength(1);
  });
  it('seeds from an already-connected lan link', () => {
    const lan = new Fake();
    lan.up.add('a');
    const r = new Router(lan, null);
    r.broadcast(msg);
    expect(lan.sent.map(([id]) => id)).toEqual(['a']);
  });
  it('broadcast falls back to relay for a peer whose lan.send fails', () => {
    const { lan, relay, r } = setup();
    lan.come('a'); relay.come('a'); lan.sendOk = false;
    r.broadcast(msg);
    expect(relay.broadcasts).toHaveLength(1);
    expect(relay.sent).toHaveLength(0);
  });
});
