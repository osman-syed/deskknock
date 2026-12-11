// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Prompt } from '../../src/renderer/prompt/Prompt';

afterEach(cleanup);

const opts = { title: 'Reply to Sara', placeholder: 'Type a reply', maxLength: 80 };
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
  it('maxLength 80', () => {
    const { input } = setup();
    expect(input.maxLength).toBe(80);
  });
  it('shows error from onSubmit and stays open', async () => {
    const onSubmit = vi.fn(async () => 'Sara is offline');
    const onCancel = vi.fn();
    render(<Prompt options={{ title: 'Knock Sara', placeholder: 'Type a message', maxLength: 40 }} onSubmit={onSubmit} onCancel={onCancel} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(input.maxLength).toBe(40);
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
});
