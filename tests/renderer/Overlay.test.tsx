// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { DEFAULT_CHARACTER } from '../../src/core/character';
import { Overlay, type OverlayPayload } from '../../src/renderer/overlay/Overlay';

afterEach(cleanup);

const base: OverlayPayload = {
  mode: 'knock', id: 'k1', name: 'Sara', character: DEFAULT_CHARACTER, photo: null,
  reminder: false, waitingBehind: 0, muted: true, edge: 'bottom-right',
};

describe('Overlay', () => {
  it('shows caller name and both buttons', () => {
    render(<Overlay payload={base} onAnswer={() => {}} />);
    expect(screen.getByText('Sara')).toBeTruthy();
    expect(screen.getByText('Hi! Look here 👋')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Coming' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Busy · 5 min' })).toBeTruthy();
  });
  it('sanitises the caller name in the knock bubble', () => {
    const { container } = render(<Overlay payload={{ ...base, name: 'Sa\nra\u202E ' + 'x'.repeat(60) }} onAnswer={() => {}} />);
    expect(container.querySelector('b')!.textContent).toBe('Sa ra ' + 'x'.repeat(33) + '…');
  });
  it('sanitises the caller name in the reminder copy', () => {
    render(<Overlay payload={{ ...base, reminder: true, name: ' \n ' }} onAnswer={() => {}} />);
    expect(screen.getByText('You said 5 min — Unnamed is waiting')).toBeTruthy();
  });
  it('reminder copy', () => {
    render(<Overlay payload={{ ...base, reminder: true }} onAnswer={() => {}} />);
    expect(screen.getByText('You said 5 min — Sara is waiting')).toBeTruthy();
  });
  it('+2 more waiting when waitingBehind 2', () => {
    render(<Overlay payload={{ ...base, waitingBehind: 2 }} onAnswer={() => {}} />);
    expect(screen.getByText('+2 more waiting')).toBeTruthy();
  });
  it('no queue line when nobody waits', () => {
    render(<Overlay payload={base} onAnswer={() => {}} />);
    expect(screen.queryByText(/more waiting/)).toBeNull();
  });
  it('clicking Busy · 5 min calls answer(id,busy5)', () => {
    const fn = vi.fn();
    render(<Overlay payload={base} onAnswer={fn} />);
    fireEvent.click(screen.getByRole('button', { name: 'Busy · 5 min' }));
    expect(fn).toHaveBeenCalledWith('k1', { answer: 'busy5' });
  });
  it('clicking Coming calls answer(id,coming)', () => {
    const fn = vi.fn();
    render(<Overlay payload={base} onAnswer={fn} />);
    fireEvent.click(screen.getByRole('button', { name: 'Coming' }));
    expect(fn).toHaveBeenCalledWith('k1', { answer: 'coming' });
  });
  it('× calls answer(id,dismissed)', () => {
    const fn = vi.fn();
    render(<Overlay payload={base} onAnswer={fn} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(fn).toHaveBeenCalledWith('k1', { answer: 'dismissed' });
  });
  it('reply mode has no buttons and shows Coming!', () => {
    render(<Overlay payload={{ ...base, mode: 'reply', reply: { answer: 'coming' } }} onAnswer={() => {}} />);
    expect(screen.getByText('Coming!')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
  it('reply busy copy', () => {
    render(<Overlay payload={{ ...base, mode: 'reply', reply: { answer: 'busy5' } }} onAnswer={() => {}} />);
    expect(screen.getByText('Busy, ~5 min')).toBeTruthy();
  });
  it('same id with new waitingBehind updates the count without remounting the character', () => {
    const { container, rerender } = render(<Overlay payload={base} onAnswer={() => {}} />);
    const peek = container.querySelector('[data-peek]')!;
    const key = peek.getAttribute('data-peek');
    rerender(<Overlay payload={{ ...base, waitingBehind: 3 }} onAnswer={() => {}} />);
    expect(screen.getByText('+3 more waiting')).toBeTruthy();
    expect(container.querySelector('[data-peek]')).toBe(peek);
    expect(peek.getAttribute('data-peek')).toBe(key);
  });
  it('a different id remounts the character', () => {
    const { container, rerender } = render(<Overlay payload={base} onAnswer={() => {}} />);
    const peek = container.querySelector('[data-peek]')!;
    rerender(<Overlay payload={{ ...base, id: 'k2' }} onAnswer={() => {}} />);
    expect(container.querySelector('[data-peek]')).not.toBe(peek);
  });

  describe('messages', () => {
    const msg = { ...base, message: { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'] } };
    const noop = () => {};
    const renderO = (p: OverlayPayload, onAnswer = vi.fn(), wantFocus = vi.fn(), releaseFocus = vi.fn()) => ({
      onAnswer, wantFocus, releaseFocus,
      ...render(<Overlay payload={p} onAnswer={onAnswer} wantFocus={wantFocus} releaseFocus={releaseFocus} />),
    });

    it('message bubble shows name: text and its replies', () => {
      const { container } = renderO(msg);
      expect(container.querySelector('.dk-who')!.textContent).toBe('Sara: Coffee? ☕');
      expect(container.querySelector('.dk-who b')!.textContent).toBe('Sara');
      expect(screen.queryByText(/is calling you/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Yes ☕' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Coming' })).toBeNull();
      expect(screen.getByRole('button', { name: '✏️ Reply…' })).toBeTruthy();
    });
    it('plain knock shows is calling you and Coming/Busy', () => {
      renderO(base);
      expect(screen.getByText('is calling you', { exact: false })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Coming' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Busy · 5 min' })).toBeTruthy();
      expect(screen.getByRole('button', { name: '✏️ Reply…' })).toBeTruthy();
    });
    it('custom button sends text reply', () => {
      const { onAnswer } = renderO(msg);
      fireEvent.click(screen.getByRole('button', { name: 'Yes ☕' }));
      expect(onAnswer).toHaveBeenCalledWith('k1', { answer: 'text', text: 'Yes ☕' });
    });
    it('Coming button sends coming', () => {
      const { onAnswer } = renderO({ ...base, message: { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'] } });
      fireEvent.click(screen.getByRole('button', { name: 'Coming' }));
      expect(onAnswer).toHaveBeenCalledWith('k1', { answer: 'coming' });
    });
    it('Reply… opens input and requests focus', () => {
      const { wantFocus, releaseFocus } = renderO(msg);
      expect(wantFocus).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      const input = screen.getByRole('textbox') as HTMLInputElement;
      expect(input.maxLength).toBe(80);
      expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Yes ☕' })).toBeNull();
      expect(wantFocus).toHaveBeenCalledTimes(1);
      expect(releaseFocus).not.toHaveBeenCalled();
    });
    it('Enter sends typed reply and releases focus', () => {
      const { onAnswer, releaseFocus } = renderO(msg);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '  on my way\n ' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onAnswer).toHaveBeenCalledWith('k1', { answer: 'text', text: 'on my way' });
      expect(releaseFocus).toHaveBeenCalledTimes(1);
    });
    it('Send button sends typed reply; empty input sends nothing', () => {
      const { onAnswer } = renderO(msg);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ok' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      expect(onAnswer).toHaveBeenCalledWith('k1', { answer: 'text', text: 'ok' });
    });
    it('Esc restores buttons and releases focus', () => {
      const { onAnswer, releaseFocus } = renderO(msg);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.getByRole('button', { name: 'Yes ☕' })).toBeTruthy();
      expect(releaseFocus).toHaveBeenCalledTimes(1);
      expect(onAnswer).not.toHaveBeenCalled();
    });
    it('new queued knock does not reset reply input', () => {
      const { rerender, wantFocus, releaseFocus, onAnswer } = renderO(msg);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'half typed' } });
      rerender(<Overlay payload={{ ...msg, waitingBehind: 1 }} onAnswer={onAnswer} wantFocus={wantFocus} releaseFocus={releaseFocus} />);
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('half typed');
      expect(screen.getByText('+1 more waiting')).toBeTruthy();
      expect(wantFocus).toHaveBeenCalledTimes(1);
      expect(releaseFocus).not.toHaveBeenCalled();
    });
    it('reply peek shows text', () => {
      render(<Overlay payload={{ ...base, mode: 'reply', reply: { answer: 'text', text: 'Yes ☕' } }} onAnswer={noop} />);
      expect(screen.getByText('Yes ☕')).toBeTruthy();
      expect(screen.queryAllByRole('button')).toHaveLength(0);
    });
    it('reminder with a message re-shows its text and replies', () => {
      render(<Overlay payload={{ ...msg, reminder: true }} onAnswer={noop} />);
      expect(screen.getByText('You said 5 min — Sara is waiting')).toBeTruthy();
      expect(screen.getByText('Coffee? ☕')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Yes ☕' })).toBeTruthy();
    });
  });
});
