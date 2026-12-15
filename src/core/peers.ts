import { EventEmitter } from 'node:events';
import { AVAILABLE, type MyStatus } from './status';
import { PROTOCOL_VERSION, type Message } from './protocol';

export interface PeerProfile {
  peerId: string;
  name: string;
  appVersion: string;
  protocolVersion: number;
  /** Cast id as sent by the peer; may be unknown to this build (resolve before display). */
  characterId: string;
}

export interface PeerView extends PeerProfile {
  online: boolean;
  compatible: boolean;
  paused: boolean;
  away: boolean;
  status: MyStatus;
  /** Epoch ms when the peer last went offline; null if never seen go offline. */
  lastSeen: number | null;
}

interface Entry { profile: PeerProfile; online: boolean; paused: boolean; away: boolean; status: MyStatus; lastSeen: number | null }

/** Parses "x.y.z[-pre]" into numeric parts; null if not semver-like. */
export function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** True iff `appVersion` parses and is 0.5.0 or newer (understands 100-character, emoji-counted text). */
export function supportsLongText(appVersion: string): boolean {
  const v = parseVersion(appVersion);
  return v !== null && cmp(v, [0, 5, 0]) >= 0;
}

export class PeerRegistry extends EventEmitter {
  private readonly peers = new Map<string, Entry>();
  private readonly pendingOnline = new Set<string>(); // setOnline(true) seen before hello

  constructor(cached: (PeerProfile & { lastSeen?: number | null })[] = []) {
    super();
    for (const { lastSeen, ...profile } of cached) {
      this.peers.set(profile.peerId, { profile, online: false, paused: false, away: false, status: AVAILABLE, lastSeen: lastSeen ?? null });
    }
  }

  upsertFromHello(hello: Extract<Message, { t: 'hello' }>): void {
    const { t: _t, ...profile } = hello;
    const e = this.peers.get(hello.peerId);
    if (e) e.profile = profile;
    else this.peers.set(hello.peerId, { profile, online: this.pendingOnline.has(hello.peerId), paused: false, away: false, status: AVAILABLE, lastSeen: null });
    this.pendingOnline.delete(hello.peerId);
    this.emit('changed');
  }

  setOnline(peerId: string, online: boolean, now: number = Date.now()): void {
    const e = this.peers.get(peerId);
    if (!e) {
      if (online) this.pendingOnline.add(peerId); else this.pendingOnline.delete(peerId);
      return;
    }
    const wasOnline = e.online;
    e.online = online;
    if (!online) {
      e.paused = false; e.away = false; e.status = AVAILABLE;
      if (wasOnline) { e.lastSeen = now; this.emit('lastSeen', peerId, now); }
    }
    this.emit('changed');
  }

  /**
   * Record `now` as last seen for every online peer (except `selfId`), emitting 'lastSeen' for each.
   * Called when we stop watching (quit, suspend): otherwise the store keeps an older time from before this session.
   */
  stampOnlineLastSeen(now: number, selfId: string): void {
    for (const [peerId, e] of this.peers) {
      if (!e.online || peerId === selfId) continue;
      e.lastSeen = now;
      this.emit('lastSeen', peerId, now);
    }
  }

  setPresence(peerId: string, p: { paused: boolean; away: boolean; status?: MyStatus }): void {
    const e = this.peers.get(peerId);
    if (!e) return;
    e.paused = p.paused;
    e.away = p.away;
    e.status = p.status ?? AVAILABLE;
    this.emit('changed');
  }

  list(): PeerView[] {
    return [...this.peers.values()]
      .map((e) => ({
        ...e.profile,
        online: e.online,
        compatible: e.profile.protocolVersion === PROTOCOL_VERSION,
        paused: e.paused,
        away: e.away,
        status: e.status,
        lastSeen: e.lastSeen,
      }))
      .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  }

  newerAppVersionSeen(mine: string): string | null {
    const m = parseVersion(mine);
    if (!m) return null;
    let best: { raw: string; v: number[] } | null = null;
    for (const { profile } of this.peers.values()) {
      const v = parseVersion(profile.appVersion);
      if (v && cmp(v, m) > 0 && (!best || cmp(v, best.v) > 0)) best = { raw: profile.appVersion, v };
    }
    return best ? best.raw : null;
  }
}
