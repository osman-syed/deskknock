export const FRAMES = ['idle', 'blink', 'wave1', 'wave2', 'coffee', 'yawn', 'help', 'thumbs', 'onesec'] as const;
export type Frame = (typeof FRAMES)[number];

export const MESSAGE_POSES = ['idle', 'wave', 'coffee', 'yawn', 'help', 'thumbs', 'onesec'] as const;
export type MessagePose = (typeof MESSAGE_POSES)[number];

export const isMessagePose = (v: unknown): v is MessagePose =>
  typeof v === 'string' && (MESSAGE_POSES as readonly string[]).includes(v);

export interface CastEntry { id: string; label: string }

const ID_RE = /^[a-z0-9-]{1,32}$/;
export const isCharacterId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);

export function parseCast(raw: unknown): CastEntry[] {
  if (typeof raw !== 'object' || raw === null) return [];
  const list = (raw as Record<string, unknown>).characters;
  if (!Array.isArray(list)) return [];
  const out: CastEntry[] = [];
  const seen = new Set<string>();
  for (const e of list) {
    if (typeof e !== 'object' || e === null) continue;
    const { id, label } = e as Record<string, unknown>;
    if (!isCharacterId(id) || typeof label !== 'string') continue;
    const len = [...label].length;
    if (len < 1 || len > 40 || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label });
  }
  return out;
}

const inCast = (id: unknown, cast: readonly CastEntry[]): id is string =>
  isCharacterId(id) && cast.some((c) => c.id === id);

export function resolveCharacterId(id: unknown, cast: readonly CastEntry[]): string {
  if (cast.length === 0) throw new Error('cast is empty');
  return inCast(id, cast) ? id : cast[0].id;
}

export function ensureCharacterId(
  saved: unknown, cast: readonly CastEntry[], rand: () => number = Math.random,
): { id: string; changed: boolean } {
  if (cast.length === 0) throw new Error('cast is empty');
  if (inCast(saved, cast)) return { id: saved, changed: false };
  const i = Math.min(cast.length - 1, Math.max(0, Math.floor(rand() * cast.length)));
  return { id: cast[i].id, changed: true };
}

export function replyPose(answer: 'coming' | 'busy5' | 'text'): MessagePose {
  return answer === 'coming' ? 'thumbs' : answer === 'busy5' ? 'onesec' : 'idle';
}

export function framesFor(pose: MessagePose): Frame[] {
  return pose === 'wave' ? ['wave1', 'wave2'] : [pose];
}

export const castUrl = (id: string, file: string): string => `dkchar://cast/${id}/${file}`;
