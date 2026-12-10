import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import WebSocket from 'ws';
import { decode, encode, type Message } from '../core/protocol';
import { deriveTeamKeys, open, seal, type TeamKeys } from '../core/teamCrypto';
import type { TransportOpts } from './transport';

type Hello = Extract<Message, { t: 'hello' }>;

import type { RelayStatus } from '../core/appState';
export type { RelayStatus };

export interface RelayTransportOpts {
  relayUrl: string; // ends in /ws
  secret: string; // team secret, 64 hex chars
  peerId: string;
  hello: TransportOpts['hello'];
  photo: TransportOpts['photo'];
  hasPhoto: TransportOpts['hasPhoto'];
  minBackoffMs?: number; // 2000
  maxBackoffMs?: number; // 60000
  /** Ping interval; the socket is dropped if no pong arrives before the next ping. */
  pingMs?: number; // 25000
  /**
   * Interval of the `{"t":"ping"}` text frame the relay answers itself; it is what keeps us
   * alive in the relay's idle sweep (60 s), which ws-level pings don't reach.
   */
  keepAliveMs?: number; // 20000
  /** After another instance with our peerId takes over (close 4000): one retry after this; a second takeover stops us. */
  replacedRetryMs?: number; // 300000
  /** Opening handshake timeout. */
  handshakeTimeoutMs?: number; // 10000
}

/** Relay limits (relay/src/room.ts). */
const MAX_FRAME_BYTES = 256 * 1024;
/** Close code the relay uses for a socket whose peerId another connection took over. */
const CLOSE_REPLACED = 4000;
/** Exact text the relay auto-answers with PONG (relay/src/room.ts). */
const PING = '{"t":"ping"}';
/** Outgoing pacing: at most this many frames in any FRAME_WINDOW_MS (relay allows 20/s). */
const FRAME_LIMIT = 15;
const FRAME_WINDOW_MS = 1100;
const MAX_QUEUE = 200;

interface Peer {
  online: boolean;
  photoHash: string | null;
  requested: Set<string>;
}

/**
 * Talks to teammates through the internet relay. Every payload is sealed with the team
 * payload key, so the relay only sees opaque envelopes.
 * Events: 'hello'(peerId, Hello), 'online'(peerId, boolean), 'message'(peerId, Message),
 * 'photo'(peerId, hash, png), 'status'(RelayStatus).
 */
export class RelayTransport extends EventEmitter {
  private readonly keys: TeamKeys;
  private readonly minBackoff: number;
  private readonly maxBackoff: number;
  private backoff: number;
  private ws: WebSocket | null = null;
  private registered = false;
  private readonly peerMap = new Map<string, Peer>();
  private _status: RelayStatus = 'unreachable';
  private started = false;
  private closed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private readonly queue: string[] = [];
  private sentAt: number[] = [];
  private drainTimer: NodeJS.Timeout | null = null;
  private errorLogged = false;
  private readonly pingMs: number;
  private pingTimer: NodeJS.Timeout | null = null;
  private keepAliveTimer: NodeJS.Timeout | null = null;
  private replacedBefore = false;

  constructor(private readonly opts: RelayTransportOpts) {
    super();
    this.keys = deriveTeamKeys(opts.secret);
    this.minBackoff = opts.minBackoffMs ?? 2_000;
    this.maxBackoff = opts.maxBackoffMs ?? 60_000;
    this.backoff = this.minBackoff;
    this.pingMs = opts.pingMs ?? 25_000;
  }

  get status(): RelayStatus { return this._status; }

  start(): void {
    if (this.closed || this.ws || this.reconnectTimer) return;
    this.started = true;
    this.setStatus('connecting');
    this.connect();
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const ws = this.ws;
    if (!ws) return;
    const done = new Promise<void>((r) => ws.once('close', () => r()));
    ws.terminate();
    await done;
  }

  /** Peer is in the room and its hello decrypted. */
  isConnected(peerId: string): boolean {
    return this.registered && this.peerMap.get(peerId)?.online === true;
  }

  /** False if the peer is not reachable through the relay right now. */
  send(peerId: string, m: Message): boolean {
    if (!this.isConnected(peerId)) return false;
    return this.sendTo(peerId, m);
  }

  /** Ids of peers currently online through the relay. */
  peers(): string[] {
    return this.registered ? [...this.peerMap].filter(([, p]) => p.online).map(([id]) => id) : [];
  }

  /** One `to:null` frame, whatever the number of peers. */
  broadcast(m: Message): void {
    if (!this.registered || ![...this.peerMap.values()].some((p) => p.online)) return;
    this.sendTo(null, m);
  }

  private setStatus(s: RelayStatus): void {
    if (this._status === s) return;
    this._status = s;
    this.emit('status', s);
  }

  private connect(): void {
    this.reconnectTimer = null;
    if (this.closed) return;
    let ws: WebSocket;
    try {
      // Never log this URL (or errors quoting it): it carries the auth token.
      ws = new WebSocket(`${this.opts.relayUrl}?token=${this.keys.authToken}`, {
        maxPayload: 2 * MAX_FRAME_BYTES,
        handshakeTimeout: this.opts.handshakeTimeoutMs ?? 10_000,
      });
    } catch {
      console.warn('relay: invalid relay URL; not connecting');
      this.setStatus('unreachable');
      return; // configuration error: retrying cannot help
    }
    this.ws = ws;
    let alive = true;
    ws.on('open', () => {
      this.enqueue(JSON.stringify({ t: 'reg', peerId: this.opts.peerId }));
      this.pingTimer = setInterval(() => {
        if (!alive) { console.warn('relay: no pong, dropping socket'); ws.terminate(); return; }
        alive = false;
        try { ws.ping(); } catch { /* closing */ }
      }, this.pingMs);
      this.pingTimer.unref();
      // Outside the paced queue: one tiny frame per interval never delays knocks.
      this.keepAliveTimer = setInterval(() => {
        try { ws.send(PING); } catch { /* closing */ }
      }, this.opts.keepAliveMs ?? 20_000);
      this.keepAliveTimer.unref();
    });
    ws.on('pong', () => { alive = true; });
    ws.on('message', (data, isBinary) => {
      if (ws !== this.ws) return;
      alive = true;
      if (isBinary) { console.debug('relay: dropping binary frame'); return; }
      this.onFrame(data.toString());
    });
    ws.on('error', (e) => {
      if (!this.errorLogged) console.warn('relay: socket error:', (e as NodeJS.ErrnoException).code ?? 'unknown');
      this.errorLogged = true;
    });
    ws.on('close', (code) => this.onClose(ws, code));
  }

  private onClose(ws: WebSocket, code: number): void {
    if (ws !== this.ws) return;
    this.ws = null;
    this.registered = false;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.keepAliveTimer) clearInterval(this.keepAliveTimer);
    this.keepAliveTimer = null;
    this.queue.length = 0;
    this.sentAt = [];
    if (this.drainTimer) clearTimeout(this.drainTimer);
    this.drainTimer = null;
    const gone = [...this.peerMap].filter(([, p]) => p.online).map(([id]) => id);
    this.peerMap.clear();
    for (const id of gone) this.emit('online', id, false);
    this.setStatus('unreachable');
    if (this.closed || !this.started) return;
    let delay: number;
    if (code === CLOSE_REPLACED) {
      if (this.replacedBefore) {
        console.warn('relay: another instance with this peerId took over again; not reconnecting');
        return;
      }
      this.replacedBefore = true;
      delay = this.opts.replacedRetryMs ?? 300_000;
      console.warn('relay: another instance with this peerId took over; retrying once later');
    } else {
      delay = this.backoff;
      this.backoff = Math.min(this.backoff * 2, this.maxBackoff);
    }
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
    this.reconnectTimer.unref();
  }

  private onFrame(raw: string): void {
    let f: Record<string, unknown>;
    try {
      const v: unknown = JSON.parse(raw);
      if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error('not an object');
      f = v as Record<string, unknown>;
    } catch {
      console.debug('relay: dropping malformed frame');
      return;
    }
    const me = this.opts.peerId;
    switch (f.t) {
      case 'peers': {
        if (!Array.isArray(f.ids)) return;
        this.registered = true;
        this.backoff = this.minBackoff;
        this.errorLogged = false;
        this.setStatus('connected');
        let any = false;
        for (const id of f.ids) {
          if (typeof id !== 'string' || id === me) continue;
          this.peer(id);
          any = true;
        }
        if (any) this.sendTo(null, this.opts.hello()); // one frame for the whole room
        return;
      }
      case 'join': {
        if (typeof f.id !== 'string' || f.id === me) return;
        if (this.peerMap.has(f.id)) return; // duplicate join: already greeted
        this.peer(f.id);
        this.sendTo(f.id, this.opts.hello());
        return;
      }
      case 'leave': {
        if (typeof f.id !== 'string') return;
        const p = this.peerMap.get(f.id);
        this.peerMap.delete(f.id);
        if (p?.online) this.emit('online', f.id, false);
        return;
      }
      case 'pong':
        return; // keepalive answer; the 'message' handler already marked the socket alive
      case 'msg': {
        if (typeof f.from !== 'string' || typeof f.data !== 'string' || f.from === me) {
          console.debug('relay: dropping malformed msg');
          return;
        }
        const plain = open(this.keys.payloadKey, f.data);
        const m = plain === null ? null : decode(plain);
        if (!m) { console.debug('relay: dropping undecryptable or invalid envelope'); return; }
        if (m.t === 'hello') this.onHello(f.from, m, isAnswer(plain as string));
        else this.onMessage(f.from, m);
        return;
      }
      default:
        console.debug('relay: dropping unknown frame');
    }
  }

  private peer(id: string): Peer {
    let p = this.peerMap.get(id);
    if (!p) {
      p = { online: false, photoHash: null, requested: new Set() };
      this.peerMap.set(id, p);
    }
    return p;
  }

  private onMessage(from: string, m: Message): void {
    const p = this.peerMap.get(from);
    if (!p?.online) { console.debug('relay: dropping message before hello'); return; }
    switch (m.t) {
      case 'getPhoto': {
        const ph = this.opts.photo();
        if (ph) this.sendTo(from, { t: 'photo', hash: ph.hash, pngBase64: ph.png.toString('base64') });
        return;
      }
      case 'photo': {
        const png = Buffer.from(m.pngBase64, 'base64');
        const actual = createHash('sha256').update(png).digest('hex');
        if (actual !== m.hash || m.hash !== p.photoHash) { console.warn('relay: dropping photo with mismatched hash'); return; }
        this.emit('photo', from, m.hash, png);
        return;
      }
      default:
        this.emit('message', from, m);
    }
  }

  /**
   * Every hello that is not itself an answer gets one answer (marked `re`), so a peer that
   * (re)joined without us seeing a `join` (e.g. it replaced its own stale socket, or our
   * greeting went to that stale socket) still learns about us. Answers are never answered,
   * so there is no ping-pong whatever the hello source (join, peers, app broadcasts).
   */
  private onHello(from: string, h: Hello, answer: boolean): void {
    if (h.peerId !== from) { console.debug('relay: dropping hello whose peerId differs from sender'); return; }
    const p = this.peer(from);
    const isNew = !p.online;
    p.online = true;
    p.photoHash = h.photoHash;
    this.emit('hello', from, h);
    if (isNew) this.emit('online', from, true);
    if (!answer) this.sendTo(from, this.opts.hello(), true);
    if (h.photoHash && !this.opts.hasPhoto(h.photoHash) && !p.requested.has(h.photoHash)) {
      p.requested.add(h.photoHash);
      this.sendTo(from, { t: 'getPhoto' });
    }
  }

  private sendTo(to: string | null, m: Message, answer = false): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    // `re` rides inside the sealed envelope; decode() ignores unknown fields.
    const plain = answer ? JSON.stringify({ ...m, re: true }) : encode(m);
    const frame = JSON.stringify({ t: 'send', to, data: seal(this.keys.payloadKey, plain) });
    if (Buffer.byteLength(frame) > MAX_FRAME_BYTES) {
      console.warn(`relay: not sending oversized ${m.t} frame`);
      return false;
    }
    return this.enqueue(frame);
  }

  /** Paced send so we never trip the relay's frames-per-second limit. */
  private enqueue(frame: string): boolean {
    if (this.queue.length >= MAX_QUEUE) { console.warn('relay: send queue full, dropping frame'); return false; }
    this.queue.push(frame);
    this.drain();
    return true;
  }

  private drain(): void {
    const ws = this.ws;
    while (this.queue.length && ws && ws.readyState === WebSocket.OPEN) {
      const now = Date.now();
      this.sentAt = this.sentAt.filter((t) => now - t < FRAME_WINDOW_MS);
      if (this.sentAt.length >= FRAME_LIMIT) {
        if (!this.drainTimer) {
          this.drainTimer = setTimeout(() => { this.drainTimer = null; this.drain(); }, this.sentAt[0] + FRAME_WINDOW_MS - now);
          this.drainTimer.unref();
        }
        return;
      }
      this.sentAt.push(now);
      try { ws.send(this.queue.shift() as string); } catch { console.warn('relay: send failed'); }
    }
  }
}

function isAnswer(plain: string): boolean {
  try { return (JSON.parse(plain) as { re?: unknown }).re === true; } catch { return false; }
}
