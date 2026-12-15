import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { roomName } from '../src/index'

function randomToken(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Fresh rooms per test so sockets left open by one test never leak into another.
let TOKEN_A = ''
let TOKEN_B = ''
const open: Client[] = []
beforeEach(() => {
  TOKEN_A = randomToken()
  TOKEN_B = randomToken()
})
afterEach(() => {
  for (const c of open.splice(0)) if (!c.isClosed) c.close()
})

type Frame = { t: string; [k: string]: unknown }

const worker = (exports as unknown as { default: Fetcher }).default

function fetchWorker(path: string, init?: RequestInit): Promise<Response> {
  return worker.fetch(`https://relay.test${path}`, init)
}

class Client {
  readonly frames: Frame[] = []
  private waiters: Array<() => void> = []
  readonly closed: Promise<{ code: number; reason: string }>
  isClosed = false

  constructor(readonly ws: WebSocket) {
    this.closed = new Promise((resolve) => {
      ws.addEventListener('close', (e) => {
        this.isClosed = true
        resolve({ code: e.code, reason: e.reason })
        this.wake()
      })
    })
    ws.addEventListener('message', (e) => {
      this.frames.push(JSON.parse(e.data as string) as Frame)
      this.wake()
    })
  }

  private wake(): void {
    const w = this.waiters
    this.waiters = []
    for (const f of w) f()
  }

  send(frame: unknown): void {
    this.ws.send(typeof frame === 'string' ? frame : JSON.stringify(frame))
  }

  /** Next frame received (consumed in order), or throws after timeout. */
  async next(timeoutMs = 2000): Promise<Frame> {
    const deadline = Date.now() + timeoutMs
    while (this.frames.length === 0) {
      if (this.isClosed) throw new Error('socket closed while waiting for frame')
      const left = deadline - Date.now()
      if (left <= 0) throw new Error('timed out waiting for frame')
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left)
        this.waiters.push(() => {
          clearTimeout(t)
          resolve()
        })
      })
    }
    return this.frames.shift()!
  }

  close(): void {
    this.ws.close(1000, 'bye')
  }
}

async function connect(token: string): Promise<Client> {
  const resp = await fetchWorker(`/ws?token=${token}`, { headers: { Upgrade: 'websocket' } })
  expect(resp.status).toBe(101)
  const ws = resp.webSocket
  if (!ws) throw new Error('no websocket in response')
  ws.accept()
  const c = new Client(ws)
  open.push(c)
  return c
}

/** Connect and register; returns the client and the ids in its `peers` reply. */
async function join(token: string, peerId: string): Promise<{ c: Client; peers: string[] }> {
  const c = await connect(token)
  c.send({ t: 'reg', peerId })
  const f = await c.next()
  expect(f.t).toBe('peers')
  return { c, peers: f.ids as string[] }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('relay worker', () => {
  it('health returns ok', async () => {
    const resp = await fetchWorker('/health')
    expect(resp.status).toBe(200)
    expect(await resp.text()).toBe('ok')
  })

  it('ws without token → 400', async () => {
    for (const q of ['', '?token=', '?token=abc', `?token=${'g'.repeat(64)}`, `?token=${'a'.repeat(65)}`]) {
      const resp = await fetchWorker(`/ws${q}`, { headers: { Upgrade: 'websocket' } })
      expect(resp.status, q).toBe(400)
      await resp.text()
    }
  })

  it('room name is sha256 hex of the token (matches app roomId)', async () => {
    // deriveTeamKeys('00'.repeat(32)) in src/core/teamCrypto.ts gives this authToken/roomId pair
    expect(await roomName('1643824389b42b38d3952ded35e6b1cfd69e21e1203edbbe771b86f03741e276')).toBe(
      'e13276ae8e5d5f7bc836a6aec612625d8f2b0d3d07a6f9c8ca01e6ff19547445'
    )
  })

  it('reg then peers lists others', async () => {
    const a = await join(TOKEN_A, 'alice')
    expect(a.peers).toEqual([])
    const b = await join(TOKEN_A, 'bob')
    expect(b.peers).toEqual(['alice'])
    expect(await a.c.next()).toEqual({ t: 'join', id: 'bob' })
    const c = await join(TOKEN_A, 'carol')
    expect(c.peers.sort()).toEqual(['alice', 'bob'])
  })

  it('send to peer delivers msg with stamped from', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    await a.c.next() // join bob
    a.c.send({ t: 'send', to: 'bob', data: 'hello', from: 'mallory' })
    expect(await b.c.next()).toEqual({ t: 'msg', from: 'alice', data: 'hello' })
  })

  it('broadcast reaches all others not sender', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    const c = await join(TOKEN_A, 'carol')
    await a.c.next() // join bob
    await a.c.next() // join carol
    await b.c.next() // join carol
    a.c.send({ t: 'send', to: null, data: 'all' })
    expect(await b.c.next()).toEqual({ t: 'msg', from: 'alice', data: 'all' })
    expect(await c.c.next()).toEqual({ t: 'msg', from: 'alice', data: 'all' })
    // sender gets nothing: a direct message from bob is the next thing alice sees
    b.c.send({ t: 'send', to: 'alice', data: 'marker' })
    expect(await a.c.next()).toEqual({ t: 'msg', from: 'bob', data: 'marker' })
  })

  it('first frame not reg → closed 1008', async () => {
    const c = await connect(TOKEN_A)
    c.send({ t: 'send', to: null, data: 'x' })
    expect((await c.closed).code).toBe(1008)
  })

  it('invalid peerId → closed 1008', async () => {
    for (const peerId of ['', 'a'.repeat(65), 'bad id', 'x/y', 42]) {
      const c = await connect(TOKEN_A)
      c.send({ t: 'reg', peerId })
      expect((await c.closed).code).toBe(1008)
    }
  })

  it('oversized frame (256 KB + 1) dropped/closed', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    await a.c.next() // join bob
    const prefix = JSON.stringify({ t: 'send', to: 'bob', data: '' })
    const big = prefix.replace('""', `"${'x'.repeat(256 * 1024 + 1 - prefix.length)}"`)
    expect(big.length).toBe(256 * 1024 + 1)
    a.c.send(big)
    expect((await a.c.closed).code).toBe(1008)
    expect(await b.c.next()).toEqual({ t: 'leave', id: 'alice' })
  })

  it('frame of exactly 256 KB is delivered', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    await a.c.next()
    const prefix = JSON.stringify({ t: 'send', to: 'bob', data: '' })
    const data = 'x'.repeat(256 * 1024 - prefix.length)
    a.c.send({ t: 'send', to: 'bob', data })
    expect(await b.c.next()).toEqual({ t: 'msg', from: 'alice', data })
  })

  it('more than 20 frames/s → closed 1008', async () => {
    const a = await join(TOKEN_A, 'alice')
    for (let i = 0; i < 25; i++) a.c.send({ t: 'send', to: null, data: String(i) })
    expect((await a.c.closed).code).toBe(1008)
  })

  it('51st connection → closed 1008', async () => {
    const clients: Client[] = []
    for (let i = 0; i < 50; i++) clients.push((await join(TOKEN_A, `p${i}`)).c)
    const extra = await connect(TOKEN_A)
    expect((await extra.closed).code).toBe(1008)
    expect(clients.every((c) => !c.isClosed)).toBe(true)
  })

  it('re-register replaces without leave', async () => {
    const a1 = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    await a1.c.next() // join bob
    const a2 = await join(TOKEN_A, 'alice')
    expect(a2.peers).toEqual(['bob'])
    await a1.c.closed
    await sleep(100)
    // bob sees neither leave nor a duplicate join: the next frame is alice's message
    a2.c.send({ t: 'send', to: 'bob', data: 'from-new-alice' })
    expect(await b.c.next()).toEqual({ t: 'msg', from: 'alice', data: 'from-new-alice' })
    b.c.send({ t: 'send', to: 'alice', data: 'to-alice' })
    expect(await a2.c.next()).toEqual({ t: 'msg', from: 'bob', data: 'to-alice' })
    // a later join from someone else still reports alice exactly once
    const c = await join(TOKEN_A, 'carol')
    expect(c.peers.sort()).toEqual(['alice', 'bob'])
  })

  it('close emits leave', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    await a.c.next() // join bob
    b.c.close()
    expect(await a.c.next()).toEqual({ t: 'leave', id: 'bob' })
    const c = await join(TOKEN_A, 'carol')
    expect(c.peers).toEqual(['alice'])
  })

  it('different tokens are isolated rooms', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_B, 'bob')
    expect(b.peers).toEqual([])
    a.c.send({ t: 'send', to: 'bob', data: 'x' })
    a.c.send({ t: 'send', to: null, data: 'y' })
    const b2 = await join(TOKEN_B, 'bob2')
    expect(b2.peers).toEqual(['bob'])
    expect(await b.c.next()).toEqual({ t: 'join', id: 'bob2' })
    const a2 = await join(TOKEN_A, 'alice2')
    expect(a2.peers).toEqual(['alice'])
  })

  it('ping gets an automatic pong, before and after reg, and is never forwarded', async () => {
    const c = await connect(TOKEN_A)
    c.send({ t: 'ping' })
    expect(await c.next()).toEqual({ t: 'pong' })
    c.send({ t: 'reg', peerId: 'alice' })
    expect((await c.next()).t).toBe('peers')
    const b = await join(TOKEN_A, 'bob')
    await c.next() // join bob
    c.send({ t: 'ping' })
    expect(await c.next()).toEqual({ t: 'pong' })
    c.send({ t: 'send', to: 'bob', data: 'marker' })
    expect(await b.c.next()).toEqual({ t: 'msg', from: 'alice', data: 'marker' })
  })
})

function roomStub(token: string): Promise<DurableObjectStub> {
  const ns = (env as unknown as { ROOM: DurableObjectNamespace }).ROOM
  return roomName(token).then((name) => ns.get(ns.idFromName(name)))
}

/** Pretend `peerId`'s last message was `ageMs` ago. */
async function age(token: string, peerId: string, ageMs: number): Promise<void> {
  await runInDurableObject(await roomStub(token), (_room, state) => {
    for (const ws of state.getWebSockets()) {
      const a = ws.deserializeAttachment() as { peerId: string | null; last: number }
      if (a.peerId === peerId) ws.serializeAttachment({ ...a, last: Date.now() - ageMs })
    }
  })
}

async function alarmAt(token: string): Promise<number | null> {
  return runInDurableObject(await roomStub(token), (_room, state) => state.storage.getAlarm())
}

describe('relay liveness alarm', () => {
  it('first socket schedules the alarm', async () => {
    await join(TOKEN_A, 'alice')
    const at = await alarmAt(TOKEN_A)
    expect(at).not.toBeNull()
    expect(at! - Date.now()).toBeLessThanOrEqual(30_000)
  })

  it('socket silent for > 60 s is closed 1001 and others get leave; fresh sockets stay', async () => {
    const a = await join(TOKEN_A, 'alice')
    const b = await join(TOKEN_A, 'bob')
    await a.c.next() // join bob
    await age(TOKEN_A, 'bob', 61_000)
    expect(await runDurableObjectAlarm(await roomStub(TOKEN_A))).toBe(true)
    expect(await b.c.closed).toEqual({ code: 1001, reason: 'timeout' })
    expect(await a.c.next()).toEqual({ t: 'leave', id: 'bob' })
    expect(a.c.isClosed).toBe(false)
    expect(await alarmAt(TOKEN_A)).not.toBeNull() // alice still there: rescheduled
  })

  it('socket silent for < 60 s is kept', async () => {
    const a = await join(TOKEN_A, 'alice')
    await age(TOKEN_A, 'alice', 50_000)
    expect(await runDurableObjectAlarm(await roomStub(TOKEN_A))).toBe(true)
    await sleep(100)
    expect(a.c.isClosed).toBe(false)
  })

  it('an auto-answered ping counts as activity', async () => {
    const a = await join(TOKEN_A, 'alice')
    await age(TOKEN_A, 'alice', 61_000)
    a.c.send({ t: 'ping' })
    expect(await a.c.next()).toEqual({ t: 'pong' })
    expect(await runDurableObjectAlarm(await roomStub(TOKEN_A))).toBe(true)
    await sleep(100)
    expect(a.c.isClosed).toBe(false)
  })

  it('empty room stops rescheduling', async () => {
    const a = await join(TOKEN_A, 'alice')
    a.c.close()
    await a.c.closed
    await sleep(100)
    expect(await runDurableObjectAlarm(await roomStub(TOKEN_A))).toBe(true)
    expect(await alarmAt(TOKEN_A)).toBeNull()
  })
})
