import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { createHash } from 'node:crypto';
import WebSocket from 'ws';
import { createServer, type Socket } from 'node:net';
import { RelayTransport, type RelayStatus, type RelayTransportOpts } from '../../src/main/relayTransport';
import { FakeRelay } from '../helpers/fakeRelay';
import { deriveTeamKeys, seal } from '../../src/core/teamCrypto';
import { DEFAULT_CHARACTER } from '../../src/core/character';
import { PROTOCOL_VERSION, encode, type Message } from '../../src/core/protocol';

type Hello = Extract<Message, { t: 'hello' }>;
const SECRET = '11'.repeat(32);
const OTHER = '22'.repeat(32);
const mkHello = (peerId: string, photoHash: string | null = null): Hello =>
  ({ t: 'hello', peerId, name: peerId, appVersion: '1.0.0', protocolVersion: PROTOCOL_VERSION, character: DEFAULT_CHARACTER, photoHash });

let relay: FakeRelay;
const open: RelayTransport[] = [];
const raws: WebSocket[] = [];

function mk(peerId: string, extra: Partial<RelayTransportOpts> = {}, photoHash: string | null = null): RelayTransport {
  const t = new RelayTransport({
    relayUrl: relay.url, secret: SECRET, peerId,
    hello: () => mkHello(peerId, photoHash), photo: () => null, hasPhoto: () => true,
    minBackoffMs: 20, maxBackoffMs: 80, ...extra,
  });
  open.push(t);
  return t;
}
const once = <T extends unknown[]>(t: RelayTransport, ev: string, pred: (...a: T) => boolean = () => true) =>
  new Promise<T>((res) => {
    const f = (...a: unknown[]) => { if (pred(...(a as T))) { t.off(ev, f); res(a as T); } };
    t.on(ev, f);
  });
const onlineP = (t: RelayTransport, id: string, on = true) => once<[string, boolean]>(t, 'online', (p, o) => p === id && o === on);
const waitFor = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) { if (Date.now() > end) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 5)); }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Wait until the relay has seen no new frame for `quietMs`. */
const settle = async (quietMs = 40) => {
  let n = -1;
  while (n !== relay.received.length) { n = relay.received.length; await sleep(quietMs); }
};

async function pair(extraA: Partial<RelayTransportOpts> = {}, extraB: Partial<RelayTransportOpts> = {}, hashA: string | null = null) {
  const a = mk('a', extraA, hashA), b = mk('b', extraB);
  const both = Promise.all([onlineP(a, 'b'), onlineP(b, 'a')]);
  a.start(); b.start();
  await both;
  return { a, b };
}

/** A hand-driven relay client (registers, then sends whatever the test wants). */
async function raw(peerId: string): Promise<{ ws: WebSocket; frames: Record<string, unknown>[] }> {
  const ws = new WebSocket(`${relay.url}?token=x`);
  raws.push(ws);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (d) => frames.push(JSON.parse(d.toString())));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'reg', peerId }));
  await waitFor(() => frames.some((f) => f.t === 'peers'));
  return { ws, frames };
}

let warn: ReturnType<typeof vi.spyOn>, debug: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
  relay = await FakeRelay.create();
});
afterEach(async () => {
  for (const s of raws.splice(0)) s.terminate();
  await Promise.all(open.splice(0).map((t) => t.close()));
  await relay.close();
  warn.mockRestore(); debug.mockRestore();
});

describe('team keys mirror the relay', () => {
  it('room name pinned to relay/test/room.test.ts', () => {
    const k = deriveTeamKeys('00'.repeat(32));
    expect(k.authToken).toBe('1643824389b42b38d3952ded35e6b1cfd69e21e1203edbbe771b86f03741e276');
    expect(k.roomId).toBe('e13276ae8e5d5f7bc836a6aec612625d8f2b0d3d07a6f9c8ca01e6ff19547445');
  });
});

describe('RelayTransport', () => {
  it('hello exchange → online on both', async () => {
    const a = mk('a'), b = mk('b');
    const ha = once<[string, Hello]>(a, 'hello');
    const hb = once<[string, Hello]>(b, 'hello');
    const both = Promise.all([onlineP(a, 'b'), onlineP(b, 'a')]);
    a.start(); b.start();
    await both;
    expect((await ha)[1].peerId).toBe('b');
    expect((await hb)[1].peerId).toBe('a');
    expect(a.isConnected('b') && b.isConnected('a')).toBe(true);
    expect(a.status).toBe('connected');
    expect(relay.tokens).toEqual([deriveTeamKeys(SECRET).authToken, deriveTeamKeys(SECRET).authToken]);
  });

  it('send delivers message (sealed on the wire)', async () => {
    const { a, b } = await pair();
    const got = once<[string, Message]>(b, 'message');
    expect(a.send('b', { t: 'knock', id: 'plain-text-marker' })).toBe(true);
    expect(await got).toEqual(['a', { t: 'knock', id: 'plain-text-marker' }]);
    const sent = relay.framesFrom('a').filter((f) => f.t === 'send' && f.to === 'b');
    expect(sent.length).toBeGreaterThan(0);
    for (const f of sent) expect(String(f.data)).not.toContain('plain-text-marker'); // '-' is not base64
    expect(a.send('nobody', { t: 'knock', id: 'k2' })).toBe(false);
  });

  it('broadcast reaches every peer in one frame', async () => {
    const a = mk('a'), b = mk('b'), c = mk('c');
    const ready = Promise.all([onlineP(a, 'b'), onlineP(a, 'c'), onlineP(b, 'a'), onlineP(c, 'a')]);
    a.start(); b.start(); c.start();
    await ready;
    await settle();
    const before = relay.framesFrom('a').length;
    const gb = once<[string, Message]>(b, 'message'), gc = once<[string, Message]>(c, 'message');
    a.broadcast({ t: 'presence', paused: true, away: false });
    expect((await gb)[1]).toEqual({ t: 'presence', paused: true, away: false });
    expect((await gc)[1]).toEqual({ t: 'presence', paused: true, away: false });
    const after = relay.framesFrom('a').slice(before);
    expect(after).toHaveLength(1);
    expect(after[0].to).toBeNull();
  });

  it('photo fetched once and hash-verified', async () => {
    const png = Buffer.from('fake-png-bytes');
    const hash = createHash('sha256').update(png).digest('hex');
    let served = 0;
    const cache = new Set<string>();
    const a = mk('a', { photo: () => { served++; return { png, hash }; } }, hash);
    const b = mk('b', { hasPhoto: (h) => cache.has(h) });
    const photos: [string, string, Buffer][] = [];
    b.on('photo', (id: string, h: string, buf: Buffer) => { photos.push([id, h, buf]); });
    a.start(); b.start();
    await waitFor(() => photos.length === 1);
    expect(photos[0][0]).toBe('a');
    expect(photos[0][1]).toBe(hash);
    expect(photos[0][2].equals(png)).toBe(true);
    // a second hello with the same (still uncached) hash must not refetch
    const again = once<[string, Hello]>(b, 'hello');
    relay.inject('b', { t: 'msg', from: 'a', data: seal(deriveTeamKeys(SECRET).payloadKey, encode(mkHello('a', hash))) });
    await again;
    await sleep(30);
    expect(served).toBe(1);
    expect(photos).toHaveLength(1);
  });

  it('photo with mismatched hash is dropped', async () => {
    const keys = deriveTeamKeys(SECRET);
    const b = mk('b', { hasPhoto: () => false });
    const onPhoto = vi.fn();
    b.on('photo', onPhoto);
    b.start();
    await waitFor(() => b.status === 'connected');
    const m = await raw('m');
    const claimed = createHash('sha256').update('real').digest('hex');
    const on = onlineP(b, 'm');
    m.ws.send(JSON.stringify({ t: 'send', to: 'b', data: seal(keys.payloadKey, encode(mkHello('m', claimed))) }));
    await on;
    // b asks m for the photo
    await waitFor(() => relay.framesFrom('b').some((f) => f.t === 'send' && f.to === 'm'));
    m.ws.send(JSON.stringify({ t: 'send', to: 'b', data: seal(keys.payloadKey, encode({ t: 'photo', hash: claimed, pngBase64: Buffer.from('fake').toString('base64') })) }));
    // a correctly-hashed photo for a hash m never announced is dropped too
    const other = Buffer.from('other');
    const otherHash = createHash('sha256').update(other).digest('hex');
    m.ws.send(JSON.stringify({ t: 'send', to: 'b', data: seal(keys.payloadKey, encode({ t: 'photo', hash: otherHash, pngBase64: other.toString('base64') })) }));
    const got = once<[string, Message]>(b, 'message');
    m.ws.send(JSON.stringify({ t: 'send', to: 'b', data: seal(keys.payloadKey, encode({ t: 'knock', id: 'sync' })) }));
    await got;
    expect(onPhoto).not.toHaveBeenCalled();
  });

  it('hello mismatching the relay-stamped sender is dropped', async () => {
    const keys = deriveTeamKeys(SECRET);
    const b = mk('b');
    const onOnline = vi.fn();
    b.on('online', onOnline);
    b.start();
    await waitFor(() => b.status === 'connected');
    const m = await raw('m');
    m.ws.send(JSON.stringify({ t: 'send', to: 'b', data: seal(keys.payloadKey, encode(mkHello('spoof'))) }));
    const on = onlineP(b, 'm');
    m.ws.send(JSON.stringify({ t: 'send', to: 'b', data: seal(keys.payloadKey, encode(mkHello('m'))) }));
    await on;
    expect(onOnline).toHaveBeenCalledTimes(1);
    expect(b.isConnected('spoof')).toBe(false);
  });

  it('wrong secret peer never comes online', async () => {
    const a = mk('a'), x = mk('x', { secret: OTHER });
    const onA = vi.fn(), onX = vi.fn();
    a.on('online', onA); x.on('online', onX);
    a.start(); x.start();
    await waitFor(() => a.status === 'connected' && x.status === 'connected');
    await waitFor(() => relay.framesFrom('a').length > 0 && relay.framesFrom('x').length > 0);
    await sleep(50);
    expect(onA).not.toHaveBeenCalled();
    expect(onX).not.toHaveBeenCalled();
    expect(a.isConnected('x')).toBe(false);
  });

  it('garbage envelope is ignored', async () => {
    const { a, b } = await pair();
    await settle(); // let handshake answers land first
    const ev = vi.fn();
    for (const e of ['hello', 'online', 'message', 'photo']) a.on(e, ev);
    relay.inject('a', { t: 'msg', from: 'x', data: 'junk' });
    relay.inject('a', { t: 'msg', from: 'b', data: seal(deriveTeamKeys(SECRET).payloadKey, '{"t":"nope"}') });
    relay.inject('a', { t: 'msg', from: 'b', data: 42 });
    relay.inject('a', 'not-an-object');
    relay.inject('a', { t: 'whatever' });
    const got = once<[string, Message]>(a, 'message');
    b.send('a', { t: 'knock', id: 'after' });
    expect((await got)[1]).toEqual({ t: 'knock', id: 'after' });
    expect(ev).toHaveBeenCalledTimes(1); // only the real knock
    expect(a.status).toBe('connected');
  });

  it('leave → online false', async () => {
    const { a, b } = await pair();
    const off = onlineP(a, 'b', false);
    await b.close();
    await off;
    expect(a.isConnected('b')).toBe(false);
    expect(a.send('b', { t: 'knock', id: 'k' })).toBe(false);
  });

  it('relay down at start then up → connects', async () => {
    await relay.stop();
    const a = mk('a');
    const statuses: RelayStatus[] = [];
    a.on('status', (s: RelayStatus) => statuses.push(s));
    a.start();
    await waitFor(() => relay.attempts.length >= 2);
    expect(a.status).toBe('unreachable');
    await relay.start();
    await waitFor(() => a.status === 'connected');
    expect(statuses[statuses.length - 1]).toBe('connected');
    expect(statuses).toContain('unreachable');
  });

  it('relay drop → reconnect: peers offline then online again', async () => {
    const { a, b } = await pair();
    const offA = onlineP(a, 'b', false), offB = onlineP(b, 'a', false);
    await relay.stop();
    await Promise.all([offA, offB]);
    expect(a.status).toBe('unreachable');
    expect(a.isConnected('b')).toBe(false);
    await sleep(60);
    const back = Promise.all([onlineP(a, 'b'), onlineP(b, 'a')]);
    await relay.start();
    await back;
    expect(a.status).toBe('connected');
  });

  it('backoff doubles from min, caps at max, resets after a successful connect', async () => {
    await relay.stop();
    const a = mk('a', { minBackoffMs: 20, maxBackoffMs: 300 });
    a.start();
    await waitFor(() => relay.attempts.length >= 6);
    const gaps = relay.attempts.slice(1, 6).map((t, i) => t - relay.attempts[i]);
    // expected 20, 40, 80, 160, 300 (timers may fire late, never meaningfully early)
    [20, 40, 80, 160, 300].forEach((g, i) => expect(gaps[i]).toBeGreaterThanOrEqual(g - 3));
    expect(gaps[4]).toBeLessThan(300 * 2);
    // the backoff is now at the 300 ms cap; a successful connect must reset it to 20 ms
    await relay.start();
    await waitFor(() => a.status === 'connected');
    const n = relay.attempts.length;
    const dropped = Date.now();
    await relay.stop();
    await waitFor(() => relay.attempts.length > n);
    expect(relay.attempts[n] - dropped).toBeLessThan(150); // ~20 ms; unreset would be >= 300
  });

  it('heartbeat: unanswered ping drops a half-open socket, then reconnects', async () => {
    const { a, b } = await pair({ pingMs: 40 }, { pingMs: 40 });
    const offA = onlineP(a, 'b', false), offB = onlineP(b, 'a', false);
    const down = once<[RelayStatus]>(a, 'status', (s) => s === 'unreachable');
    relay.freeze();
    await Promise.all([down, offA, offB]);
    // the fresh sockets replace the frozen ones (no join/leave): the hello answer still pairs them up
    await Promise.all([onlineP(a, 'b'), onlineP(b, 'a')]);
    expect(a.status).toBe('connected');
    expect(b.status).toBe('connected');
  });

  it('heartbeat keeps a healthy socket open', async () => {
    const { a } = await pair({ pingMs: 20 }, { pingMs: 20 });
    const statuses: RelayStatus[] = [];
    a.on('status', (s: RelayStatus) => statuses.push(s));
    await sleep(150);
    expect(statuses).toEqual([]);
    expect(a.isConnected('b')).toBe(true);
  });

  it('a broadcast hello gets at most one answer per peer, then silence', async () => {
    const a = mk('a'), b = mk('b'), c = mk('c');
    const ready = Promise.all([onlineP(a, 'b'), onlineP(a, 'c'), onlineP(b, 'a'), onlineP(c, 'a'), onlineP(b, 'c')]);
    a.start(); b.start(); c.start();
    await ready;
    await settle();
    const n = { a: relay.framesFrom('a').length, b: relay.framesFrom('b').length, c: relay.framesFrom('c').length };
    a.broadcast(mkHello('a'));
    await settle(60);
    expect(relay.framesFrom('a').length - n.a).toBe(1);
    expect(relay.framesFrom('b').length - n.b).toBeLessThanOrEqual(1);
    expect(relay.framesFrom('c').length - n.c).toBeLessThanOrEqual(1);
  });

  it('malformed relayUrl → unreachable, no throw, no retry', async () => {
    const a = mk('a', { relayUrl: 'not a url' });
    expect(() => a.start()).not.toThrow();
    expect(a.status).toBe('unreachable');
    await sleep(60);
    expect(a.status).toBe('unreachable');
    expect(relay.attempts).toEqual([]);
    const logged = warn.mock.calls.flat().map(String).join('\n');
    expect(logged).not.toContain(deriveTeamKeys(SECRET).authToken);
  });

  it('replaced (close 4000) → no immediate reconnect', async () => {
    const { a } = await pair();
    const gone = once<[RelayStatus]>(a, 'status', (s) => s === 'unreachable');
    const a2 = mk('a');
    a2.start();
    await gone;
    await waitFor(() => a2.status === 'connected');
    const n = relay.attempts.length;
    await sleep(200); // > 2 backoff cycles
    expect(relay.attempts.length).toBe(n);
    expect(relay.registered.filter((id) => id === 'a')).toHaveLength(1);
    expect(a.status).toBe('unreachable');
    expect(relay.kicked).toContainEqual({ peerId: 'a', code: 4000 });
  });

  it('replaced → one retry after replacedRetryMs; replaced again → stops for good', async () => {
    const { a } = await pair({ replacedRetryMs: 30 });
    const statusesA: RelayStatus[] = [];
    a.on('status', (s: RelayStatus) => statusesA.push(s));
    const a2 = mk('a', { replacedRetryMs: 30 });
    a2.start();
    // a is replaced, retries once (replacing a2), a2 retries once (replacing a again) → a stops
    await waitFor(() => statusesA.filter((s) => s === 'connected').length === 1 && a.status === 'unreachable' && a2.status === 'connected');
    const n = relay.attempts.length;
    await sleep(200);
    expect(relay.attempts.length).toBe(n);
    expect(a.status).toBe('unreachable');
    expect(a2.status).toBe('connected');
    expect(relay.registered.filter((id) => id === 'a')).toHaveLength(1);
  });

  it('keepalive: sends {"t":"ping"} text frames, ignores pongs', async () => {
    const { a } = await pair({ keepAliveMs: 15 });
    const statuses: RelayStatus[] = [];
    a.on('status', (s: RelayStatus) => statuses.push(s));
    debug.mockClear();
    await waitFor(() => relay.pings.filter((p) => p === 'a').length >= 3);
    expect(statuses).toEqual([]);
    expect(a.isConnected('b')).toBe(true);
    // pongs are neither unknown nor malformed frames
    expect(debug.mock.calls.flat().map(String).join('\n')).not.toMatch(/dropping/);
    // pings are not relayed traffic
    expect(relay.framesFrom('a').some((f) => f.t === 'ping')).toBe(false);
  });

  it('keepalive pings bypass the paced send queue', async () => {
    const { a, b } = await pair({ keepAliveMs: 10 });
    const got: string[] = [];
    b.on('message', (_id, m: Message) => { if (m.t === 'knock') got.push(m.id); });
    for (let i = 0; i < 45; i++) a.send('b', { t: 'knock', id: String(i) }); // ~3 pacing windows of backlog
    const before = relay.pings.length;
    await waitFor(() => relay.pings.length >= before + 3);
    expect(got.length).toBeLessThan(45); // pings went out while knocks were still queued
    await waitFor(() => got.length === 45, 8000);
    expect(relay.kicked).toEqual([]);
  }, 10000);

  it('keepalive defaults to 20 s', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const { a } = await pair();
      expect(relay.pings).toEqual([]);
      vi.advanceTimersByTime(19_999);
      await sleep(30);
      expect(relay.pings).toEqual([]);
      vi.advanceTimersByTime(1);
      await waitFor(() => relay.pings.length === 2); // a and b
      expect(a.status).toBe('connected');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a relay that accepts TCP but never answers the upgrade times out and is retried', async () => {
    const conns: Socket[] = [];
    const srv = createServer((sock) => { conns.push(sock); }); // swallow: no HTTP response, ever
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (srv.address() as { port: number }).port;
      const a = mk('a', { relayUrl: `ws://127.0.0.1:${port}/ws`, handshakeTimeoutMs: 50 });
      a.start();
      await waitFor(() => conns.length >= 2, 2000);
      expect(a.status).not.toBe('connected');
    } finally {
      for (const c of conns) c.destroy();
      await new Promise<void>((r) => srv.close(() => r()));
    }
  });

  it('replacement instance gets hellos from existing peers', async () => {
    const { b } = await pair();
    const a2 = mk('a');
    const on = onlineP(a2, 'b');
    a2.start();
    await on;
    expect(b.isConnected('a')).toBe(true);
  });

  it('duplicate join is idempotent', async () => {
    const { a } = await pair();
    const onlineEv = vi.fn();
    a.on('online', onlineEv);
    await settle();
    const before = relay.framesFrom('a').length;
    relay.inject('a', { t: 'join', id: 'b' });
    relay.inject('a', { t: 'join', id: 'b' });
    await sleep(50);
    expect(onlineEv).not.toHaveBeenCalled();
    expect(relay.framesFrom('a').length - before).toBeLessThanOrEqual(1);
    expect(a.isConnected('b')).toBe(true);
  });

  it('stays under the relay frame-rate limit', async () => {
    const { a, b } = await pair();
    const got: string[] = [];
    b.on('message', (_id, m: Message) => { if (m.t === 'knock') got.push(m.id); });
    for (let i = 0; i < 22; i++) expect(a.send('b', { t: 'knock', id: String(i) })).toBe(true);
    await waitFor(() => got.length === 22, 5000);
    expect(relay.kicked).toEqual([]);
    expect(a.status).toBe('connected');
  }, 10000);

  it('never logs the token or payloads', async () => {
    const { a, b } = await pair();
    const got = once<[string, Message]>(b, 'message');
    a.send('b', { t: 'knock', id: 'secret-knock' });
    await got;
    await relay.stop();
    await waitFor(() => a.status === 'unreachable');
    const token = deriveTeamKeys(SECRET).authToken;
    const logged = [...warn.mock.calls, ...debug.mock.calls].flat().map(String).join('\n');
    expect(logged).not.toContain(token);
    expect(logged).not.toContain('secret-knock');
  });
});

