import { BrowserWindow, ipcMain, screen, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { parseChipIndex, parsePromptSubmit, promptOptions, type PromptOptions } from '../core/prompt';
import { isMessagePose, type MessagePose } from '../core/cast';

const SIZE = { width: 440, height: 420 };

type Handler<A extends unknown[]> = (...a: A) => Promise<string | null>;

export interface OpenPromptOptions extends PromptOptions {
  /**
   * Called on Send with the cleaned text and the pose (validated; 'idle' unless custom mode picked another).
   * A returned string is shown in the prompt as an error (the window stays open, input kept); null closes the
   * prompt and resolves openPrompt with the text.
   */
  onSubmit?: Handler<[text: string, pose: MessagePose]>;
  /**
   * A chip was clicked: `index` is into the context's `replies` (reply mode) or `saved` (custom mode), checked to
   * be in range. Same contract as onSubmit: a string is shown as an error, null closes the prompt (resolving null).
   */
  onChip?: Handler<[index: number]>;
}

/** The one open prompt: its window, options, and how to settle its promise. */
interface Open {
  win: BrowserWindow;
  options: PromptOptions;
  onSubmit?: OpenPromptOptions['onSubmit'];
  onChip?: OpenPromptOptions['onChip'];
  /** An onSubmit/onChip call is in flight: further submits and chips are ignored. */
  submitting: boolean;
  done: Promise<string | null>;
  settle: (v: string | null) => void;
}

let current: Open | null = null;
let ipcReady = false;

function from(e: IpcMainEvent | IpcMainInvokeEvent): Open | null {
  return current && !current.win.isDestroyed() && e.sender === current.win.webContents ? current : null;
}

function registerIpc(): void {
  if (ipcReady) return;
  ipcReady = true;
  ipcMain.handle('prompt:load', (e) => {
    const p = from(e);
    if (!p) throw new Error('forbidden');
    return p.options;
  });
  // Resolves to an error to show inline (window stays open), or null once the prompt is finished.
  ipcMain.handle('prompt:submit', async (e, text: unknown, pose: unknown): Promise<string | null> => {
    const p = from(e);
    if (!p || p.submitting) return null;
    const t = parsePromptSubmit(text, p.options.maxLength);
    if (t === null) return null;
    const onSubmit = p.onSubmit;
    const err = onSubmit ? await run(p, () => onSubmit(t, isMessagePose(pose) ? pose : 'idle')) : null;
    if (current !== p) return null; // closed or replaced meanwhile
    if (err !== null) return err;
    finish(p, t);
    return null;
  });
  // A quick-reply or saved-message chip: same error/close contract as submit, but resolves the prompt with null.
  ipcMain.handle('prompt:chip', async (e, index: unknown): Promise<string | null> => {
    const p = from(e);
    if (!p || p.submitting || !p.onChip) return null;
    const i = parseChipIndex(index, p.options.context);
    if (i === null) return null;
    const onChip = p.onChip;
    const err = await run(p, () => onChip(i));
    if (current !== p) return null;
    if (err !== null) return err;
    finish(p, null);
    return null;
  });
  ipcMain.on('prompt:cancel', (e) => {
    const p = from(e);
    if (p) finish(p, null);
  });
}

/** Run one handler with the prompt marked busy, so a second Enter or chip in the meantime is ignored. */
async function run(p: Open, fn: () => Promise<string | null>): Promise<string | null> {
  p.submitting = true;
  try {
    return await fn();
  } finally {
    p.submitting = false;
  }
}

function finish(p: Open, value: string | null): void {
  if (current === p) current = null;
  p.settle(value);
  // Deferred so a pending prompt:submit reply reaches the renderer before its frame goes away.
  setImmediate(() => { if (!p.win.isDestroyed()) p.win.destroy(); });
}

/**
 * Open the message box: a small focusable window (centred, always on top). With `context` it shows who and
 * what (reply mode) or pose and saved-message chips (custom mode); chips call `onChip`.
 * Resolves with the cleaned text, or null if cancelled/closed.
 * With `onSubmit`, Send runs it first and keeps the window open while it returns an error.
 * One prompt at a time, never replaced (that would lose its typed text): while one is open, this
 * focuses it instead and resolves null at once. Callers should check focusCurrentPrompt() first.
 */
export function openPrompt(opts: OpenPromptOptions): Promise<string | null> {
  registerIpc();
  if (focusCurrentPrompt()) return Promise.resolve(null);
  const area = screen.getPrimaryDisplay().workArea;
  const options = promptOptions(opts);
  const win = new BrowserWindow({
    ...SIZE,
    x: Math.round(area.x + (area.width - SIZE.width) / 2),
    y: Math.round(area.y + (area.height - SIZE.height) / 2),
    title: options.title,
    resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    alwaysOnTop: true, autoHideMenuBar: true, show: false,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false },
  });
  let settle!: (v: string | null) => void;
  const done = new Promise<string | null>((resolve) => { settle = resolve; });
  const p: Open = { win, options, onSubmit: opts.onSubmit, onChip: opts.onChip, submitting: false, done, settle };
  current = p;
  win.on('page-title-updated', (e) => e.preventDefault()); // keep "Reply to <Name>", not the HTML <title>
  win.once('ready-to-show', () => { win.show(); win.focus(); });
  win.on('closed', () => { if (current === p) current = null; p.settle(null); });
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/prompt/index.html`);
  else win.loadFile(join(__dirname, '../renderer/prompt/index.html'));
  return done;
}

/** Bring the open prompt to the front, if it is the one `handle` came from. Returns false if not open. */
export function focusPrompt(handle: Promise<string | null>): boolean {
  if (!current || current.done !== handle || current.win.isDestroyed()) return false;
  current.win.show();
  current.win.focus();
  return true;
}

/** Bring the open prompt (whichever it is) to the front. Returns false if none is open. */
export function focusCurrentPrompt(): boolean {
  if (!current || current.win.isDestroyed()) return false;
  current.win.show();
  current.win.focus();
  return true;
}

/** Close the open prompt (resolving null) if it is the one `handle` came from. */
export function closePrompt(handle: Promise<string | null>): void {
  if (current && current.done === handle) finish(current, null);
}
