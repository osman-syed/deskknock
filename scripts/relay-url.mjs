// Same rules as relayUrlProblem in src/core/teamConfig.ts: the relay address must be wss://<host>/ws.

/** Why `url` is not a usable relay address, or null if it is. */
export function relayUrlProblem(url) {
  let u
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
