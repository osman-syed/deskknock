import { isCharacter, type Character } from './character';
import {
  stripText, MAX_MESSAGE_LEN, MAX_REPLY_LABEL_LEN, MAX_TYPED_REPLY_LEN, MAX_REPLIES,
  type KnockMessage, type Reply,
} from './messages';

export const PROTOCOL_VERSION = 2;
export const MAX_MESSAGE_BYTES = 512 * 1024;

export type Answer = Reply['answer'];
/** Answers a receiver can send without text (until the engine supports typed replies). */
export type PlainAnswer = Exclude<Answer, 'text'>;
export type DeliveryState = 'shown' | 'queued' | 'away' | 'paused';

export type Message =
  | { t: 'hello'; peerId: string; name: string; appVersion: string; protocolVersion: number; character: Character; photoHash: string | null }
  | { t: 'presence'; paused: boolean; away: boolean }
  | { t: 'knock'; id: string; message?: KnockMessage }
  | { t: 'status'; id: string; state: DeliveryState }
  | ({ t: 'reply'; id: string } & Reply)
  | { t: 'cancel'; id: string }
  | { t: 'getPhoto' }
  | { t: 'photo'; hash: string; pngBase64: string };

const STATES: readonly string[] = ['shown', 'queued', 'away', 'paused'];

/** Clean an incoming string; null when it ends up empty or longer than `max`. */
function strict(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const c = stripText(v);
  return c !== '' && [...c].length <= max ? c : null;
}

function decodeMessage(v: unknown): KnockMessage | null {
  if (typeof v !== 'object' || v === null) return null;
  const { text, replies } = v as Record<string, unknown>;
  const t = strict(text, MAX_MESSAGE_LEN);
  if (t === null || !Array.isArray(replies) || replies.length < 1 || replies.length > MAX_REPLIES) return null;
  const rs: string[] = [];
  for (const r of replies) {
    const c = strict(r, MAX_REPLY_LABEL_LEN);
    if (c === null) return null;
    rs.push(c);
  }
  return { text: t, replies: rs };
}

const isStr = (v: unknown): v is string => typeof v === 'string';

export function encode(m: Message): string {
  return JSON.stringify(m);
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
          typeof o.protocolVersion === 'number' && Number.isFinite(o.protocolVersion) &&
          isCharacter(o.character) && (o.photoHash === null || isStr(o.photoHash))
        ) {
          return { t: 'hello', peerId: o.peerId, name: o.name, appVersion: o.appVersion, protocolVersion: o.protocolVersion, character: o.character, photoHash: o.photoHash };
        }
        return null;
      case 'presence':
        return typeof o.paused === 'boolean' && typeof o.away === 'boolean'
          ? { t: 'presence', paused: o.paused, away: o.away } : null;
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
      case 'getPhoto':
        return { t: 'getPhoto' };
      case 'photo':
        return isStr(o.hash) && isStr(o.pngBase64) ? { t: 'photo', hash: o.hash, pngBase64: o.pngBase64 } : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}
