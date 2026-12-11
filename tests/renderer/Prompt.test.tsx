// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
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
  it('Cancel button cancels', () => {
    const { onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('maxLength 80', () => {
    const { input } = setup();
    expect(input.maxLength).toBe(80);
  });
});
