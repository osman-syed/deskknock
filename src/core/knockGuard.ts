import { cleanText, MAX_MESSAGE_LEN, PLAIN_REPLIES, type KnockMessage } from './messages';
import type { PeerView } from './peers';

/** Why a knock was not sent. 'busy' = the engine refused (already knocking, or just answered). */
export type KnockRefusal = 'offline' | 'paused' | 'incompatible' | 'busy' | 'self';

/** Checks main can make before asking the engine (which knows neither self nor compatibility). */
export function knockRefusal(
  peerId: unknown, selfId: string, peer: PeerView | undefined,
): Exclude<KnockRefusal, 'busy'> | null {
  if (typeof peerId !== 'string' || peerId === selfId) return 'self';
  if (!peer || !peer.online) return 'offline';
  if (!peer.compatible) return 'incompatible';
  if (peer.paused) return 'paused';
  return null;
}

/** Text shown in the custom-message prompt when a knock is refused; `name` is already display-safe. */
export function refusalText(reason: KnockRefusal, name: string): string {
  switch (reason) {
    case 'offline': return `${name} is offline`;
    case 'paused': return `${name} has paused knocks`;
    case 'incompatible': return `${name} needs to update DeskKnock`;
    case 'busy': return `You're already knocking ${name}`;
    case 'self': return "You can't knock yourself";
  }
}

/** A typed custom message: cleaned to MAX_MESSAGE_LEN with the plain replies, or null if empty. */
export function customMessage(text: string): KnockMessage | null {
  const t = cleanText(text, MAX_MESSAGE_LEN);
  return t ? { text: t, replies: [...PLAIN_REPLIES] } : null;
}
