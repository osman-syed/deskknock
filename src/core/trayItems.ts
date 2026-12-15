import type { OutgoingView } from './knockEngine';
import type { PeerView } from './peers';
import { effectiveStatus } from './status';
import { isCancellable, labelView, statusText } from './statusText';
import { displayName } from './displayName';
import { cleanText, type KnockMessage } from './messages';
import { fitsPeer } from './knockGuard';

/** Status dot: green = reachable/positive, yellow = waiting/busy, red = away/paused, white = unreachable. */
export type TrayDot = '🟢' | '🟡' | '🔴' | '⚪';

export interface TrayTeammateItem {
  peerId: string;
  label: string;
  dot: TrayDot;
  enabled: boolean;
  /** Sub-menu entries; empty when the row is disabled. */
  choices: TrayChoice[];
  characterId: string;
}

/** One sub-menu entry of a teammate row. */
export type TrayChoice =
  | { label: string; kind: 'plain' }
  | { label: string; kind: 'message'; enabled: boolean; message: KnockMessage }
  | { label: '✏️ Custom…'; kind: 'custom' }
  | { label: 'Cancel'; kind: 'cancel' };

const CANCEL_CHOICES: readonly TrayChoice[] = [{ label: 'Cancel', kind: 'cancel' }];

const MAX_MENU_LABEL_LEN = 40;

/** Saved messages are shortened for display only; one the peer (0.4.x) would drop is disabled and says so. */
function knockChoices(myMessages: readonly KnockMessage[], peer: PeerView): TrayChoice[] {
  return [
    { label: 'Just knock', kind: 'plain' },
    ...myMessages.map((m): TrayChoice => {
      const enabled = fitsPeer(m.text, peer, 'message');
      const label = cleanText(m.text, MAX_MENU_LABEL_LEN);
      return { label: enabled ? label : `${label} (needs update)`, kind: 'message', enabled, message: m };
    }),
    { label: '✏️ Custom…', kind: 'custom' },
  ];
}

/** Row shown under the header when there are no teammates at all. */
export const TRAY_EMPTY_LABEL = 'No teammates yet';

/** Same precedence as statusText: peer state (offline/incompatible/paused) wins over the outgoing view. */
function trayDot(v: OutgoingView, peer: PeerView, nowMs: number): TrayDot {
  if (!peer.online || !peer.compatible) return '⚪';
  if (peer.paused) return '🔴';
  v = labelView(v, nowMs);
  switch (v.kind) {
    case 'idle': {
      if (peer.away) return '🔴';
      const k = effectiveStatus(peer.status, nowMs).kind;
      return k === 'away' ? '🔴' : k === 'available' ? '🟢' : '🟡';
    }
    case 'away':
    case 'paused': return '🔴';
    case 'coming':
    case 'text':
    case 'dismissed': return '🟢';
    case 'knocking':
    case 'shown':
    case 'queued':
    case 'not-answered':
    case 'busy': return '🟡';
  }
}

/**
 * Tray menu rows: one per teammate (self excluded), in the given order (PeerRegistry.list: online first, by name).
 * Knockable rows offer Just knock, each of `myMessages`, then Custom…; pending rows offer only Cancel.
 */
export function trayTeammateItems(
  peers: readonly PeerView[],
  outgoing: Readonly<Record<string, OutgoingView>>,
  nowMs: number,
  selfId: string,
  myMessages: readonly KnockMessage[],
): TrayTeammateItem[] {
  return peers
    .filter((p) => p.peerId !== selfId)
    .map((p) => {
      const view = outgoing[p.peerId] ?? { kind: 'idle', canKnock: p.online };
      const dot = trayDot(view, p, nowMs);
      const { label: status, knockEnabled } = statusText(view, p, nowMs);
      // Status first; the face icon sits at the menu's right edge (AppIndicator places row icons there).
      const row = (text: string): string => `${dot}  ${displayName(p.name)}${text ? `  ·  ${text}` : ''}`;
      const base = { peerId: p.peerId, dot, characterId: p.characterId };
      if (p.online && isCancellable(view)) {
        return { ...base, label: row(`${status} · Cancel`), enabled: true, choices: [...CANCEL_CHOICES] };
      }
      return { ...base, label: row(status), enabled: knockEnabled, choices: knockEnabled ? knockChoices(myMessages, p) : [] };
    });
}

/** Disabled header row: "TEAM · N online" (self excluded), or just "TEAM" when there are no teammates. */
export function trayHeader(peers: readonly PeerView[], selfId: string): string {
  const team = peers.filter((p) => p.peerId !== selfId);
  if (team.length === 0) return 'TEAM';
  return `TEAM · ${team.filter((p) => p.online).length} online`;
}
