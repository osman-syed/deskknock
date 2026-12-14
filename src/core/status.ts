export type StatusKind = 'available' | 'meeting' | 'busy' | 'away';
/** "My status": a kind plus an optional end time (epoch ms), judged against the reader's clock. */
export interface MyStatus { kind: StatusKind; until?: number }

export const AVAILABLE: MyStatus = { kind: 'available' };

const KINDS: readonly string[] = ['available', 'meeting', 'busy', 'away'];

/** Never throws; anything invalid becomes AVAILABLE, an invalid `until` is dropped. */
export function parseStatus(raw: unknown): MyStatus {
  if (typeof raw !== 'object' || raw === null) return { kind: 'available' };
  const o = raw as Record<string, unknown>;
  if (typeof o.kind !== 'string' || !KINDS.includes(o.kind)) return { kind: 'available' };
  const kind = o.kind as StatusKind;
  return typeof o.until === 'number' && Number.isFinite(o.until) && o.until > 0 ? { kind, until: o.until } : { kind };
}

/** An expired `until` reads as available. */
export function effectiveStatus(s: MyStatus, now: number): MyStatus {
  return s.until !== undefined && s.until <= now ? { kind: 'available' } : s;
}

/** True when a timed status has run out (it should go back to Available). */
export function statusExpired(s: MyStatus, now: number): boolean {
  return s.until !== undefined && s.until <= now;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Local 24h "hh:mm". */
export function hhmm(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const NAMES: Record<StatusKind, string> = { available: 'Available', meeting: 'In a meeting', busy: 'Busy', away: 'Away' };

export function statusLabel(s: MyStatus, now: number): string {
  const e = effectiveStatus(s, now);
  return e.until !== undefined && e.kind !== 'available' ? `${NAMES[e.kind]} · till ${hhmm(e.until)}` : NAMES[e.kind];
}

export const STATUS_COLORS: Record<StatusKind, string> = {
  available: '#22b35e', meeting: '#8b5cf6', busy: '#f59e0b', away: '#b8bdc6',
};

/** "Last seen ..." text for an offline teammate; null (never seen) reads "Offline". */
export function lastSeenText(lastSeen: number | null, now: number): string {
  if (lastSeen === null) return 'Offline';
  const d = Math.max(0, now - lastSeen);
  const m = Math.floor(d / 60_000);
  const h = Math.floor(d / 3_600_000);
  const days = Math.floor(d / 86_400_000);
  if (m < 1) return 'Last seen just now';
  if (m < 60) return `Last seen ${m}m ago`;
  if (h < 24) return `Last seen ${h}h ago`;
  if (h < 48) return 'Last seen yesterday';
  if (days < 7) return `Last seen ${days}d ago`;
  return `Last seen ${Math.floor(days / 7)}w ago`;
}
