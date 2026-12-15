import { parseStatus, type MyStatus } from './status';
import { isCharacterId, isMessagePose } from './cast';
import {
  stripText, textLength, legacyLength, MAX_TEXT_CODEPOINTS, MAX_MESSAGE_LEN, MAX_REPLY_LABEL_LEN, MAX_TYPED_REPLY_LEN, MAX_REPLIES,
  type KnockMessage, type Reply,
} from './messages';

export const PROTOCOL_VERSION = 3;
export const MAX_MESSAGE_BYTES = 16 * 1024;

export type Answer = Reply['answer'];
export type DeliveryState = 'shown' | 'queued' | 'away' | 'paused';

export type Message =
  | { t: 'hello'; peerId: string; name: string; appVersion: string; protocolVersion: number; characterId: string }
  | { t: 'presence'; paused: boolean; away: boolean; status?: MyStatus }
  | { t: 'knock'; id: string; message?: KnockMessage }
  | { t: 'status'; id: string; state: DeliveryState }
  | ({ t: 'reply'; id: string } & Reply)
  | { t: 'cancel'; id: string };

const STATES: readonly string[] = ['shown', 'queued', 'away', 'paused'];

/** Clean an incoming string (`label`: reply label, measured in code points like 0.4.x); null when it ends up empty, longer than `max` graphemes or over MAX_TEXT_CODEPOINTS. */
function strict(v: unknown, max: number, label = false): string | null {
  if (typeof v !== 'string') return null;
  const c = stripText(v);
  return c !== '' && (label ? legacyLength(c) <= max : textLength(c) <= max && legacyLength(c) <= MAX_TEXT_CODEPOINTS) ? c : null;
}

function decodeMessage(v: unknown): KnockMessage | null {
  if (typeof v !== 'object' || v === null) return null;
  const { text, replies, pose } = v as Record<string, unknown>;
  const t = strict(text, MAX_MESSAGE_LEN);
  if (t === null || !Array.isArray(replies) || replies.length < 1 || replies.length > MAX_REPLIES) return null;
  const rs: string[] = [];
  for (const r of replies) {
    const c = strict(r, MAX_REPLY_LABEL_LEN, true);
    if (c === null) return null;
    rs.push(c);
  }
  return { text: t, replies: rs, pose: isMessagePose(pose) ? pose : 'idle' };
}

const isStr = (v: unknown): v is string => typeof v === 'string';

/**
 * Compatibility with 0.3.x (protocol 2): its decoder drops a hello that lacks a valid drawn
 * `character` and a `photoHash`. Every hello we send carries this fixed character and
 * `photoHash: null`, so 0.3.x accepts it, marks us incompatible ("Needs update"), shows its
 * update banner and never asks for a photo. Send-only: decode() ignores both fields.
 */
const LEGACY_HELLO_FIELDS = {
  character: { face: 'oval', skin: '#e8b58f', hair: 'short-2', hairColor: '#2b1d16', glasses: 'none', beard: 'none', shirt: '#3b6fe0' },
  photoHash: null,
} as const;

/** Serialise `m`; `extra` adds envelope fields (e.g. the relay's `re` marker) that decode() ignores. */
export function encode(m: Message, extra?: Record<string, unknown>): string {
  return JSON.stringify(m.t === 'hello' ? { ...m, ...LEGACY_HELLO_FIELDS, ...extra } : { ...m, ...extra });
}

export function decode(raw: string): Message | null {
  try {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return null;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
    const o = v as Record<string, unknown>;
    switch (o.t) {
      case 'hello':
        if (
          isStr(o.peerId) && isStr(o.name) && isStr(o.appVersion) &&
          typeof o.protocolVersion === 'number' && Number.isFinite(o.protocolVersion)
        ) {
          // Lenient: a missing or invalid characterId (e.g. a 0.3.x hello) becomes '' so the peer
          // still shows up (as "Needs update" when its protocolVersion differs); '' resolves to
          // cast[0] for display. Hostile ids never pass isCharacterId.
          const characterId = isCharacterId(o.characterId) ? o.characterId : '';
          return { t: 'hello', peerId: o.peerId, name: o.name, appVersion: o.appVersion, protocolVersion: o.protocolVersion, characterId };
        }
        return null;
      case 'presence':
        return typeof o.paused === 'boolean' && typeof o.away === 'boolean'
          ? { t: 'presence', paused: o.paused, away: o.away, status: parseStatus(o.status) } : null;
      case 'knock':
        if (!isStr(o.id)) return null;
        if (o.message === undefined) return { t: 'knock', id: o.id };
        { const message = decodeMessage(o.message); return message ? { t: 'knock', id: o.id, message } : null; }
      case 'status':
        return isStr(o.id) && isStr(o.state) && STATES.includes(o.state)
          ? { t: 'status', id: o.id, state: o.state as DeliveryState } : null;
      case 'reply':
        if (!isStr(o.id)) return null;
        if (o.answer === 'coming' || o.answer === 'busy5' || o.answer === 'dismissed') return { t: 'reply', id: o.id, answer: o.answer };
        if (o.answer === 'text') {
          const text = strict(o.text, MAX_TYPED_REPLY_LEN);
          return text ? { t: 'reply', id: o.id, answer: 'text', text } : null;
        }
        return null;
      case 'cancel':
        return isStr(o.id) ? { t: 'cancel', id: o.id } : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}
