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

/** Header text for the relay status; null shows nothing. */
export function relayLabel(status: 'off' | RelayStatus): string | null {
  switch (status) {
    case 'connected': return 'Team relay: connected';
    case 'unreachable': return 'Team relay unreachable — same-network teammates only';
    default: return null; // 'off', or the first attempt still in progress
  }
}
