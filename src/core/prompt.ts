import { isCharacterId, isMessagePose, type MessagePose } from './cast';
import { cleanText, cleanLabel, MAX_MESSAGE_LEN, MAX_MESSAGES, MAX_REPLIES, MAX_REPLY_LABEL_LEN, QUICK_REPLIES } from './messages';
import { displayName } from './displayName';
import type { PeerView } from './peers';
import { lastSeenText } from './status';
import { statusText } from './statusText';

/** Hard cap for any prompt input, whatever the caller asks for. */
export const MAX_PROMPT_LEN = 200;
const MAX_TITLE_LEN = 80;
const MAX_NOTE_LEN = 120;
/** At most this many quick-reply or saved-message chips: enough for every saved message and every reply chip. */
export const MAX_PROMPT_CHIPS = Math.max(MAX_MESSAGES, MAX_REPLIES + QUICK_REPLIES.length);

/** Who the message box is talking to: shown in its header. */
export interface PromptPeer { name: string; characterId: string; statusText: string }

export type PromptContext =
  | { mode: 'reply'; peer: PromptPeer; said: string | null; replies: string[] }
  | { mode: 'custom'; peer: PromptPeer; saved: { text: string; pose: MessagePose }[] };

export interface PromptOptions {
  title: string; placeholder: string; maxLength: number; context?: PromptContext;
  /** The counter and limit count code points (a 0.4.x teammate's way) instead of characters. */
  legacy?: boolean;
  /** One line shown under the field. */
  note?: string;
}

/** True if `id` (untrusted) names the knock currently shown. */
export function isCurrentKnock(currentId: string | null | undefined, id: unknown): id is string {
  return typeof id === 'string' && !!currentId && id === currentId;
}

/** Reply chips: the knock's own reply labels, then 👍 and 😂, deduped. */
export function quickReplyChips(labels: readonly string[]): string[] {
  return [...new Set([...labels, ...QUICK_REPLIES])];
}

/** Header info for a teammate: safe name, character, and the same status line as the office card's tag. */
export function promptPeer(peer: PeerView, characterId: string, now: number): PromptPeer {
  const text = peer.online
    ? statusText({ kind: 'idle', canKnock: true }, peer, now).label || 'Available'
    : lastSeenText(peer.lastSeen, now);
  return { name: displayName(peer.name), characterId, statusText: text };
}

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function cleanPeer(raw: unknown): PromptPeer | null {
  const p = obj(raw);
  if (!p || typeof p.name !== 'string' || !isCharacterId(p.characterId) || typeof p.statusText !== 'string') return null;
  return { name: displayName(p.name), characterId: p.characterId, statusText: cleanText(p.statusText, MAX_TITLE_LEN) };
}

/** Untrusted-shaped context → clean strings, at most MAX_PROMPT_CHIPS chips; anything malformed → undefined. */
function cleanContext(raw: unknown): PromptContext | undefined {
  const c = obj(raw);
  if (!c) return undefined;
  const peer = cleanPeer(c.peer);
  if (!peer) return undefined;
  if (c.mode === 'reply') {
    if (!Array.isArray(c.replies)) return undefined;
    const said = typeof c.said === 'string' ? cleanText(c.said, MAX_MESSAGE_LEN) || null : null;
    const replies = c.replies
      .filter((r): r is string => typeof r === 'string')
      .map((r) => cleanLabel(r, MAX_REPLY_LABEL_LEN))
      .filter((r) => r !== '')
      .slice(0, MAX_PROMPT_CHIPS);
    return { mode: 'reply', peer, said, replies };
  }
  if (c.mode === 'custom') {
    if (!Array.isArray(c.saved)) return undefined;
    const saved: { text: string; pose: MessagePose }[] = [];
    for (const s of c.saved) {
      const m = obj(s);
      const text = m && typeof m.text === 'string' ? cleanText(m.text, MAX_MESSAGE_LEN) : '';
      if (text) saved.push({ text, pose: isMessagePose(m?.pose) ? m.pose : 'idle' });
    }
    return { mode: 'custom', peer, saved: saved.slice(0, MAX_PROMPT_CHIPS) };
  }
  return undefined;
}

/** Options as shown to the prompt window: clean one-line text, integer maxLength in 1..MAX_PROMPT_LEN. */
export function promptOptions(o: PromptOptions): PromptOptions {
  const n = Number.isFinite(o.maxLength) ? Math.floor(o.maxLength) : 1;
  const out: PromptOptions = {
    title: cleanText(o.title, MAX_TITLE_LEN),
    placeholder: cleanText(o.placeholder, MAX_TITLE_LEN),
    maxLength: Math.min(MAX_PROMPT_LEN, Math.max(1, n)),
  };
  const context = cleanContext(o.context);
  if (context) out.context = context;
  if (o.legacy === true) out.legacy = true;
  const note = typeof o.note === 'string' ? cleanText(o.note, MAX_NOTE_LEN) : '';
  if (note) out.note = note;
  return out;
}

/** Untrusted chip index → an integer in 0..(chips shown − 1), or null. */
export function parseChipIndex(index: unknown, context: PromptContext | undefined): number | null {
  if (!context || typeof index !== 'number' || !Number.isInteger(index)) return null;
  const n = context.mode === 'reply' ? context.replies.length : context.saved.length;
  return index >= 0 && index < n ? index : null;
}

/** Untrusted submitted text → cleaned and capped to maxLength, or null if not a non-empty string. */
export function parsePromptSubmit(text: unknown, maxLength: number): string | null {
  if (typeof text !== 'string') return null;
  return cleanText(text, maxLength) || null;
}
