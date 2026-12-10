import { EventEmitter } from 'node:events';
import type { Message } from '../core/protocol';

export interface PeerLink extends EventEmitter {
  isConnected(id: string): boolean;
  /** Ids currently online on this link (used to seed state when attaching). */
  peers(): string[];
  send(id: string, m: Message): boolean;
  broadcast(m: Message): void;
}

type Path = 'lan' | 'relay';

/**
 * Merges the LAN transport and the (optional) relay into one peer link: LAN first, relay as
 * fallback. Events: 'hello', 'online' (union of both paths), 'message', 'photo'.
 */
export class Router extends EventEmitter implements PeerLink {
  private relay: PeerLink | null = null;
  private readonly up: Record<Path, Set<string>> = { lan: new Set(), relay: new Set() };
  private relayListeners: Array<[string, (...a: any[]) => void]> = [];

  constructor(private readonly lan: PeerLink, relay: PeerLink | null) {
    super();
    this.attach(lan, 'lan');
    this.seed(lan, 'lan');
    this.setRelay(relay);
  }

  isConnected(id: string): boolean {
    return this.lan.isConnected(id) || (this.relay?.isConnected(id) ?? false);
  }

  peers(): string[] {
    return [...new Set([...this.up.lan, ...this.up.relay])];
  }

  send(id: string, m: Message): boolean {
    if (this.lan.isConnected(id) && this.lan.send(id, m)) return true;
    return this.relay?.isConnected(id) ? this.relay.send(id, m) : false;
  }

  broadcast(m: Message): void {
    const peers = new Set([...this.up.lan, ...this.up.relay]);
    const viaRelay: string[] = [];
    for (const id of peers) {
      if (this.lan.isConnected(id) && this.lan.send(id, m)) continue;
      if (this.relay?.isConnected(id)) viaRelay.push(id);
    }
    if (!this.relay || viaRelay.length === 0) return;
    const covered = new Set(viaRelay);
    const relayPeers = [...this.up.relay].filter((id) => this.relay!.isConnected(id));
    if (relayPeers.every((id) => covered.has(id))) this.relay.broadcast(m); // one frame, rate limit
    else for (const id of viaRelay) this.relay.send(id, m);
  }

  /**
   * Swap the relay. A relay that is already connected is fine: its currently-online peers
   * (relay.peers()) seed the state and produce 'online' events for peers not already online.
   */
  setRelay(relay: PeerLink | null): void {
    if (relay === this.relay) return;
    if (this.relay) for (const [ev, fn] of this.relayListeners) this.relay.off(ev, fn);
    this.relayListeners = [];
    const dropped = [...this.up.relay];
    this.up.relay.clear();
    this.relay = relay;
    for (const id of dropped) if (!this.up.lan.has(id)) this.emit('online', id, false);
    if (relay) { this.attach(relay, 'relay'); this.seed(relay, 'relay'); }
  }

  private seed(link: PeerLink, path: Path): void {
    for (const id of link.peers()) this.mark(id, path, true);
  }

  private attach(link: PeerLink, path: Path): void {
    const on = (ev: string, fn: (...a: any[]) => void) => {
      link.on(ev, fn);
      if (path === 'relay') this.relayListeners.push([ev, fn]);
    };
    on('hello', (id: string, h: unknown) => this.emit('hello', id, h));
    on('message', (id: string, m: Message) => this.emit('message', id, m));
    on('photo', (id: string, hash: string, png: Buffer) => this.emit('photo', id, hash, png));
    on('online', (id: string, isOn: boolean) => {
      this.mark(id, path, isOn);
    });
  }

  private mark(id: string, path: Path, isOn: boolean): void {
    const was = this.online(id);
    if (isOn) this.up[path].add(id); else this.up[path].delete(id);
    const now = this.online(id);
    if (was !== now) this.emit('online', id, now);
  }

  private online(id: string): boolean {
    return this.up.lan.has(id) || this.up.relay.has(id);
  }
}
