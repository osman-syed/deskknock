import type { OutgoingView } from './knockEngine';
import type { PeerView } from './peers';
import type { Settings } from './store';
import type { CastEntry } from './cast';

/** State of the internet relay connection (RelayTransport). */
export type RelayStatus = 'connecting' | 'connected' | 'unreachable';

/** Full state pushed from main to the main window. */
export interface AppState {
  peers: PeerView[];
  outgoing: Record<string, OutgoingView>;
  updateAvailable: string | null;
  /** Set when networking could not start (e.g. port in use); the app keeps running. */
  networkError: string | null;
  settings: Settings;
  /** 'off' when no valid team.json was found (LAN only). */
  relay: 'off' | RelayStatus;
  cast: CastEntry[];
  autostart: { available: boolean; enabled: boolean };
}

/** Top-bar relay pill: short text (the bar must fit at 680 px), full text as its tooltip; null shows nothing. */
export function relayPill(status: 'off' | RelayStatus): { text: string; title: string } | null {
  switch (status) {
    case 'connected': return { text: 'Relay on', title: 'Team relay: connected' };
    case 'unreachable': return { text: 'Relay down', title: 'Team relay unreachable — same-network teammates only' };
    default: return null; // 'off', or the first attempt still in progress
  }
}
