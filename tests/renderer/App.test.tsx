// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import type { PeerView } from '../../src/core/peers';
import type { AppState } from '../../src/core/appState';
import { App } from '../../src/renderer/main/App';

const mk = (peerId: string, name: string, online: boolean): PeerView => ({
  peerId, name, appVersion: '0.1.0', protocolVersion: 1, characterId: 'c01', online, compatible: true, paused: false, away: false, status: { kind: 'available' }, lastSeen: null,
});

const state = (over: Partial<AppState> = {}): AppState => ({
  peers: [mk('a', 'Alice', false), mk('b', 'Bob', true), mk('c', 'Cara', true)],
  outgoing: {},
  updateAvailable: null,
  networkError: null,
  settings: { peerId: 'me', name: 'Me', muted: false, paused: false, port: 47321, manualPeers: [], messages: [], characterId: 'c01', myStatus: { kind: 'available' } },
  relay: 'off',
  cast: [{ id: 'c01', label: 'c01' }],
  autostart: { available: false, enabled: false },
  ...over,
});

let emit: (s: AppState) => void;
let api: { onState: ReturnType<typeof vi.fn>; knock: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; saveSettings: ReturnType<typeof vi.fn>; custom: ReturnType<typeof vi.fn>; chooseCharacter: ReturnType<typeof vi.fn>; setMyStatus: ReturnType<typeof vi.fn>; setPaused: ReturnType<typeof vi.fn>; setAutostart: ReturnType<typeof vi.fn> };

beforeEach(() => {
  api = {
    onState: vi.fn((cb: (s: AppState) => void) => { emit = cb; }),
    knock: vi.fn(), cancel: vi.fn(), saveSettings: vi.fn(), custom: vi.fn(), chooseCharacter: vi.fn(), setMyStatus: vi.fn(), setPaused: vi.fn(), setAutostart: vi.fn(),
  };
  (window as unknown as { deskknock: typeof api }).deskknock = api;
});
afterEach(cleanup);

describe('App', () => {
  it('shows the relay status in the header', () => {
    render(<App />);
    act(() => emit(state()));
    expect(screen.queryByText(/Relay/)).toBeNull();
    act(() => emit(state({ relay: 'connected' })));
    expect(screen.getByText('Relay on').closest('[title]')?.getAttribute('title')).toBe('Team relay: connected');
    act(() => emit(state({ relay: 'unreachable' })));
    expect(screen.getByText('Relay down').closest('[title]')?.getAttribute('title'))
      .toBe('Team relay unreachable — same-network teammates only');
  });
  it('renders a card per peer, online section first, not me', () => {
    render(<App />);
    act(() => emit(state({ peers: [...state().peers, mk('me', 'Me', true)] })));
    const rows = screen.getAllByTestId('office-card');
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.getAttribute('data-peer'))).toEqual(['b', 'c', 'a']);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Online · 2', 'Offline · 1']);
    expect(screen.getByRole('button', { name: 'All · 3' })).toBeTruthy();
  });
  it('search in the top bar filters the floor', () => {
    render(<App />);
    act(() => emit(state()));
    fireEvent.change(screen.getByPlaceholderText('Search teammates'), { target: { value: 'CA' } });
    expect(screen.getAllByTestId('office-card').map((r) => r.getAttribute('data-peer'))).toEqual(['c']);
  });
  it('the me chip sets my status', () => {
    render(<App />);
    act(() => emit(state()));
    fireEvent.click(screen.getByRole('button', { name: /My status/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Busy' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'until I change it' }));
    expect(api.setMyStatus).toHaveBeenCalledWith({ kind: 'busy' });
  });
  it('shows sanitised peer names', () => {
    render(<App />);
    act(() => emit({ ...state(), peers: [mk('z', 'Evil\n\u202Ename', true)] }));
    const row = screen.getByTestId('office-card');
    expect(row.textContent).toContain('Evil name');
    expect(row.textContent).not.toContain('\u202E');
  });
  it('clicking Knock calls knock(peerId)', () => {
    render(<App />);
    act(() => emit(state()));
    const row = screen.getAllByTestId('office-card').find((r) => r.getAttribute('data-peer') === 'b')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Knock' }));
    expect(api.knock).toHaveBeenCalledWith('b');
  });
  it('▾ menu shows my messages and sends knock(peerId, message) / custom(peerId)', () => {
    render(<App />);
    const coffee = { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' as const };
    act(() => emit(state({ settings: { ...state().settings, messages: [coffee] } })));
    const row = screen.getAllByTestId('office-card').find((r) => r.getAttribute('data-peer') === 'b')!;
    fireEvent.click(row.querySelector('[aria-label="More knock options"]')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Coffee? ☕' }));
    expect(api.knock).toHaveBeenCalledWith('b', coffee);
    fireEvent.click(row.querySelector('[aria-label="More knock options"]')!);
    fireEvent.click(screen.getByRole('menuitem', { name: '✏️ Custom…' }));
    expect(api.custom).toHaveBeenCalledWith('b');
  });
  it('shows Cancel while knocking and calls cancel(peerId)', () => {
    render(<App />);
    act(() => emit(state({ outgoing: { b: { kind: 'knocking' } } })));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.cancel).toHaveBeenCalledWith('b');
    expect(screen.getByText(/^Knocking… \d+s$/)).toBeTruthy();
  });
  it('shows Update available when set', () => {
    render(<App />);
    act(() => emit(state()));
    expect(screen.queryByText(/Update available/)).toBeNull();
    act(() => emit(state({ updateAvailable: '0.2.0' })));
    expect(screen.getByText(/Update available/)).toBeTruthy();
  });
  it('⚙ opens the Settings panel; See all characters opens the picker', () => {
    render(<App />);
    act(() => emit(state()));
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See all characters →' }));
    expect(api.chooseCharacter).toHaveBeenCalledTimes(1);
  });
  it('Settings Save sends the draft; Cancel closes with no IPC', () => {
    render(<App />);
    act(() => emit(state({ autostart: { available: true, enabled: true } })));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Osman' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    for (const fn of Object.values(api)) if (fn !== api.onState) expect(fn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect((screen.getByLabelText('Display name') as HTMLInputElement).value).toBe('Me');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.saveSettings).toHaveBeenCalledWith(state().settings);
    expect(api.setPaused).not.toHaveBeenCalled();
    expect(api.setAutostart).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('shows each peer\'s character: figure when online, face when offline', () => {
    render(<App />);
    act(() => emit(state({ peers: [{ ...mk('b', 'Bob', true), characterId: 'c02' }, { ...mk('a', 'Al', false), characterId: 'c03' }] })));
    const [on, off] = screen.getAllByTestId('office-card');
    expect(on.querySelector('[data-frame]')!.getAttribute('src')).toBe('dkchar://cast/c02/idle.webp');
    expect(off.querySelector('img')!.getAttribute('src')).toBe('dkchar://cast/c03/face64.png');
  });
  it('shows the network error banner when set', () => {
    render(<App />);
    act(() => emit(state()));
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => emit(state({ networkError: "Can't use port 47321 — change it in Settings and restart" })));
    expect(screen.getByRole('alert').textContent).toContain("Can't use port 47321");
  });
});
