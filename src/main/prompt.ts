import { BrowserWindow, ipcMain, screen, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { parsePromptSubmit, promptOptions, type PromptOptions } from '../core/prompt';

const SIZE = { width: 380, height: 150 };

export interface OpenPromptOptions extends PromptOptions {
  /**
   * Called on Send with the cleaned text. A returned string is shown in the prompt as an error (the window
   * stays open, input kept); null closes the prompt and resolves openPrompt with the text.
   */
  onSubmit?: (text: string) => Promise<string | null>;
}

/** The one open prompt: its window, options, and how to settle its promise. */
interface Open {
  win: BrowserWindow;
  options: PromptOptions;
  onSubmit?: (text: string) => Promise<string | null>;
  /** An onSubmit call is in flight: further submits are ignored. */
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
  ipcMain.handle('prompt:submit', async (e, text: unknown): Promise<string | null> => {
    const p = from(e);
    if (!p || p.submitting) return null;
    const t = parsePromptSubmit(text, p.options.maxLength);
    if (t === null) return null;
    if (p.onSubmit) {
      p.submitting = true;
      let err: string | null;
      try {
        err = await p.onSubmit(t);
      } finally {
        p.submitting = false;
      }
      if (current !== p) return null; // closed or replaced meanwhile
      if (err !== null) return err;
    }
    finish(p, t);
    return null;
  });
  ipcMain.on('prompt:cancel', (e) => {
    const p = from(e);
    if (p) finish(p, null);
  });
}

function finish(p: Open, value: string | null): void {
  if (current === p) current = null;
  p.settle(value);
  // Deferred so a pending prompt:submit reply reaches the renderer before its frame goes away.
  setImmediate(() => { if (!p.win.isDestroyed()) p.win.destroy(); });
}

/**
 * Open a small focusable one-line prompt window (centred, always on top).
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
  const p: Open = { win, options, onSubmit: opts.onSubmit, submitting: false, done, settle };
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
