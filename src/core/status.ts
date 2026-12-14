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
  available: '#34c759', meeting: '#f5a524', busy: '#f5a524', away: '#e5484d',
};
