// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Picker } from '../../src/renderer/picker/Picker';

afterEach(cleanup);

const CAST = [{ id: 'c01', label: 'Navy hoodie' }, { id: 'c02', label: 'Green scarf' }];
const api = () => ({
  load: vi.fn().mockResolvedValue({ cast: CAST, characterId: 'c01' }),
  save: vi.fn().mockResolvedValue(undefined),
});

async function setup(a = api()) {
  const r = render(<Picker api={a} />);
  await act(async () => {});
  return { a, ...r };
}

describe('Picker', () => {
  it('shows one button per cast entry with its idle frame; the current one is pressed', async () => {
    const { container } = await setup();
    const one = screen.getByRole('button', { name: 'Navy hoodie' });
    const two = screen.getByRole('button', { name: 'Green scarf' });
    expect(one.getAttribute('aria-pressed')).toBe('true');
    expect(two.getAttribute('aria-pressed')).toBe('false');
    const frames = [...container.querySelectorAll('img[data-frame]')];
    expect(frames.map((f) => f.getAttribute('src'))).toEqual([
      'dkchar://cast/c01/idle.webp', 'dkchar://cast/c02/idle.webp',
    ]);
  });
  it('Save is disabled until the selection changes', async () => {
    const { a } = await setup();
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Navy hoodie' }));
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(a.save).not.toHaveBeenCalled();
  });
  it('clicking another character then Save calls save with its id', async () => {
    const { a } = await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Green scarf' }));
    expect(screen.getByRole('button', { name: 'Green scarf' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Navy hoodie' }).getAttribute('aria-pressed')).toBe('false');
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    await act(async () => { fireEvent.click(save); });
    expect(a.save).toHaveBeenCalledWith('c02');
  });
  it('shows an error when saving fails', async () => {
    const a = api();
    a.save.mockRejectedValue(new Error('nope'));
    await setup(a);
    fireEvent.click(screen.getByRole('button', { name: 'Green scarf' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })); });
    expect(screen.getByRole('alert').textContent).toMatch(/Could not save/);
  });
  it('deselected card gets a transparent border back, with no React style warning', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await setup();
      const one = screen.getByRole('button', { name: 'Navy hoodie' });
      const two = screen.getByRole('button', { name: 'Green scarf' });
      expect(one.style.borderColor).toBe('rgb(59, 111, 224)');
      fireEvent.click(two);
      expect(two.style.borderColor).toBe('rgb(59, 111, 224)');
      expect(one.style.borderColor).toBe('transparent');
      expect(one.style.borderStyle).toBe('solid');
      expect(err.mock.calls.flat().join(' ')).not.toMatch(/Removing a style property during rerender/);
    } finally { err.mockRestore(); }
  });
});
