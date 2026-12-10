/** User-facing text for a failed LAN WebSocket listen. LAN networking stays off until restart; the relay (if configured) keeps running. */
export function listenErrorMessage(port: number, err: unknown): string {
  const code = typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined;
  const detail = typeof code === 'string' && code !== 'EADDRINUSE' ? ` (${code})` : '';
  return `Can't use port ${port}${detail} — change it in Settings and restart`;
}
