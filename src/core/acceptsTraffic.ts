import type { PeerView } from './peers';

/** Whether knock/reply/cancel/status traffic from this peer may reach the engine: known and protocol-compatible. */
export function acceptsTrafficFrom(peer: PeerView | undefined): boolean {
  return !!peer && peer.compatible;
}
