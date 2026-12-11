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

import { openPrompt, focusCurrentPrompt, closePrompt } from '../../src/main/prompt';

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
