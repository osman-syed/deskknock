export interface TeamConfig {
  relayUrl: string
  secret: string
}

/**
 * Why `url` is not a usable relay address (`wss://<host>/ws`, nothing else), or null if it is.
 * The transport appends `?token=…`, so a query, fragment or other path would fail silently.
 * Mirrored in scripts/relay-url.mjs.
 */
export function relayUrlProblem(url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return 'relayUrl is not a valid URL'
  }
  if (u.protocol !== 'wss:') return 'relayUrl must start with wss://'
  if (!u.hostname) return 'relayUrl has no host'
  if (u.username || u.password) return 'relayUrl must not contain credentials'
  if (u.pathname !== '/ws') return 'relayUrl path must be exactly /ws (wss://<relay-host>/ws)'
  if (/[?#]/.test(url)) return 'relayUrl must not have a query or fragment'
  return null
}

export function parseTeamConfig(json: string): TeamConfig | null {
  try {
    const v = JSON.parse(json) as Record<string, unknown> | null
    if (!v || typeof v !== 'object') return null
    const { relayUrl, secret } = v
    if (typeof relayUrl !== 'string' || relayUrlProblem(relayUrl) !== null) return null
    if (typeof secret !== 'string' || !/^[0-9a-f]{64}$/.test(secret)) return null
    return { relayUrl, secret }
  } catch {
    return null
  }
}
