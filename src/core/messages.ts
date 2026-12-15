import { isMessagePose, type MessagePose } from './cast';

export interface KnockMessage { text: string; replies: string[]; pose: MessagePose }

export const MAX_MESSAGES = 10;
export const MAX_MESSAGE_LEN = 100;
export const MAX_REPLY_LABEL_LEN = 24;
export const MAX_TYPED_REPLY_LEN = 100;
/** Limits of releases before 0.5.0, counted in code points (what they enforce on receive). */
export const LEGACY_MESSAGE_LEN = 40;
export const LEGACY_TYPED_REPLY_LEN = 80;
/** Hard cap on code points in any message/reply text, whatever its grapheme count. */
export const MAX_TEXT_CODEPOINTS = 400;
export const MAX_REPLIES = 3;

export const STARTER_MESSAGES: readonly KnockMessage[] = [
  { text: 'Hi 👋', replies: ['Hi back 👋', 'Busy · 5 min'], pose: 'wave' },
  { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' },
  { text: 'Bored 😴', replies: ['Same 😅', 'Busy · 5 min'], pose: 'yawn' },
  { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' },
];

export const PLAIN_REPLIES: readonly string[] = ['Coming', 'Busy · 5 min'];

/** One-tap emoji replies offered on every knock, after its own reply labels. */
export const QUICK_REPLIES: readonly string[] = ['👍', '😂'];

// C0 controls + DEL, and bidi embedding/override/isolate controls (same set as displayName).
const UNSAFE = /[\u0000-\u001f\u007f‪-‮⁦-⁩]+/g;

/** Strip unsafe chars, collapse whitespace, trim. No length cap. */
export function stripText(s: string): string {
  return String(s).replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim();
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** User-perceived characters (an emoji with skin tone or ZWJ parts is one). */
export function graphemes(s: string): string[] {
  return Array.from(segmenter.segment(s), (x) => x.segment);
}

/** Length in user-perceived characters. */
export function textLength(s: string): number {
  return graphemes(s).length;
}

/** Length in code points, as counted by pre-0.5.0 releases. */
export function legacyLength(s: string): number {
  return [...s].length;
}

/** Peer/user text made safe: stripped, collapsed, trimmed, capped to `max` graphemes with '…'. May return ''. */
export function cleanText(s: string, max: number): string {
  const chars = graphemes(stripText(s));
  return chars.length <= max ? chars.join('') : chars.slice(0, Math.max(0, max - 1)).join('') + '…';
}

const isClean = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v !== '' && cleanText(v, max) === v;

export function isValidMessage(m: unknown): m is KnockMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { text, replies, pose } = m as Record<string, unknown>;
  return isMessagePose(pose) && isClean(text, MAX_MESSAGE_LEN) && Array.isArray(replies) &&
    replies.length >= 1 && replies.length <= MAX_REPLIES &&
    replies.every((r) => isClean(r, MAX_REPLY_LABEL_LEN));
}

/** Clean each message (dropping empty labels), keep valid ones, at most MAX_MESSAGES. */
export function sanitizeMessages(list: unknown): KnockMessage[] {
  if (!Array.isArray(list)) return [];
  const out: KnockMessage[] = [];
  for (const raw of list) {
    if (out.length >= MAX_MESSAGES) break;
    if (typeof raw !== 'object' || raw === null) continue;
    const { text, replies, pose } = raw as Record<string, unknown>;
    if (typeof text !== 'string' || !Array.isArray(replies)) continue;
    const cleaned = cleanText(text, MAX_MESSAGE_LEN);
    const m: KnockMessage = {
      text: cleaned,
      replies: replies
        .filter((r): r is string => typeof r === 'string')
        .map((r) => cleanText(r, MAX_REPLY_LABEL_LEN))
        .filter((r) => r !== ''),
      pose: isMessagePose(pose) ? pose : STARTER_MESSAGES.find((x) => x.text === cleaned)?.pose ?? 'idle',
    };
    if (isValidMessage(m)) out.push(m);
  }
  return out;
}

export type Reply =
  | { answer: 'coming' }
  | { answer: 'busy5' }
  | { answer: 'dismissed' }
  | { answer: 'text'; text: string };

export function classifyButton(label: string): Reply {
  if (label === 'Coming') return { answer: 'coming' };
  if (label === 'Busy · 5 min') return { answer: 'busy5' };
  return { answer: 'text', text: label };
}

export function typedReply(text: string): Reply | null {
  const t = cleanText(text, MAX_TYPED_REPLY_LEN);
  return t ? { answer: 'text', text: t } : null;
}

/**
 * Untrusted reply (e.g. from the overlay renderer) → a freshly built Reply, or null.
 * Only known answers; text is cleaned to MAX_TYPED_REPLY_LEN and must be non-empty.
 */
export function parseReply(a: unknown): Reply | null {
  if (typeof a !== 'object' || a === null || Array.isArray(a)) return null;
  const { answer, text } = a as Record<string, unknown>;
  if (answer === 'coming' || answer === 'busy5' || answer === 'dismissed') return { answer };
  if (answer === 'text' && typeof text === 'string') return typedReply(text);
  return null;
}

/** An overlay answer is accepted only for the knock currently shown and only if well-formed. */
export function parseOverlayAnswer(currentId: string | null | undefined, id: unknown, a: unknown): Reply | null {
  if (typeof id !== 'string' || !currentId || id !== currentId) return null;
  return parseReply(a);
}
