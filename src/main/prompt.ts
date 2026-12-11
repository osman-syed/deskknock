import { BrowserWindow, ipcMain, screen, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { parsePromptSubmit, promptOptions, type PromptOptions } from '../core/prompt';

const SIZE = { width: 380, height: 150 };

/** The one open prompt: its window, options, and how to settle its promise. */
interface Open {
  win: BrowserWindow;
  options: PromptOptions;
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
  ipcMain.on('prompt:submit', (e, text: unknown) => {
    const p = from(e);
    if (!p) return;
    const t = parsePromptSubmit(text, p.options.maxLength);
    if (t !== null) finish(p, t);
  });
  ipcMain.on('prompt:cancel', (e) => {
    const p = from(e);
    if (p) finish(p, null);
  });
}

function finish(p: Open, value: string | null): void {
  if (current === p) current = null;
  p.settle(value);
  if (!p.win.isDestroyed()) p.win.destroy();
}

/**
 * Open a small focusable one-line prompt window (centred, always on top).
 * Resolves with the cleaned text, or null if cancelled/closed/replaced.
 * One prompt at a time: opening another replaces (cancels) the open one.
 */
export function openPrompt(opts: PromptOptions): Promise<string | null> {
  registerIpc();
  if (current) finish(current, null);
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
  const p: Open = { win, options, done, settle };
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

/** Close the open prompt (resolving null) if it is the one `handle` came from. */
export function closePrompt(handle: Promise<string | null>): void {
  if (current && current.done === handle) finish(current, null);
}
