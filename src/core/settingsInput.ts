import type { Settings } from './store';
import { parseStatus } from './status';
import { sanitizeMessages } from './messages';

/** Validates renderer-supplied settings; never trusts peerId/paused. Null = reject. */
export function sanitizeSettings(raw: unknown, cur: Settings): Settings | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.name !== 'string' || typeof o.muted !== 'boolean') return null;
  if (typeof o.port !== 'number' || !Number.isInteger(o.port) || o.port < 1 || o.port > 65535) return null;
  if (!Array.isArray(o.manualPeers) || !o.manualPeers.every((x) => typeof x === 'string')) return null;
  if (o.messages !== undefined && !Array.isArray(o.messages)) return null;
  return {
    ...cur,
    name: o.name.trim().slice(0, 64) || cur.name,
    muted: o.muted,
    port: o.port,
    manualPeers: (o.manualPeers as string[]).map((x) => x.trim()).filter(Boolean),
    messages: o.messages === undefined ? cur.messages : sanitizeMessages(o.messages),
    myStatus: o.myStatus === undefined ? cur.myStatus : parseStatus(o.myStatus),
  };
}
