export interface KnockMessage { text: string; replies: string[] }

export const MAX_MESSAGES = 10;
export const MAX_MESSAGE_LEN = 40;
export const MAX_REPLY_LABEL_LEN = 24;
export const MAX_TYPED_REPLY_LEN = 80;
export const MAX_REPLIES = 3;

export const STARTER_MESSAGES: readonly KnockMessage[] = [
  { text: 'Hi 👋', replies: ['Hi back 👋', 'Busy · 5 min'] },
  { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'] },
  { text: 'Bored 😴', replies: ['Same 😅', 'Busy · 5 min'] },
  { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'] },
];

export const PLAIN_REPLIES: readonly string[] = ['Coming', 'Busy · 5 min'];

// C0 controls + DEL, and bidi embedding/override/isolate controls (same set as displayName).
const UNSAFE = /[\u0000-\u001f\u007f‪-‮⁦-⁩]+/g;

/** Strip unsafe chars, collapse whitespace, trim. No length cap. */
export function stripText(s: string): string {
  return String(s).replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim();
}

/** Peer/user text made safe: stripped, collapsed, trimmed, capped to `max` chars with '…'. May return ''. */
export function cleanText(s: string, max: number): string {
  const chars = [...stripText(s)];
  return chars.length <= max ? chars.join('') : chars.slice(0, Math.max(0, max - 1)).join('') + '…';
}

const isClean = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v !== '' && cleanText(v, max) === v;

export function isValidMessage(m: unknown): m is KnockMessage {
  if (typeof m !== 'object' || m === null) return false;
  const { text, replies } = m as Record<string, unknown>;
  return isClean(text, MAX_MESSAGE_LEN) && Array.isArray(replies) &&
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
    const { text, replies } = raw as Record<string, unknown>;
    if (typeof text !== 'string' || !Array.isArray(replies)) continue;
    const m: KnockMessage = {
      text: cleanText(text, MAX_MESSAGE_LEN),
      replies: replies
        .filter((r): r is string => typeof r === 'string')
        .map((r) => cleanText(r, MAX_REPLY_LABEL_LEN))
        .filter((r) => r !== ''),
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
