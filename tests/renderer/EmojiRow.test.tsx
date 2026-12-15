// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { EmojiRow } from '../../src/renderer/shared/EmojiRow';
import { QUICK_EMOJIS, MORE_EMOJIS } from '../../src/core/emoji';

afterEach(cleanup);

describe('EmojiRow', () => {
  it('renders the 16 quick buttons and a collapsed More button', () => {
    render(<EmojiRow onPick={() => {}} moreOpen={false} onToggleMore={() => {}} />);
    for (const e of QUICK_EMOJIS) expect(screen.getByRole('button', { name: e })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More emojis' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Smileys')).toBeNull();
  });
  it('picks and toggles; mousedown is prevented to keep focus', () => {
    const onPick = vi.fn(); const onToggle = vi.fn();
    render(<EmojiRow onPick={onPick} moreOpen={false} onToggleMore={onToggle} />);
    const b = screen.getByRole('button', { name: '👍' });
    expect(fireEvent.mouseDown(b)).toBe(false);
    fireEvent.click(b);
    expect(onPick).toHaveBeenCalledWith('👍');
    fireEvent.click(screen.getByRole('button', { name: 'More emojis' }));
    expect(onToggle).toHaveBeenCalled();
  });
  it('open grid shows group headings and a scrollable box', () => {
    const onPick = vi.fn();
    const { container } = render(<EmojiRow onPick={onPick} moreOpen onToggleMore={() => {}} />);
    expect(screen.getByRole('button', { name: 'More emojis' }).getAttribute('aria-expanded')).toBe('true');
    for (const g of MORE_EMOJIS) expect(screen.getByText(g.group)).toBeTruthy();
    const box = container.querySelector('.dk-emoji-grid') as HTMLElement;
    expect(box.style.maxHeight).toBe('104px');
    expect(box.style.overflowY).toBe('auto');
    fireEvent.click(screen.getByRole('button', { name: MORE_EMOJIS[1].emojis[0] }));
    expect(onPick).toHaveBeenCalledWith(MORE_EMOJIS[1].emojis[0]);
  });
});
