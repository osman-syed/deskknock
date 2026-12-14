// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { KnockMessage } from '../../src/core/messages';
import { KnockButton } from '../../src/renderer/main/KnockButton';

afterEach(cleanup);

const MSGS: KnockMessage[] = [
  { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' },
  { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' },
];
const setup = (over: { knockEnabled?: boolean; cancellable?: boolean; coming?: boolean } = {}) => {
  const fns = { onKnock: vi.fn(), onCancel: vi.fn(), onCustom: vi.fn() };
  render(<KnockButton peerId="b" knockEnabled={over.knockEnabled ?? true} cancellable={over.cancellable ?? false}
    coming={over.coming ?? false} messages={MSGS} {...fns} />);
  return fns;
};
const more = () => screen.getByRole('button', { name: 'More knock options' });

describe('KnockButton', () => {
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
  it('Knock button knocks plainly', () => {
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
  it('a click outside closes the menu', () => {
    setup();
    fireEvent.click(more());
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('▾ is disabled when knocking is not allowed, and absent while cancellable', () => {
    setup({ knockEnabled: false });
    expect((more() as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Knock' }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    const { onCancel } = setup({ cancellable: true, knockEnabled: false });
    expect(screen.queryByRole('button', { name: 'More knock options' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledWith('b');
  });
  it('Coming reads "Coming ✓" and still knocks', () => {
    const { onKnock } = setup({ coming: true });
    fireEvent.click(screen.getByRole('button', { name: 'Coming ✓' }));
    expect(onKnock).toHaveBeenCalledWith('b');
  });
});
