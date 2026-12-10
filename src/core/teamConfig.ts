export interface TeamConfig {
  relayUrl: string
  secret: string
}

export function parseTeamConfig(json: string): TeamConfig | null {
  try {
    const v = JSON.parse(json) as Record<string, unknown> | null
    if (!v || typeof v !== 'object') return null
    const { relayUrl, secret } = v
    if (typeof relayUrl !== 'string' || !relayUrl.startsWith('wss://')) return null
    if (typeof secret !== 'string' || !/^[0-9a-f]{64}$/.test(secret)) return null
    return { relayUrl, secret }
  } catch {
    return null
  }
}
