import { describe, it, expect, vi, beforeEach } from 'vitest';

// Minimal fake of the Electron pieces openPrompt touches.
const h = vi.hoisted(() => {
  class FakeWin {
    static all: FakeWin[] = [];
    destroyed = false;
    shown = 0;
    focused = 0;
    loads = 0;
    handlers = new Map<string, (...a: unknown[]) => void>();
    webContents = {};
    constructor(public opts: Record<string, unknown>) { FakeWin.all.push(this); }
    on(ev: string, cb: (...a: unknown[]) => void) { this.handlers.set(ev, cb); return this; }
    once(ev: string, cb: (...a: unknown[]) => void) { return this.on(ev, cb); }
    show() { this.shown++; }
    focus() { this.focused++; }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; this.handlers.get('closed')?.(); }
    loadURL() { this.loads++; }
    loadFile() { this.loads++; }
  }
  return { FakeWin };
});
vi.mock('electron', () => ({
  BrowserWindow: h.FakeWin,
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 800 } }) },
}));

import { ipcMain } from 'electron';
import { openPrompt, focusCurrentPrompt, closePrompt } from '../../src/main/prompt';

type Handler = (e: { sender: unknown }, ...a: unknown[]) => Promise<string | null>;
const handler = (ch: string): Handler =>
  (vi.mocked(ipcMain.handle).mock.calls.find((c) => c[0] === ch)![1]) as unknown as Handler;
const tick = () => new Promise((r) => setImmediate(r));

const opts = (title: string) => ({ title, placeholder: 'Type', maxLength: 40 });

beforeEach(() => { h.FakeWin.all = []; });

describe('openPrompt (one at a time, never replaced)', () => {
  it('focusCurrentPrompt is false with no prompt open', () => {
    expect(focusCurrentPrompt()).toBe(false);
  });
  it('opening a second prompt keeps the first (no new window, first focused) and resolves the second with null', async () => {
    const first = openPrompt(opts('Reply to Sara'));
    const [win] = h.FakeWin.all;
    let firstSettled = false;
    void first.then(() => { firstSettled = true; });
    const second = openPrompt(opts('Knock Ali'));
    await expect(second).resolves.toBeNull();
    expect(h.FakeWin.all).toHaveLength(1); // no replacement window
    expect(win.destroyed).toBe(false); // typed text lives on in the first window
    expect(win.loads).toBe(1); // not reloaded
    expect(win.focused).toBeGreaterThan(0);
    await Promise.resolve();
    expect(firstSettled).toBe(false);
    closePrompt(first);
    await expect(first).resolves.toBeNull();
  });
  it('focusCurrentPrompt focuses the open prompt and returns true', async () => {
    const p = openPrompt(opts('Knock Ali'));
    const [win] = h.FakeWin.all;
    const before = win.focused;
    expect(focusCurrentPrompt()).toBe(true);
    expect(win.focused).toBe(before + 1);
    closePrompt(p);
    await p;
    await new Promise((r) => setImmediate(r));
    expect(focusCurrentPrompt()).toBe(false);
  });
});

describe('prompt:chip and prompt:submit validate the renderer input', () => {
  const peer = { name: 'Ali', characterId: 'bob', statusText: 'Available' };
  const ctxOpts = { title: 'Knock Ali', placeholder: 'Type', maxLength: 40,
    context: { mode: 'custom' as const, peer, saved: [{ text: 'Hi', pose: 'wave' as const }, { text: 'Yo', pose: 'idle' as const }] } };
  it('chip index must be an integer in range, from the prompt window; null closes, a string keeps it open', async () => {
    const onChip = vi.fn(async (i: number) => (i === 0 ? 'Ali is offline' : null));
    const p = openPrompt({ ...ctxOpts, onChip });
    const [win] = h.FakeWin.all;
    const chip = handler('prompt:chip');
    for (const bad of [-1, 2, 1.5, '1', NaN, null, undefined]) {
      await expect(chip({ sender: win.webContents }, bad)).resolves.toBeNull();
    }
    await expect(chip({ sender: {} }, 1)).resolves.toBeNull(); // another window
    expect(onChip).not.toHaveBeenCalled();
    await expect(chip({ sender: win.webContents }, 0)).resolves.toBe('Ali is offline');
    expect(win.destroyed).toBe(false);
    await expect(chip({ sender: win.webContents }, 1)).resolves.toBeNull();
    expect(onChip).toHaveBeenLastCalledWith(1);
    await expect(p).resolves.toBeNull();
    await tick();
    expect(win.destroyed).toBe(true);
  });
  it('chip without a context does nothing', async () => {
    const onChip = vi.fn(async () => null);
    const p = openPrompt({ title: 't', placeholder: '', maxLength: 40, onChip });
    const [win] = h.FakeWin.all;
    await expect(handler('prompt:chip')({ sender: win.webContents }, 0)).resolves.toBeNull();
    expect(onChip).not.toHaveBeenCalled();
    closePrompt(p);
    await p;
    await tick();
  });
  it('submit passes a valid pose through and turns anything else into idle', async () => {
    const onSubmit = vi.fn(async () => 'keep open');
    const p = openPrompt({ ...ctxOpts, onSubmit });
    const [win] = h.FakeWin.all;
    const submit = handler('prompt:submit');
    await submit({ sender: win.webContents }, 'lunch?', 'coffee');
    expect(onSubmit).toHaveBeenLastCalledWith('lunch?', 'coffee');
    for (const bad of ['dance', 7, undefined, { x: 1 }]) {
      await submit({ sender: win.webContents }, 'lunch?', bad);
      expect(onSubmit).toHaveBeenLastCalledWith('lunch?', 'idle');
    }
    closePrompt(p);
    await p;
    await tick();
  });
  it('window is 440×440', async () => {
    const p = openPrompt(ctxOpts);
    const [win] = h.FakeWin.all;
    expect(win.opts).toMatchObject({ width: 440, height: 440, alwaysOnTop: true });
    closePrompt(p);
    await p;
    await tick();
  });
});
