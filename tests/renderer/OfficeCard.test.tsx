// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { PeerView } from '../../src/core/peers';
import type { OutgoingView } from '../../src/core/knockEngine';
import type { KnockMessage } from '../../src/core/messages';
import { OfficeCard } from '../../src/renderer/main/OfficeCard';

afterEach(cleanup);

const NOW = new Date(2026, 11, 14, 10, 0, 0).getTime();
const T1500 = new Date(2026, 11, 14, 15, 0, 0).getTime();

const peer = (over: Partial<PeerView> = {}): PeerView => ({
  peerId: 'b', name: 'Stark', appVersion: '0.4.0', protocolVersion: 3, characterId: 'c01', online: true, compatible: true,
  paused: false, away: false, status: { kind: 'available' }, lastSeen: null, ...over,
});
const MSGS: KnockMessage[] = [
  { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' },
  { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' },
];
const setup = (p = peer(), view: OutgoingView = { kind: 'idle', canKnock: p.online }, now = NOW) => {
  const fns = { onKnock: vi.fn(), onCancel: vi.fn(), onCustom: vi.fn() };
  const r = render(<OfficeCard peer={p} view={view} now={now} messages={MSGS} animate waving={false} {...fns} />);
  return { ...fns, ...r };
};
const tag = () => screen.getByTestId('status-tag');
const sub = () => screen.getByTestId('sub-line');

describe('OfficeCard', () => {
  it('online card shows the figure and the status tag', () => {
    const { container } = setup(peer({ status: { kind: 'meeting', until: T1500 } }));
    expect(container.querySelector('[data-frame]')).not.toBeNull();
    expect(tag().textContent).toBe('In a meeting · till 15:00');
  });
  it('available, paused, locked away and needs update tags', () => {
    setup();
    expect(tag().textContent).toBe('Available');
    cleanup();
    setup(peer({ paused: true }));
    expect(tag().textContent).toBe('Paused');
    cleanup();
    setup(peer({ away: true, status: { kind: 'busy' } }));
    expect(tag().textContent).toBe('Away');
    cleanup();
    setup(peer({ compatible: false }));
    expect(tag().textContent).toBe('Needs update');
  });
  it('tag keeps the status while knocking', () => {
    setup(peer({ status: { kind: 'busy' } }), { kind: 'knocking' });
    expect(tag().textContent).toBe('Busy');
  });
  it('offline card has no figure', () => {
    const { container } = setup(peer({ online: false, lastSeen: NOW - 2 * 3_600_000 }), { kind: 'idle', canKnock: false });
    expect(container.querySelector('[data-frame]')).toBeNull();
    expect(tag().textContent).toBe('Last seen 2h ago');
    expect((screen.getByRole('button', { name: 'Knock' }) as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelector('[data-blinds]')).not.toBeNull();
  });
  it('offline with unknown last seen reads Offline', () => {
    setup(peer({ online: false }), { kind: 'idle', canKnock: false });
    expect(tag().textContent).toBe('Offline');
  });
  it('knocking: button reads Cancel and calls onCancel; sub-line counts seconds', () => {
    const { onCancel, rerender, container } = setup(peer(), { kind: 'knocking' });
    expect(sub().textContent).toBe('Knocking… 0s');
    rerender(<OfficeCard peer={peer()} view={{ kind: 'shown' }} now={NOW + 20_000} messages={MSGS} animate waving={false}
      onKnock={vi.fn()} onCancel={onCancel} onCustom={vi.fn()} />);
    expect(sub().textContent).toBe('Knocking… 20s');
    expect(container.querySelector('[data-knocking]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledWith('b');
  });
  it('text reply shows a bubble and "Replied 2m ago"', () => {
    setup(peer(), { kind: 'text', text: 'on my way', canKnock: true, at: NOW - 120_000 });
    const bubble = screen.getByTestId('reply-bubble');
    expect(bubble.textContent).toContain('Stark');
    expect(bubble.textContent).toContain('on my way');
    expect(sub().textContent).toBe('Replied 2m ago');
  });
  it('fresh text reply reads "Replied just now"', () => {
    setup(peer(), { kind: 'text', text: 'ok', canKnock: true, at: NOW - 5_000 });
    expect(sub().textContent).toBe('Replied just now');
  });
  it('coming: bubble Coming!, sub-line Answered just now, green Coming ✓ button', () => {
    const { onKnock } = setup(peer(), { kind: 'coming', canKnock: true, at: NOW - 10_000 });
    expect(screen.getByTestId('reply-bubble').textContent).toContain('Coming!');
    expect(sub().textContent).toBe('Answered just now');
    fireEvent.click(screen.getByRole('button', { name: 'Coming ✓' }));
    expect(onKnock).toHaveBeenCalledWith('b');
  });
  it('busy reply bubble; old answers leave the sub-line empty', () => {
    setup(peer(), { kind: 'busy', until: NOW + 300_000, canKnock: true, at: NOW - 61_000 });
    expect(screen.getByTestId('reply-bubble').textContent).toContain('Busy, ~5 min');
    expect(sub().textContent).toBe('');
  });
  it('no bubble when idle', () => {
    setup();
    expect(screen.queryByTestId('reply-bubble')).toBeNull();
  });
  it('long name keeps full text in title', () => {
    const long = 'Bhagyasri Vemula Venkata Lakshmi Ramana';
    setup(peer({ name: long }));
    const name = screen.getByTestId('peer-name');
    expect(name.textContent).toBe(long);
    expect(name.getAttribute('title')).toBe(long);
  });
  it('shows a sanitised name', () => {
    setup(peer({ name: 'Evil\n‮name' }));
    expect(screen.getByTestId('peer-name').textContent).toBe('Evil name');
  });
  it('Knock ▾ menu items are Just knock, the messages, then Custom…', () => {
    const { onKnock, onCustom } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'More knock options' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Just knock', 'Coffee? ☕', 'Need help 🙏', '✏️ Custom…']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Need help 🙏' }));
    expect(onKnock).toHaveBeenCalledWith('b', MSGS[1]);
    fireEvent.click(screen.getByRole('button', { name: 'More knock options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '✏️ Custom…' }));
    expect(onCustom).toHaveBeenCalledWith('b');
  });
  it('waving shows the wave pose; hover waves too', () => {
    const p = peer();
    const fns = { onKnock: vi.fn(), onCancel: vi.fn(), onCustom: vi.fn() };
    const { container, rerender } = render(<OfficeCard peer={p} view={{ kind: 'idle', canKnock: true }} now={NOW} messages={MSGS} animate waving {...fns} />);
    expect(container.querySelector('[data-frame]')!.getAttribute('data-frame')).toMatch(/^wave/);
    rerender(<OfficeCard peer={p} view={{ kind: 'idle', canKnock: true }} now={NOW} messages={MSGS} animate waving={false} {...fns} />);
    expect(container.querySelector('[data-frame]')!.getAttribute('data-frame')).toBe('idle');
    fireEvent.mouseEnter(screen.getByTestId('office-card'));
    expect(container.querySelector('[data-frame]')!.getAttribute('data-frame')).toMatch(/^wave/);
  });
  it('does not wave when not animating', () => {
    const fns = { onKnock: vi.fn(), onCancel: vi.fn(), onCustom: vi.fn() };
    const { container } = render(<OfficeCard peer={peer()} view={{ kind: 'idle', canKnock: true }} now={NOW} messages={MSGS} animate={false} waving {...fns} />);
    fireEvent.mouseEnter(screen.getByTestId('office-card'));
    expect(container.querySelector('[data-frame]')!.getAttribute('data-frame')).toBe('idle');
  });
});
