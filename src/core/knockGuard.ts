import {
  cleanText, legacyLength, textLength, LEGACY_MESSAGE_LEN, LEGACY_TYPED_REPLY_LEN, MAX_MESSAGE_LEN, MAX_TYPED_REPLY_LEN, PLAIN_REPLIES,
  type KnockMessage,
} from './messages';
import type { MessagePose } from './cast';
import type { PeerView } from './peers';
import { supportsLongText } from './version';
import type { OutgoingView } from './knockEngine';
import { isCancellable } from './statusText';

/** Why a knock was not sent. busy = a knock is still unanswered; cooldown = the peer answered moments ago. */
export type KnockRefusal = 'offline' | 'paused' | 'incompatible' | 'busy' | 'cooldown' | 'self' | 'tooLong';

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

/** Why the engine refused a knock, from its current outgoing view of that peer. */
export function engineRefusal(view: OutgoingView | undefined): 'busy' | 'cooldown' | 'paused' | 'offline' {
  if (!view) return 'offline';
  if (isCancellable(view)) return 'busy'; // knocking / shown / queued / away / not-answered
  switch (view.kind) {
    case 'coming': case 'busy': case 'text': case 'dismissed': return 'cooldown';
    case 'paused': return 'paused';
    default: return 'offline'; // idle: the engine doesn't see the peer online
  }
}

/**
 * True if `text` is within what this peer accepts: 100 characters (emoji counted once) for 0.5+, else the
 * old limits, counted in code points as 0.4.x receivers do (message 40, typed reply 80).
 */
export function fitsPeer(text: string, peer: Pick<PeerView, 'appVersion'>, kind: 'message' | 'reply'): boolean {
  if (supportsLongText(peer.appVersion)) return textLength(text) <= (kind === 'message' ? MAX_MESSAGE_LEN : MAX_TYPED_REPLY_LEN);
  return legacyLength(text) <= (kind === 'message' ? LEGACY_MESSAGE_LEN : LEGACY_TYPED_REPLY_LEN);
}

/** Text shown in the custom-message prompt when a knock is refused; `name` is already display-safe. */
export function refusalText(reason: KnockRefusal, name: string): string {
  switch (reason) {
    case 'offline': return `${name} is offline`;
    case 'paused': return `${name} has paused knocks`;
    case 'incompatible': return `${name} needs to update DeskKnock`;
    case 'busy': return `You're already knocking ${name}`;
    case 'cooldown': return `${name} just answered — try again in a moment`;
    case 'self': return "You can't knock yourself";
    case 'tooLong': return `${name} needs DeskKnock 0.5 for longer messages.`;
  }
}

/** A typed custom message: cleaned to MAX_MESSAGE_LEN with the plain replies, or null if empty. */
export function customMessage(text: string, pose: MessagePose = 'idle'): KnockMessage | null {
  const t = cleanText(text, MAX_MESSAGE_LEN);
  return t ? { text: t, replies: [...PLAIN_REPLIES], pose } : null;
}
