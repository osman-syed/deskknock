import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { STARTER_MESSAGES, sanitizeMessages, type KnockMessage } from './messages';
import { AVAILABLE, parseStatus, type MyStatus } from './status';
import type { PeerProfile } from './peers';

export interface Settings {
  peerId: string;
  name: string;
  muted: boolean;
  paused: boolean;
  port: number;
  manualPeers: string[]; // "ip[:port]"
  messages: KnockMessage[];
  /** Cast id; '' until assigned (ensureCharacterId). */
  characterId: string;
  myStatus: MyStatus;
}

export const DEFAULT_PORT = 47321;

export class Store {
  /**
   * True when no settings.json with a peerId existed when this Store was created, i.e. a fresh
   * install (upgrades from older versions already have one). Captured up front because
   * loadSettings() writes settings.json on first run.
   */
  readonly freshInstall: boolean;

  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true });
    const raw = this.readJson(this.path('settings.json'));
    const peerId = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).peerId : undefined;
    this.freshInstall = !(typeof peerId === 'string' && peerId);
  }

  private path(...p: string[]): string { return join(this.dir, ...p); }

  private writeAtomic(file: string, data: string | Buffer): void {
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, data);
    renameSync(tmp, file);
  }

  private readJson(file: string): unknown {
    try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return undefined; }
  }

  loadSettings(): Settings {
    const raw = this.readJson(this.path('settings.json'));
    const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const s: Settings = {
      peerId: typeof o.peerId === 'string' && o.peerId ? o.peerId : randomUUID(),
      name: typeof o.name === 'string' ? o.name : '',
      muted: o.muted === true,
      paused: o.paused === true,
      port: typeof o.port === 'number' && Number.isInteger(o.port) && o.port >= 0 && o.port <= 65535 ? o.port : DEFAULT_PORT,
      manualPeers: Array.isArray(o.manualPeers) ? o.manualPeers.filter((x): x is string => typeof x === 'string') : [],
      messages: o.messages === undefined ? STARTER_MESSAGES.map((m) => ({ text: m.text, replies: [...m.replies], pose: m.pose })) : sanitizeMessages(o.messages),
      characterId: typeof o.characterId === 'string' ? o.characterId : '',
      myStatus: o.myStatus === undefined ? AVAILABLE : parseStatus(o.myStatus),
    };
    if (typeof o.peerId !== 'string' || !o.peerId) this.saveSettings(s);
    return s;
  }

  saveSettings(s: Settings): void {
    this.writeAtomic(this.path('settings.json'), JSON.stringify(s, null, 2));
  }

  /** Keeps an existing lastSeen for the peer. */
  cachePeer(p: PeerProfile): void {
    const old = this.loadCachedPeers();
    const lastSeen = old.find((x) => x.peerId === p.peerId)?.lastSeen ?? null;
    const all = old.filter((x) => x.peerId !== p.peerId);
    all.push({ ...p, lastSeen });
    this.writeAtomic(this.path('peers.json'), JSON.stringify(all));
  }

  /** Updates lastSeen of an already cached peer; unknown peers are ignored. */
  setLastSeen(peerId: string, t: number): void {
    const all = this.loadCachedPeers();
    const e = all.find((x) => x.peerId === peerId);
    if (!e) return;
    e.lastSeen = t;
    this.writeAtomic(this.path('peers.json'), JSON.stringify(all));
  }

  /** Peers cached by 0.3.x have `character` instead of `characterId`; they load with characterId ''. */
  loadCachedPeers(): (PeerProfile & { lastSeen: number | null })[] {
    const raw = this.readJson(this.path('peers.json'));
    if (!Array.isArray(raw)) return [];
    const out: (PeerProfile & { lastSeen: number | null })[] = [];
    for (const p of raw) {
      if (
        typeof p === 'object' && p !== null && typeof p.peerId === 'string' && typeof p.name === 'string' &&
        typeof p.appVersion === 'string' && typeof p.protocolVersion === 'number'
      ) {
        out.push({
          peerId: p.peerId, name: p.name, appVersion: p.appVersion, protocolVersion: p.protocolVersion,
          characterId: typeof p.characterId === 'string' ? p.characterId : '',
          lastSeen: typeof p.lastSeen === 'number' && Number.isFinite(p.lastSeen) && p.lastSeen > 0 ? p.lastSeen : null,
        });
      }
    }
    return out;
  }
}
