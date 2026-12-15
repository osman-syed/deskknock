// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Prompt } from '../../src/renderer/prompt/Prompt';

afterEach(cleanup);

const opts = { title: 'Reply to Sara', placeholder: 'Type a reply', maxLength: 80 };
const ctxOpts = { title: 'Reply to Stark', placeholder: 'x', maxLength: 80, context: { mode: 'custom' as const, peer: { name: 'Stark', characterId: 'a', statusText: 'Available' }, saved: [] } };
const setup = () => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(<Prompt options={opts} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel, input: screen.getByRole('textbox') as HTMLInputElement };
};

describe('Prompt', () => {
  it('shows title and focuses input', () => {
    const { input } = setup();
    expect(screen.getByText('Reply to Sara')).toBeTruthy();
    expect(input.placeholder).toBe('Type a reply');
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
  it('Enter submits', () => {
    const { input, onSubmit } = setup();
    fireEvent.change(input, { target: { value: 'on my way' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledWith('on my way');
  });
  it('Enter on empty input does not submit; Send button submits', () => {
    const { input, onSubmit } = setup();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'ok' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledWith('ok');
  });
  it('Enter during composition does not submit', () => {
    const { input, onSubmit } = setup();
    fireEvent.change(input, { target: { value: 'にほん' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('Esc cancels', () => {
    const { input, onCancel, onSubmit } = setup();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('Esc during composition does not cancel', () => {
    const { input, onCancel } = setup();
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
    expect(onCancel).not.toHaveBeenCalled();
  });
  it('Cancel button cancels', () => {
    const { onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('has no HTML maxLength (it counts UTF-16 units)', () => {
    const { input } = setup();
    expect(input.hasAttribute('maxlength')).toBe(false);
  });
  it('counter counts an emoji as 1', () => {
    render(<Prompt options={{ ...ctxOpts, maxLength: 100 }} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hi 👍🏽' } });
    expect(screen.getByText('4 / 100')).toBeTruthy();
  });
  it('legacy prompt counts code points and shows the note', () => {
    render(<Prompt options={{ ...ctxOpts, maxLength: 40, legacy: true, note: 'Stark needs DeskKnock 0.5 for longer messages.' }} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '👍🏽' } });
    expect(screen.getByText('2 / 40')).toBeTruthy();
    expect(screen.getByText('Stark needs DeskKnock 0.5 for longer messages.')).toBeTruthy();
  });
  it('legacy prompt stops at the code-point limit', () => {
    render(<Prompt options={{ ...ctxOpts, maxLength: 3, legacy: true }} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ab👍🏽' } });
    expect(input.value).toBe('ab');
  });
  it('pasting past the limit keeps whole emojis and stops at the limit', () => {
    render(<Prompt options={{ ...ctxOpts, maxLength: 5 }} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'abcd👨‍💻👨‍💻' } });
    expect(input.value).toBe('abcd👨‍💻');
  });
  it('does not clamp during composition; clamps on compositionend', () => {
    render(<Prompt options={{ ...ctxOpts, maxLength: 3 }} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: 'abcde' } });
    expect(input.value).toBe('abcde');
    fireEvent.compositionEnd(input);
    expect(input.value).toBe('abc');
  });
  it('shows error from onSubmit and stays open', async () => {
    const onSubmit = vi.fn(async () => 'Sara is offline');
    const onCancel = vi.fn();
    render(<Prompt options={{ title: 'Knock Sara', placeholder: 'Type a message', maxLength: 40 }} onSubmit={onSubmit} onCancel={onCancel} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input.hasAttribute('maxlength')).toBe(false);
    fireEvent.change(input, { target: { value: 'lunch?' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send' })); });
    expect(onSubmit).toHaveBeenCalledWith('lunch?');
    expect(screen.getByRole('alert').textContent).toBe('Sara is offline');
    expect(input.value).toBe('lunch?');
    expect(onCancel).not.toHaveBeenCalled();
    // Typing clears the error; a successful send (null) shows none.
    fireEvent.change(input, { target: { value: 'lunch at 1?' } });
    expect(screen.queryByRole('alert')).toBeNull();
    onSubmit.mockResolvedValueOnce(null as unknown as string);
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(onSubmit).toHaveBeenLastCalledWith('lunch at 1?');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('does not send twice while a send is pending', async () => {
    let resolve!: (v: string | null) => void;
    const onSubmit = vi.fn(() => new Promise<string | null>((r) => { resolve = r; }));
    render(<Prompt options={opts} onSubmit={onSubmit} onCancel={vi.fn()} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'hi' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => { resolve('nope'); });
    expect(screen.getByRole('alert').textContent).toBe('nope');
  });
  it('without a context: the old minimal layout (no counter, no chips)', () => {
    setup();
    expect(screen.queryByText(/\/ 80/)).toBeNull();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancel', 'Send']);
  });
});

const peer = { name: 'Stark', characterId: 'bob', statusText: 'Available' };

describe('Prompt reply mode', () => {
  const replyOpts = {
    title: 'Reply to Stark', placeholder: 'Type a reply…', maxLength: 80,
    context: { mode: 'reply' as const, peer, said: 'hahahaha', replies: ['Coming', 'Busy · 5 min', '👍', '😂'] },
  };
  it('shows who, what they said, chips and the counter; a chip calls onChip', () => {
    const onChip = vi.fn();
    const onSubmit = vi.fn();
    render(<Prompt options={replyOpts} onSubmit={onSubmit} onCancel={vi.fn()} onChip={onChip} />);
    expect(screen.getByText('Stark')).toBeTruthy();
    expect(screen.getByText('Available')).toBeTruthy();
    expect(screen.getByText('hahahaha')).toBeTruthy();
    expect(screen.getByText('Stark knocked')).toBeTruthy();
    for (const c of ['Coming', 'Busy · 5 min', '👍', '😂']) expect(screen.getAllByRole('button', { name: c }).length).toBeGreaterThan(0);
    expect(screen.getByText('0 / 80')).toBeTruthy();
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'on it' } });
    expect(screen.getByText('5 / 80')).toBeTruthy();
    fireEvent.click(document.querySelectorAll('.dk-chips button')[2]);
    expect(onChip).toHaveBeenCalledWith(2);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
    expect(screen.getByText(/to send/)).toBeTruthy();
  });
  it('a plain knock reads "is calling you"; Enter sends the typed reply without a pose', () => {
    const onSubmit = vi.fn();
    render(<Prompt options={{ ...replyOpts, context: { ...replyOpts.context, said: null } }} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByText('Stark is calling you')).toBeTruthy();
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'on my way' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledWith('on my way');
  });
  it('shows an error from onChip and stays usable', async () => {
    const onChip = vi.fn(async () => 'Stark is offline');
    render(<Prompt options={replyOpts} onSubmit={vi.fn()} onCancel={vi.fn()} onChip={onChip} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Coming' })); });
    expect(screen.getByRole('alert').textContent).toBe('Stark is offline');
  });
});

describe('Prompt custom mode', () => {
  const customOpts = {
    title: 'Knock Stark', placeholder: 'Type a message', maxLength: 40,
    context: {
      mode: 'custom' as const, peer,
      saved: [{ text: 'Hi 👋', pose: 'wave' as const }, { text: 'Coffee? ☕', pose: 'coffee' as const }],
    },
  };
  it('pose chips default to Standing; choosing Coffee then Enter submits with that pose', () => {
    const onSubmit = vi.fn();
    render(<Prompt options={customOpts} onSubmit={onSubmit} onCancel={vi.fn()} />);
    for (const l of ['Standing', 'Wave', 'Coffee', 'Yawn', 'Need help', 'Thumbs up', 'One sec']) {
      expect(screen.getByRole('radio', { name: l })).toBeTruthy();
    }
    expect(screen.getByRole('radio', { name: 'Standing' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Coffee' }));
    expect(screen.getByRole('radio', { name: 'Coffee' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Standing' }).getAttribute('aria-checked')).toBe('false');
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'lunch?' } });
    expect(screen.getByText('6 / 40')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledWith('lunch?', 'coffee');
    expect(screen.getByRole('button', { name: 'Knock' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  });
  it('the Knock button sends with the default Standing pose (idle)', () => {
    const onSubmit = vi.fn();
    render(<Prompt options={customOpts} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hey' } });
    fireEvent.click(screen.getByRole('button', { name: 'Knock' }));
    expect(onSubmit).toHaveBeenCalledWith('hey', 'idle');
  });
  it('a saved-message chip calls onChip with its index', () => {
    const onChip = vi.fn();
    const onSubmit = vi.fn();
    render(<Prompt options={customOpts} onSubmit={onSubmit} onCancel={vi.fn()} onChip={onChip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Coffee? ☕' }));
    expect(onChip).toHaveBeenCalledWith(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('Esc still cancels in custom mode', () => {
    const onCancel = vi.fn();
    render(<Prompt options={customOpts} onSubmit={vi.fn()} onCancel={onCancel} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  describe('emoji row', () => {
    const replyOpts = { title: 'r', placeholder: 'x', maxLength: 100, context: { mode: 'reply' as const, peer: { name: 'Stark', characterId: 'a', statusText: 'Available' }, said: 'hi', replies: ['Coming'] } };
    it('clicking 👍 inserts at the cursor and keeps focus', () => {
      render(<Prompt options={customOpts} onSubmit={vi.fn()} onCancel={vi.fn()} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'hello world' } });
      input.setSelectionRange(5, 5);
      fireEvent.mouseDown(screen.getByRole('button', { name: '👍' }));
      fireEvent.click(screen.getByRole('button', { name: '👍' }));
      expect(input.value).toBe('hello👍 world');
      expect(input.selectionStart).toBe(7);
      expect(document.activeElement).toBe(input);
    });
    it('emoji insert respects the limit (no insert when it would exceed)', () => {
      render(<Prompt options={{ ...customOpts, maxLength: 3 }} onSubmit={vi.fn()} onCancel={vi.fn()} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'abc' } });
      fireEvent.click(screen.getByRole('button', { name: '👍' }));
      expect(input.value).toBe('abc');
      fireEvent.change(input, { target: { value: 'ab' } });
      fireEvent.click(screen.getByRole('button', { name: '👍' }));
      expect(input.value).toBe('ab👍');
    });
    it('+ opens the grid; Esc closes the grid but not the box; Esc again cancels', () => {
      const onCancel = vi.fn();
      render(<Prompt options={customOpts} onSubmit={vi.fn()} onCancel={onCancel} />);
      fireEvent.click(screen.getByRole('button', { name: 'More emojis' }));
      expect(screen.getByText('Smileys')).toBeTruthy();
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
      expect(screen.queryByText('Smileys')).toBeNull();
      expect(onCancel).not.toHaveBeenCalled();
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
    it('the row shows in custom and reply modes', () => {
      render(<Prompt options={customOpts} onSubmit={vi.fn()} onCancel={vi.fn()} />);
      expect(screen.getByRole('button', { name: '☕' })).toBeTruthy();
      cleanup();
      render(<Prompt options={replyOpts} onSubmit={vi.fn()} onCancel={vi.fn()} />);
      expect(screen.getByRole('button', { name: '☕' })).toBeTruthy();
    });
    it('Send during an open composition submits clamped text', () => {
      const onSubmit = vi.fn();
      render(<Prompt options={{ ...replyOpts, maxLength: 3 }} onSubmit={onSubmit} onCancel={vi.fn()} />);
      const input = screen.getByRole('textbox');
      fireEvent.compositionStart(input);
      fireEvent.change(input, { target: { value: 'abcdef' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      expect(onSubmit).toHaveBeenCalledWith('abc');
    });
  });
});
