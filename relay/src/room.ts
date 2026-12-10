import { DurableObject } from 'cloudflare:workers'

export const MAX_FRAME_BYTES = 256 * 1024
export const MAX_CONNECTIONS = 50
export const MAX_FRAMES_PER_SEC = 20
const PEER_ID = /^[A-Za-z0-9-]{1,64}$/

const POLICY = 1008
/** Liveness: a socket with no message and no auto-answered ping for this long is closed. */
export const IDLE_TIMEOUT_MS = 60_000
export const ALARM_INTERVAL_MS = 30_000
const CLOSE_TIMEOUT = 1001
/** Answered by the runtime without waking the object; clients send it every 20 s. */
const PING = '{"t":"ping"}'
const PONG = '{"t":"pong"}'
/** Close code sent to a socket whose peerId was taken over by a newer connection. */
export const CLOSE_REPLACED = 4000

/** `last`: time of the socket's last message (or of its accept). */
type Attachment = { peerId: string | null; last: number }
type RelayFrame =
  | { t: 'peers'; ids: string[] }
  | { t: 'join'; id: string }
  | { t: 'leave'; id: string }
  | { t: 'msg'; from: string; data: string }

/**
 * One room per team (named by sha256(authToken)). Forwards opaque, already
 * end-to-end-encrypted envelopes between registered peers. Nothing is persisted.
 */
export class Room extends DurableObject {
  /** In-memory frame counters; reset on hibernation, which is acceptable. */
  private rate = new Map<WebSocket, { start: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG))
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('expected websocket', { status: 426 })
    }
    const full = this.ctx.getWebSockets().length >= MAX_CONNECTIONS
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ peerId: null, last: Date.now() } satisfies Attachment)
    if (full) server.close(POLICY, 'room full')
    else if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + ALARM_INTERVAL_MS)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (!this.allowRate(ws)) return this.reject(ws, 'rate limit')
    const size = typeof message === 'string' ? new TextEncoder().encode(message).byteLength : message.byteLength
    if (size > MAX_FRAME_BYTES) return this.reject(ws, 'frame too large')

    const frame = parse(message)
    const me = peerIdOf(ws)
    ws.serializeAttachment({ peerId: me, last: Date.now() } satisfies Attachment)

    if (me === null) {
      if (frame?.t !== 'reg' || typeof frame.peerId !== 'string' || !PEER_ID.test(frame.peerId)) {
        return this.reject(ws, 'expected reg')
      }
      return this.register(ws, frame.peerId)
    }

    // Registered: only `send` is meaningful; anything else is dropped.
    if (frame?.t !== 'send' || typeof frame.data !== 'string') return
    const to = frame.to
    if (to !== null && typeof to !== 'string') return
    const out: RelayFrame = { t: 'msg', from: me, data: frame.data }
    for (const [sock, id] of this.peers()) {
      if (sock === ws) continue
      if (to === null || id === to) sendFrame(sock, out)
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    this.gone(ws)
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'closed')
    } catch {
      // already closed
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.gone(ws)
  }

  /**
   * Liveness sweep: the edge may take very long to notice a sleeping laptop's dead TCP
   * connection, so close any socket silent for IDLE_TIMEOUT_MS (emitting `leave` as a
   * normal close would). Reschedules itself while any socket is left.
   */
  async alarm(): Promise<void> {
    const now = Date.now()
    let left = 0
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue
      const msgAt = (ws.deserializeAttachment() as Attachment | null)?.last ?? 0
      const pingAt = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0
      if (now - Math.max(msgAt, pingAt) <= IDLE_TIMEOUT_MS) {
        left++
        continue
      }
      this.gone(ws)
      try {
        ws.close(CLOSE_TIMEOUT, 'timeout')
      } catch {
        // already closed
      }
    }
    if (left > 0) await this.ctx.storage.setAlarm(now + ALARM_INTERVAL_MS)
  }

  private register(ws: WebSocket, peerId: string): void {
    let replaced = false
    const others: string[] = []
    for (const [sock, id] of this.peers()) {
      if (sock === ws) continue
      if (id === peerId) {
        // Takeover: detach first so its close never emits `leave`.
        replaced = true
        sock.serializeAttachment({ peerId: null, last: 0 } satisfies Attachment)
        this.rate.delete(sock)
        try {
          sock.close(CLOSE_REPLACED, 'replaced')
        } catch {
          // already closing
        }
      } else {
        others.push(id)
      }
    }
    ws.serializeAttachment({ peerId, last: Date.now() } satisfies Attachment)
    sendFrame(ws, { t: 'peers', ids: others })
    if (!replaced) {
      for (const [sock] of this.peers()) if (sock !== ws) sendFrame(sock, { t: 'join', id: peerId })
    }
  }

  /** Socket went away: tell the others, unless it was already replaced/unregistered. */
  private gone(ws: WebSocket): void {
    this.rate.delete(ws)
    const id = peerIdOf(ws)
    if (id === null) return
    ws.serializeAttachment({ peerId: null, last: 0 } satisfies Attachment)
    for (const [sock, other] of this.peers()) {
      if (sock === ws) continue
      if (other === id) return // a newer connection holds this id
    }
    for (const [sock] of this.peers()) if (sock !== ws) sendFrame(sock, { t: 'leave', id })
  }

  private reject(ws: WebSocket, reason: string): void {
    this.gone(ws)
    try {
      ws.close(POLICY, reason)
    } catch {
      // already closed
    }
  }

  private allowRate(ws: WebSocket): boolean {
    const now = Date.now()
    const r = this.rate.get(ws)
    if (!r || now - r.start >= 1000) {
      this.rate.set(ws, { start: now, count: 1 })
      return true
    }
    r.count++
    return r.count <= MAX_FRAMES_PER_SEC
  }

  /** Registered, open sockets with their peerIds. */
  private *peers(): Generator<[WebSocket, string]> {
    for (const sock of this.ctx.getWebSockets()) {
      if (sock.readyState !== WebSocket.OPEN) continue
      const id = peerIdOf(sock)
      if (id !== null) yield [sock, id]
    }
  }
}

function peerIdOf(ws: WebSocket): string | null {
  return (ws.deserializeAttachment() as Attachment | null)?.peerId ?? null
}

function parse(message: string | ArrayBuffer): Record<string, unknown> | null {
  if (typeof message !== 'string') return null
  try {
    const v: unknown = JSON.parse(message)
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function sendFrame(ws: WebSocket, frame: RelayFrame): void {
  try {
    ws.send(JSON.stringify(frame))
  } catch {
    // socket closing; its close handler cleans up
  }
}
