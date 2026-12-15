import { BrowserWindow, ipcMain, screen, type WebContents } from 'electron';
import { join } from 'node:path';
import {
  classifyButton, cleanText, cleanLabel, parseOverlayAnswer, typedReply, MAX_MESSAGE_LEN, MAX_REPLY_LABEL_LEN, MAX_TYPED_REPLY_LEN, LEGACY_TYPED_REPLY_LEN,
  PLAIN_REPLIES, type KnockMessage, type Reply,
} from '../core/messages';
import { isCurrentKnock, promptPeer, quickReplyChips, type PromptPeer } from '../core/prompt';
import { displayName } from '../core/displayName';
import { closePrompt, focusCurrentPrompt, focusPrompt, openPrompt } from './prompt';
import { supportsLongText, type PeerView } from '../core/peers';
import { fitsPeer } from '../core/knockGuard';
import { overlayBounds, pickEdgeExcept, type Edge } from '../core/edge';
import type { MessagePose } from '../core/cast';

// Fits the 240 px cast figure plus the 250 px bubble beside it at every edge (layout in Overlay.tsx's CSS).
export const OVERLAY_SIZE = { w: 540, h: 400 };
const SIZE = OVERLAY_SIZE;
const REPLY_MS = 8000;

type Payload = {
  mode: 'knock' | 'reply'; id: string; name: string; characterId: string; pose: MessagePose;
  reminder: boolean; waitingBehind: number; muted: boolean; edge: Edge;
  message?: KnockMessage; reply?: ShownReply;
};

type ShownReply = Exclude<Reply, { answer: 'dismissed' }>;

/** One overlay window plus its payload hand-off state. */
class Slot {
  win: BrowserWindow | null = null;
  current: Payload | null = null;
  private ready = false;
  private pending: Payload | null = null;

  send(payload: Payload, reposition: boolean): void {
    this.current = payload;
    const win = this.ensureWindow();
    if (reposition) win.setBounds(overlayBounds(payload.edge, screen.getPrimaryDisplay().workArea, SIZE));
    if (this.ready) win.webContents.send('overlay:show', payload);
    else this.pending = payload;
  }

  /** Called when the renderer's listener is registered. */
  markReady(): void {
    this.ready = true;
    if (this.pending && this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('overlay:show', this.pending);
    }
    this.pending = null;
  }

  close(): void {
    this.current = null;
    this.pending = null;
    this.ready = false;
    const win = this.win;
    this.win = null;
    if (win && !win.isDestroyed()) win.destroy();
  }

  private ensureWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const b = overlayBounds(this.current?.edge ?? 'bottom-right', screen.getPrimaryDisplay().workArea, SIZE);
    // Flags proven in spikes/overlay/main.js on the target machine.
    const win = new BrowserWindow({
      ...b,
      transparent: true, frame: false, resizable: false, skipTaskbar: true,
      focusable: false, alwaysOnTop: true, hasShadow: false, show: false,
      webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true);
    this.win = win;
    this.ready = false;
    win.once('ready-to-show', () => win.showInactive());
    win.on('closed', () => { if (this.win === win) { this.win = null; this.ready = false; } });
    if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/overlay/index.html`);
    else win.loadFile(join(__dirname, '../renderer/overlay/index.html'));
    return win;
  }
}

export class OverlayManager {
  private knock = new Slot();
  private reply = new Slot();
  private replyTimer: NodeJS.Timeout | null = null;
  private answerCb: (id: string, a: Reply) => void = () => {};
  private messageBackCb: (peerId: string) => void = () => {};
  /** Who sent the reply currently peeking (kept in main; the renderer only knows the peek id). */
  private replyFrom: string | null = null;
  /** Who sent the knock currently shown (main-side only), for the reply prompt's header. */
  private knockFrom: PeerView | null = null;
  /** Fresh header info for a teammate; app.ts sets it (registry view + resolved character). */
  private peerInfo: (from: PeerView, characterId: string) => PromptPeer =
    (from, characterId) => promptPeer(from, characterId, Date.now());
  /** Reply prompt open for this knock id, if any. */
  private prompt: { id: string; handle: Promise<string | null> } | null = null;

  constructor() {
    // Renderer input is untrusted: only the knock window, only the shown knock id, only a well-formed Reply.
    ipcMain.on('overlay:answer', (e, id: unknown, a: unknown) => {
      if (!this.fromKnockWindow(e.sender)) return;
      const r = parseOverlayAnswer(this.knock.current?.id, id, a);
      if (r) this.answerCb(id as string, r);
    });
    // ✏️ Reply…: the overlay stays non-focusable; typing happens in a separate prompt window.
    ipcMain.on('overlay:replyPrompt', (e, id: unknown) => {
      if (!this.fromKnockWindow(e.sender)) return;
      const cur = this.knock.current;
      if (!cur || !isCurrentKnock(cur.id, id)) return;
      this.openReplyPrompt(cur);
    });
    // Reply peek's ✏️ Reply…: only the reply window, only for the peek it is showing.
    ipcMain.on('overlay:messageBack', (e, id: unknown) => {
      const win = this.reply.win;
      if (!win || win.isDestroyed() || e.sender !== win.webContents) return;
      const cur = this.reply.current;
      if (!cur || id !== cur.id || !this.replyFrom) return;
      this.messageBackCb(this.replyFrom);
    });
    ipcMain.on('overlay:ready', (e) => {
      for (const s of [this.knock, this.reply]) if (s.win && e.sender === s.win.webContents) s.markReady();
    });
  }

  onAnswer(cb: (id: string, a: Reply) => void): void { this.answerCb = cb; }
  onMessageBack(cb: (peerId: string) => void): void { this.messageBackCb = cb; }
  onPeerInfo(cb: (from: PeerView, characterId: string) => PromptPeer): void { this.peerInfo = cb; }

  private openReplyPrompt(cur: Payload): void {
    const id = cur.id;
    if (this.prompt?.id === id && focusPrompt(this.prompt.handle)) return;
    // Another prompt (e.g. a custom message) is open: bring it back instead of losing its text.
    if (focusCurrentPrompt()) return;
    const said = cur.message ? cleanText(cur.message.text, MAX_MESSAGE_LEN) || null : null;
    // Same buttons as the overlay: the knock's own labels (or Coming / Busy for a plain knock), then 👍 😂.
    const labels = (cur.message?.replies ?? []).map((r) => cleanLabel(r, MAX_REPLY_LABEL_LEN)).filter((r) => r !== '');
    const replies = quickReplyChips(labels.length ? labels : PLAIN_REPLIES);
    const peer = this.knockFrom
      ? this.peerInfo(this.knockFrom, cur.characterId)
      : { name: displayName(cur.name), characterId: cur.characterId, statusText: 'Available' };
    const from = this.knockFrom;
    const shortOnly = !!from && !supportsLongText(from.appVersion);
    const handle = openPrompt({
      title: `Reply to ${displayName(cur.name)}`, placeholder: 'Type a reply…', maxLength: shortOnly ? LEGACY_TYPED_REPLY_LEN : MAX_TYPED_REPLY_LEN,
      ...(shortOnly ? { legacy: true } : {}),
      context: { mode: 'reply', peer, said, replies },
      // A chip answers like the overlay's buttons; then the prompt closes (resolving null, so no typed reply).
      onChip: async (i) => {
        const label = replies[i];
        if (label !== undefined && this.knock.current?.id === id) this.answerCb(id, classifyButton(label));
        return null;
      },
    });
    this.prompt = { id, handle };
    void handle.then((text) => {
      if (this.prompt?.handle === handle) this.prompt = null;
      const r = text === null ? null : typedReply(text);
      // The knock may have been answered, cancelled or hidden meanwhile: then drop it silently.
      if (r && r.answer === 'text' && from && !fitsPeer(r.text, from, 'reply')) return;
      if (r && this.knock.current?.id === id) this.answerCb(id, r);
    });
  }

  /** Closing a knock also closes a reply prompt opened for it. */
  private dropPrompt(unlessId?: string): void {
    const p = this.prompt;
    if (!p || p.id === unlessId) return;
    this.prompt = null;
    closePrompt(p.handle);
  }

  private fromKnockWindow(sender: WebContents): BrowserWindow | null {
    const win = this.knock.win;
    return win && !win.isDestroyed() && sender === win.webContents ? win : null;
  }

  showKnock(p: {
    id: string; caller: PeerView; characterId: string; pose: MessagePose;
    reminder: boolean; waitingBehind: number; muted: boolean; message?: KnockMessage;
  }): void {
    const cur = this.knock.current;
    if (cur && cur.id === p.id) {
      // Idempotent: only queue count / reminder text change; renderer keeps the same character and plays no chime.
      this.knock.send({ ...cur, reminder: p.reminder, waitingBehind: p.waitingBehind }, false);
      return;
    }
    this.dropPrompt(p.id);
    this.knockFrom = p.caller;
    this.knock.send({
      mode: 'knock', id: p.id, name: p.caller.name, characterId: p.characterId, pose: p.pose,
      reminder: p.reminder, waitingBehind: p.waitingBehind, muted: p.muted,
      edge: pickEdgeExcept(this.reply.current?.edge ?? null), message: p.message,
    }, true);
  }

  hide(id: string): void {
    if (this.knock.current?.id === id) {
      this.dropPrompt();
      this.knockFrom = null;
      this.knock.close();
    }
  }

  /** Reply peek lives in its own window, on a different edge from any visible knock. */
  showReply(p: { from: PeerView; characterId: string; pose: MessagePose; reply: ShownReply }): void {
    if (this.replyTimer) clearTimeout(this.replyTimer);
    this.replyFrom = p.from.peerId;
    this.reply.send({
      mode: 'reply', id: `reply-${Date.now()}`, name: p.from.name, characterId: p.characterId, pose: p.pose,
      reminder: false, waitingBehind: 0, muted: true, edge: pickEdgeExcept(this.knock.current?.edge ?? null), reply: p.reply,
    }, true);
    this.replyTimer = setTimeout(() => { this.replyTimer = null; this.replyFrom = null; this.reply.close(); }, REPLY_MS);
  }
}
