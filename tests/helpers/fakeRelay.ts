import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket, { WebSocketServer } from 'ws';

/**
 * In-process stand-in for relay/src/room.ts: one room (token recorded, not checked),
 * reg/peers/join/leave/msg with a stamped `from`, 1008 on bad first frame / oversized
 * frame / > 20 frames per second, 4000 "replaced" on peerId takeover.
 * Like the real relay's auto-response, the exact text `{"t":"ping"}` is answered with
 * `{"t":"pong"}` at any time and is not rate-counted, relayed or recorded in `received`.
 * While stopped, upgrades are refused with 503 and each attempt is timestamped.
 */
export const FAKE_MAX_FRAME_BYTES = 256 * 1024;
export const FAKE_MAX_FRAMES_PER_SEC = 20;
const PEER_ID = /^[A-Za-z0-9-]{1,64}$/;

interface Client { ws: WebSocket; peerId: string | null; rate: { start: number; count: number } | null }
export interface Received { from: string; frame: Record<string, unknown> }

export class FakeRelay {
  private http: Server | null = null;
  private wss: WebSocketServer | null = null;
  private readonly clients = new Set<Client>();
  private port = 0;
  private up = false;
  /** Query tokens of accepted connections, in order. */
  readonly tokens: string[] = [];
  /** Timestamps of every upgrade attempt (accepted or refused). */
  readonly attempts: number[] = [];
  /** Every frame received from a registered client. */
  readonly received: Received[] = [];
  /** Close codes the relay sent, keyed by peerId (or '?' before reg). */
  readonly kicked: { peerId: string; code: number }[] = [];
  /** PeerId (or '?' before reg) of every keepalive ping answered, in order. */
  readonly pings: string[] = [];

  static async create(): Promise<FakeRelay> {
    const r = new FakeRelay();
    await r.listen();
    r.up = true;
    return r;
  }

  get url(): string { return `ws://127.0.0.1:${this.port}/ws`; }

  /** Registered peerIds, in connection order. */
  get registered(): string[] { return [...this.clients].filter((c) => c.peerId !== null).map((c) => c.peerId as string); }

  framesFrom(peerId: string): Record<string, unknown>[] {
    return this.received.filter((r) => r.from === peerId).map((r) => r.frame);
  }

  /** Simulate an outage: drop every client and refuse new ones (503). */
  async stop(): Promise<void> {
    this.up = false;
    for (const c of [...this.clients]) c.ws.terminate();
    this.clients.clear();
  }

  async start(): Promise<void> { this.up = true; }

  /** Simulate a half-open link: stop reading from every current client (no pongs, no frames). */
  freeze(): void {
    for (const c of this.clients) (c.ws as unknown as { _socket: { pause(): void } })._socket.pause();
  }

  /** Send a raw relay frame to the client registered as peerId. */
  inject(peerId: string, frame: unknown): void {
    for (const c of this.clients) if (c.peerId === peerId) c.ws.send(JSON.stringify(frame));
  }

  async close(): Promise<void> {
    await this.stop();
    const wss = this.wss, http = this.http;
    this.wss = null; this.http = null;
    if (wss) await new Promise<void>((r) => wss.close(() => r()));
    if (http) await new Promise<void>((r) => { http.closeAllConnections(); http.close(() => r()); });
  }

  private listen(): Promise<void> {
    const http = createServer((_req, res) => { res.writeHead(426); res.end(); });
    const wss = new WebSocketServer({ noServer: true });
    this.http = http; this.wss = wss;
    http.on('upgrade', (req, socket, head) => {
      this.attempts.push(Date.now());
      if (!this.up) { socket.end('HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\n\r\n'); return; }
      const token = new URL(req.url ?? '/', 'http://x').searchParams.get('token') ?? '';
      wss.handleUpgrade(req, socket, head, (ws) => { this.tokens.push(token); this.attach(ws); });
    });
    return new Promise((resolve) => http.listen(0, '127.0.0.1', () => {
      this.port = (http.address() as AddressInfo).port;
      resolve();
    }));
  }

  private attach(ws: WebSocket): void {
    const c: Client = { ws, peerId: null, rate: null };
    this.clients.add(c);
    ws.on('message', (data, isBinary) => this.onFrame(c, isBinary ? null : data.toString(), (data as Buffer).length));
    ws.on('close', () => this.gone(c));
    ws.on('error', () => {});
  }

  private kick(c: Client, code: number, reason: string): void {
    this.kicked.push({ peerId: c.peerId ?? '?', code });
    if (code === 1008) this.gone(c);
    c.peerId = null;
    c.ws.close(code, reason);
  }

  private onFrame(c: Client, raw: string | null, size: number): void {
    if (raw === '{"t":"ping"}') {
      this.pings.push(c.peerId ?? '?');
      c.ws.send('{"t":"pong"}');
      return;
    }
    const now = Date.now();
    if (!c.rate || now - c.rate.start >= 1000) c.rate = { start: now, count: 1 };
    else if (++c.rate.count > FAKE_MAX_FRAMES_PER_SEC) return this.kick(c, 1008, 'rate limit');
    if (size > FAKE_MAX_FRAME_BYTES) return this.kick(c, 1008, 'frame too large');
    let f: Record<string, unknown> | null = null;
    try {
      const v: unknown = raw === null ? null : JSON.parse(raw);
      if (v && typeof v === 'object' && !Array.isArray(v)) f = v as Record<string, unknown>;
    } catch { /* not json */ }

    if (c.peerId === null) {
      if (f?.t !== 'reg' || typeof f.peerId !== 'string' || !PEER_ID.test(f.peerId)) return this.kick(c, 1008, 'expected reg');
      return this.register(c, f.peerId);
    }
    this.received.push({ from: c.peerId, frame: f ?? {} });
    if (f?.t !== 'send' || typeof f.data !== 'string') return;
    const to = f.to;
    if (to !== null && typeof to !== 'string') return;
    const out = JSON.stringify({ t: 'msg', from: c.peerId, data: f.data });
    for (const o of this.clients) {
      if (o === c || o.peerId === null || o.ws.readyState !== WebSocket.OPEN) continue;
      if (to === null || o.peerId === to) o.ws.send(out);
    }
  }

  private register(c: Client, peerId: string): void {
    let replaced = false;
    const others: string[] = [];
    for (const o of this.clients) {
      if (o === c || o.peerId === null) continue;
      if (o.peerId === peerId) { replaced = true; this.kick(o, 4000, 'replaced'); }
      else others.push(o.peerId);
    }
    c.peerId = peerId;
    c.ws.send(JSON.stringify({ t: 'peers', ids: others }));
    if (!replaced) this.toOthers(c, { t: 'join', id: peerId });
  }

  private gone(c: Client): void {
    this.clients.delete(c);
    const id = c.peerId;
    c.peerId = null;
    if (id === null) return;
    if ([...this.clients].some((o) => o.peerId === id)) return;
    this.toOthers(c, { t: 'leave', id });
  }

  private toOthers(c: Client, frame: unknown): void {
    const s = JSON.stringify(frame);
    for (const o of this.clients) {
      if (o !== c && o.peerId !== null && o.ws.readyState === WebSocket.OPEN) o.ws.send(s);
    }
  }
}
