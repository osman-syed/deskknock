export { Room } from './room'

export interface Env {
  ROOM: DurableObjectNamespace
}

const TOKEN = /^[0-9a-f]{64}$/

/** Durable Object name for a team: lowercase hex sha256 of the auth token string (UTF-8). Equals the app's roomId. */
export async function roomName(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response('ok', { headers: { 'content-type': 'text/plain' } })
    }
    if (url.pathname === '/ws') {
      const token = url.searchParams.get('token') ?? ''
      if (!TOKEN.test(token)) return new Response('bad token', { status: 400 })
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('expected websocket', { status: 426 })
      }
      const stub = env.ROOM.get(env.ROOM.idFromName(await roomName(token)))
      return stub.fetch(request)
    }
    return new Response('not found', { status: 404 })
  }
} satisfies ExportedHandler<Env>
