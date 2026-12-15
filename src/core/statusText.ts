import type { OutgoingView } from './knockEngine';
import type { PeerView } from './peers';
import { effectiveStatus, hhmm, statusLabel } from './status';

/** How long a teammate's answer (coming/busy/text) replaces their status in labels and dots. */
export const ANSWER_SHOWN_MS = 60_000;

/**
 * The view to label a row by: answered views older than ANSWER_SHOWN_MS, and dismissed at any age,
 * fall back to idle (keeping canKnock) so the teammate's presence/status shows again.
 */
export function labelView(v: OutgoingView, nowMs: number): OutgoingView {
  if (v.kind === 'dismissed' || ((v.kind === 'coming' || v.kind === 'busy' || v.kind === 'text') && nowMs - v.at > ANSWER_SHOWN_MS)) {
    return { kind: 'idle', canKnock: v.canKnock };
  }
  return v;
}

/** Row label and whether Knock is clickable. Peer state (offline/incompatible/paused) wins over the view. */
export function statusText(v: OutgoingView, peer: PeerView, nowMs: number): { label: string; knockEnabled: boolean } {
  if (!peer.online) return { label: 'Offline', knockEnabled: false };
  if (!peer.compatible) return { label: 'Needs update', knockEnabled: false };
  if (peer.paused) return { label: 'Paused', knockEnabled: false };
  v = labelView(v, nowMs);
  switch (v.kind) {
    case 'idle': {
      if (peer.away) return { label: 'Away', knockEnabled: v.canKnock };
      const s = effectiveStatus(peer.status, nowMs);
      return { label: s.kind === 'available' ? '' : statusLabel(s, nowMs), knockEnabled: v.canKnock };
    }
    case 'knocking':
    case 'shown':
    case 'queued': return { label: 'Knocking…', knockEnabled: false };
    case 'away': return { label: 'Away', knockEnabled: false };
    case 'paused': return { label: 'Paused', knockEnabled: false };
    case 'not-answered': return { label: 'Not answered yet', knockEnabled: false };
    case 'coming': return { label: 'Coming', knockEnabled: v.canKnock };
    case 'busy': return { label: `Busy until ${hhmm(v.until)}`, knockEnabled: v.canKnock };
    case 'text': return { label: `"${v.text}"`, knockEnabled: v.canKnock };
    case 'dismissed': return { label: 'Seen', knockEnabled: v.canKnock };
  }
}

/** True while an unanswered knock is outstanding (row shows Cancel). */
export function isCancellable(v: OutgoingView): boolean {
  return v.kind === 'knocking' || v.kind === 'shown' || v.kind === 'queued' || v.kind === 'away' || v.kind === 'not-answered';
}
