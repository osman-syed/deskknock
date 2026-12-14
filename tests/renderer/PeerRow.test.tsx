// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { PeerView } from '../../src/core/peers';
import type { OutgoingView } from '../../src/core/knockEngine';
import type { KnockMessage } from '../../src/core/messages';
import { PeerRow } from '../../src/renderer/main/PeerRow';

afterEach(cleanup);

const peer = (over: Partial<PeerView> = {}): PeerView => ({
  peerId: 'b', name: 'Bob', appVersion: '0.3.0', protocolVersion: 1, characterId: 'c01', online: true, compatible: true, paused: false, away: false, status: { kind: 'available' }, lastSeen: null, ...over,
});
const MSGS: KnockMessage[] = [
  { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' },
  { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' },
];
const setup = (p = peer(), view: OutgoingView = { kind: 'idle', canKnock: true }) => {
  const fns = { onKnock: vi.fn(), onCancel: vi.fn(), onCustom: vi.fn() };
  render(<ul><PeerRow peer={p} view={view} now={0} messages={MSGS} {...fns} /></ul>);
  return fns;
};
const more = () => screen.getByRole('button', { name: 'More knock options' });

describe('PeerRow', () => {
  it('shows the peer\'s 64 px cast face', () => {
    setup(peer({ characterId: 'c05' }));
    const img = screen.getByTestId('peer-row').querySelector('img')!;
    expect(img.getAttribute('src')).toBe('dkchar://cast/c05/face64.png');
    expect(img.getAttribute('width')).toBe('64');
  });
  it('▾ menu lists messages and calls knock with message', () => {
    const { onKnock } = setup();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(more());
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent);
    expect(items).toEqual(['Just knock', 'Coffee? ☕', 'Need help 🙏', '✏️ Custom…']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Coffee? ☕' }));
    expect(onKnock).toHaveBeenCalledWith('b', MSGS[0]);
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('Just knock knocks plainly; Custom… opens the custom prompt', () => {
    const { onKnock, onCustom } = setup();
    fireEvent.click(more());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Just knock' }));
    expect(onKnock).toHaveBeenCalledWith('b');
    fireEvent.click(more());
    fireEvent.click(screen.getByRole('menuitem', { name: '✏️ Custom…' }));
    expect(onCustom).toHaveBeenCalledWith('b');
  });
  it('Knock button still knocks plainly', () => {
    const { onKnock } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Knock' }));
    expect(onKnock).toHaveBeenCalledWith('b');
  });
  it('Esc closes the menu', () => {
    setup();
    fireEvent.click(more());
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('▾ is disabled when knocking is not allowed, and absent while cancellable', () => {
    setup(peer({ paused: true }));
    expect((more() as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    setup(peer(), { kind: 'knocking' });
    expect(screen.queryByRole('button', { name: 'More knock options' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});
