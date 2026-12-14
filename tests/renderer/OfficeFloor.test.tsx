// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { PeerView } from '../../src/core/peers';
import type { OutgoingView } from '../../src/core/knockEngine';
import { OfficeFloor, type FloorFilter } from '../../src/renderer/main/OfficeFloor';
import { TopBar } from '../../src/renderer/main/TopBar';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const NOW = new Date(2026, 11, 14, 10, 0, 0).getTime();
const mk = (peerId: string, name: string, online: boolean): PeerView => ({
  peerId, name, appVersion: '0.4.0', protocolVersion: 3, characterId: 'c01', online, compatible: true, paused: false, away: false,
  status: { kind: 'available' }, lastSeen: null,
});
const PEERS = [mk('s', 'Stark', true), mk('p', 'Priya', true), mk('d', 'Dev', false)];

/** TopBar + OfficeFloor sharing search/filter state, the way App wires them. */
function Harness({ peers, outgoing = {}, now = NOW, rand }: { peers: PeerView[]; outgoing?: Record<string, OutgoingView>; now?: number; rand?: () => number }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FloorFilter>('all');
  return (
    <>
      <TopBar name="Me" characterId="c01" myStatus={{ kind: 'available' }} now={now} query={query} onQuery={setQuery}
        filter={filter} onFilter={setFilter} total={peers.length} online={peers.filter((p) => p.online).length}
        relay="off" updateAvailable={null} onSettings={vi.fn()} onSetStatus={vi.fn()} />
      <OfficeFloor peers={peers} outgoing={outgoing} now={now} messages={[]} query={query} filter={filter}
        onKnock={vi.fn()} onCustom={vi.fn()} onCancel={vi.fn()} rand={rand} />
    </>
  );
}
const headings = () => screen.queryAllByRole('heading').map((h) => h.textContent);
const names = () => screen.queryAllByTestId('peer-name').map((n) => n.textContent);

describe('OfficeFloor', () => {
  it('sections Online then Offline, sorted by name', () => {
    render(<Harness peers={PEERS} />);
    expect(headings()).toEqual(['Online · 2', 'Offline · 1']);
    expect(names()).toEqual(['Priya', 'Stark', 'Dev']);
  });
  it('search filters by name, case-insensitive', () => {
    render(<Harness peers={PEERS} />);
    fireEvent.change(screen.getByPlaceholderText('Search teammates'), { target: { value: 'st' } });
    expect(names()).toEqual(['Stark']);
    expect(headings()).toEqual(['Online · 1']);
  });
  it('a query with no match says so', () => {
    render(<Harness peers={PEERS} />);
    fireEvent.change(screen.getByPlaceholderText('Search teammates'), { target: { value: 'zz' } });
    expect(screen.getByText('No one matches "zz"')).toBeTruthy();
    expect(names()).toEqual([]);
  });
  it('the Online filter hides the offline section', () => {
    render(<Harness peers={PEERS} />);
    expect(screen.getByRole('button', { name: 'All · 3' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Online · 2' }));
    expect(headings()).toEqual(['Online · 2']);
    expect(names()).toEqual(['Priya', 'Stark']);
  });
  it('no peers shows the no-teammates copy', () => {
    render(<Harness peers={[]} />);
    expect(screen.getByText('No teammates yet. They appear here when DeskKnock runs on the same network.')).toBeTruthy();
  });
  it('spontaneous waves: first after 6 s, at most one card at a time, none within 6 s', () => {
    vi.useFakeTimers();
    const { rerender, container } = render(<Harness peers={PEERS} now={NOW} rand={() => 0} />);
    const waving = () => [...container.querySelectorAll('[data-frame]')].filter((f) => f.getAttribute('data-frame')!.startsWith('wave')).length;
    expect(waving()).toBe(0);
    rerender(<Harness peers={PEERS} now={NOW + 5999} rand={() => 0} />);
    expect(waving()).toBe(0);
    rerender(<Harness peers={PEERS} now={NOW + 6000} rand={() => 0} />);
    expect(waving()).toBe(1);
    rerender(<Harness peers={PEERS} now={NOW + 7000} rand={() => 0.9} />);
    expect(waving()).toBe(1);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(waving()).toBe(0);
    rerender(<Harness peers={PEERS} now={NOW + 11_000} rand={() => 0} />);
    expect(waving()).toBe(0);
    rerender(<Harness peers={PEERS} now={NOW + 12_000} rand={() => 0} />);
    expect(waving()).toBe(1);
  });
  it('prefers-reduced-motion: no breathing/blinking and no waves', () => {
    const mm = vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('matchMedia', mm);
    try {
      const { rerender, container } = render(<Harness peers={PEERS} now={NOW} rand={() => 0} />);
      rerender(<Harness peers={PEERS} now={NOW + 6000} rand={() => 0} />);
      expect(container.querySelectorAll('.dk-cast-in.anim')).toHaveLength(0);
      expect(container.querySelector('[data-frame^=wave]')).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });
  it('only cards in view animate (IntersectionObserver)', () => {
    let cb: (e: { target: Element; isIntersecting: boolean }[]) => void = () => {};
    const observed: Element[] = [];
    class IO { constructor(f: typeof cb) { cb = f; } observe(el: Element) { observed.push(el); } disconnect() {} }
    vi.stubGlobal('IntersectionObserver', IO);
    try {
      const { container } = render(<Harness peers={PEERS} />);
      expect(container.querySelectorAll('.dk-cast-in.anim')).toHaveLength(0);
      const stark = observed.find((el) => el.getAttribute('data-peer') === 's')!;
      act(() => cb([{ target: stark, isIntersecting: true }]));
      const animated = [...container.querySelectorAll('.dk-cast-in.anim')].map((el) => el.closest('[data-peer]')!.getAttribute('data-peer'));
      expect(animated).toEqual(['s']);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('TopBar', () => {
  const bar = (onSetStatus = vi.fn(), myStatus: Parameters<typeof TopBar>[0]['myStatus'] = { kind: 'available' }) => {
    render(<TopBar name="Osman" characterId="c01" myStatus={myStatus} now={NOW} query="" onQuery={vi.fn()} filter="all"
      onFilter={vi.fn()} total={3} online={2} relay="connected" updateAvailable="0.5.0" onSettings={vi.fn()} onSetStatus={onSetStatus} />);
    return onSetStatus;
  };
  const chip = () => screen.getByRole('button', { name: /My status/ });
  it('the me chip shows my name and status', () => {
    bar();
    expect(chip().textContent).toContain('Osman');
    expect(chip().textContent).toContain('Available');
    expect(screen.getByText('Relay on').closest('[title]')?.getAttribute('title')).toBe('Team relay: connected');
    expect(screen.getByText('Update available')).toBeTruthy();
  });
  it('In a meeting → 1 hour sets a timed status', () => {
    const set = bar();
    fireEvent.click(chip());
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Available', 'In a meeting', 'Busy', 'Away']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'In a meeting' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['30 min', '1 hour', '2 hours', 'until I change it']);
    fireEvent.click(screen.getByRole('menuitem', { name: '1 hour' }));
    expect(set).toHaveBeenCalledWith({ kind: 'meeting', until: NOW + 3_600_000 });
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('until I change it has no until; Available applies at once', () => {
    const set = bar(vi.fn(), { kind: 'busy' });
    expect(chip().textContent).toContain('Busy');
    fireEvent.click(chip());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Away' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'until I change it' }));
    expect(set).toHaveBeenLastCalledWith({ kind: 'away' });
    fireEvent.click(chip());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Available' }));
    expect(set).toHaveBeenLastCalledWith({ kind: 'available' });
  });
  it('Esc closes the status menu', () => {
    bar();
    fireEvent.click(chip());
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
