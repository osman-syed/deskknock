// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Overlay, type OverlayPayload } from '../../src/renderer/overlay/Overlay';

afterEach(cleanup);

const base: OverlayPayload = {
  mode: 'knock', id: 'k1', name: 'Sara', characterId: 'c01', pose: 'idle',
  reminder: false, waitingBehind: 0, muted: true, edge: 'bottom-right',
};

describe('Overlay', () => {
  it('shows caller name and both buttons', () => {
    render(<Overlay payload={base} onAnswer={() => {}} />);
    expect(screen.getByText('Sara')).toBeTruthy();
    expect(screen.queryByText(/Look here/)).toBeNull();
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
  it('reply mode shows Coming! and only the Reply… button', () => {
    render(<Overlay payload={{ ...base, mode: 'reply', reply: { answer: 'coming' } }} onAnswer={() => {}} />);
    expect(screen.getByText('Coming!')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['✏️ Reply…']);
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

  describe('cast figure', () => {
    it('a knock shows the payload pose', () => {
      const { container } = render(<Overlay payload={{ ...base, characterId: 'c01', pose: 'coffee' }} onAnswer={() => {}} />);
      const img = container.querySelector('img[data-frame="coffee"]')!;
      expect(img).toBeTruthy();
      expect(img.getAttribute('src')).toBe('dkchar://cast/c01/coffee.webp');
    });
    it('a reply peek shows the payload pose', () => {
      const p: OverlayPayload = { ...base, mode: 'reply', reply: { answer: 'coming' }, characterId: 'c01', pose: 'thumbs' };
      const { container } = render(<Overlay payload={p} onAnswer={() => {}} />);
      expect(container.querySelector('img[data-frame="thumbs"]')).toBeTruthy();
    });
    it('shows no photo', () => {
      const { container } = render(<Overlay payload={base} onAnswer={() => {}} />);
      expect(container.querySelector('.dk-photo')).toBeNull();
    });
  });

  describe('messages', () => {
    const msg = { ...base, message: { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' as const } };
    const noop = () => {};
    const renderO = (p: OverlayPayload, onAnswer = vi.fn(), onReplyPrompt = vi.fn()) => ({
      onAnswer, onReplyPrompt,
      ...render(<Overlay payload={p} onAnswer={onAnswer} onReplyPrompt={onReplyPrompt} />),
    });

    it('shows a 100-character message in full in the bubble', () => {
      const text = 'word '.repeat(19) + 'abcde';
      const { container } = renderO({ ...base, message: { text, replies: ['Coming'], pose: 'idle' } });
      expect(container.querySelector('.dk-who')!.textContent).toBe(`Sara: ${text}`);
      expect(container.querySelector('.dk-msg-line.long')).toBeTruthy();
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
      const { onAnswer } = renderO({ ...base, message: { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' as const } });
      fireEvent.click(screen.getByRole('button', { name: 'Coming' }));
      expect(onAnswer).toHaveBeenCalledWith('k1', { answer: 'coming' });
    });
    it('Reply… requests a prompt for the current id', () => {
      const { onReplyPrompt, onAnswer, rerender } = renderO(msg);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      expect(onReplyPrompt).toHaveBeenCalledWith('k1');
      expect(onAnswer).not.toHaveBeenCalled();
      // no inline input: the bubble never takes keyboard focus
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.getByRole('button', { name: 'Yes ☕' })).toBeTruthy();
      rerender(<Overlay payload={{ ...msg, id: 'k2' }} onAnswer={onAnswer} onReplyPrompt={onReplyPrompt} />);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      expect(onReplyPrompt).toHaveBeenLastCalledWith('k2');
    });
    it('reply peek shows text', () => {
      render(<Overlay payload={{ ...base, mode: 'reply', reply: { answer: 'text', text: 'Yes ☕' } }} onAnswer={noop} />);
      expect(screen.getByText('Yes ☕')).toBeTruthy();
      expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['✏️ Reply…']);
    });
    it('reminder with a message re-shows its text and replies', () => {
      render(<Overlay payload={{ ...msg, reminder: true }} onAnswer={noop} />);
      expect(screen.getByText('You said 5 min — Sara is waiting')).toBeTruthy();
      expect(screen.getByText('Coffee? ☕')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Yes ☕' })).toBeTruthy();
    });
  });

  describe('quick replies and message back', () => {
    it('a knock offers 👍 and 😂 that send text replies', () => {
      const fn = vi.fn();
      render(<Overlay payload={{ ...base, message: { text: 'hahahaha', replies: ['Coming', 'Busy · 5 min'], pose: 'idle' } }} onAnswer={fn} />);
      fireEvent.click(screen.getByRole('button', { name: '👍' }));
      expect(fn).toHaveBeenCalledWith('k1', { answer: 'text', text: '👍' });
      fireEvent.click(screen.getByRole('button', { name: '😂' }));
      expect(fn).toHaveBeenCalledWith('k1', { answer: 'text', text: '😂' });
    });
    it('no duplicate chip when the message already offers that reply', () => {
      render(<Overlay payload={{ ...base, message: { text: 'ok?', replies: ['👍', 'Not now'], pose: 'idle' } }} onAnswer={() => {}} />);
      expect(screen.getAllByRole('button', { name: '👍' })).toHaveLength(1);
    });
    it('the reply peek names who answered', () => {
      render(<Overlay payload={{ ...base, mode: 'reply', reply: { answer: 'text', text: 'yes man' } }} onAnswer={() => {}} />);
      expect(screen.getByText('Sara')).toBeTruthy();
      expect(screen.getByText(/yes man/)).toBeTruthy();
    });
    it('the reply peek offers ✏️ Reply… that messages them back', () => {
      const fn = vi.fn();
      render(<Overlay payload={{ ...base, id: 'r1', mode: 'reply', reply: { answer: 'text', text: 'yes man' } }} onAnswer={() => {}} onMessageBack={fn} />);
      fireEvent.click(screen.getByRole('button', { name: '✏️ Reply…' }));
      expect(fn).toHaveBeenCalledWith('r1');
    });
  });
});
