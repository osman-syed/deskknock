// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Settings } from '../../src/renderer/main/Settings';
import type { Settings as SettingsT } from '../../src/core/store';
import type { KnockMessage } from '../../src/core/messages';

afterEach(cleanup);

const mkSettings = (messages: KnockMessage[]): SettingsT =>
  ({ peerId: 'me', name: 'Me', muted: false, paused: false, port: 47321, manualPeers: [], messages, characterId: 'c01', myStatus: { kind: 'available' } });

const setup = (messages: KnockMessage[]) => {
  const onSave = vi.fn();
  render(<Settings settings={mkSettings(messages)} onSave={onSave} onClose={vi.fn()} onChooseCharacter={vi.fn()} />);
  return onSave;
};

describe('Settings: My messages', () => {
  it('shows fixed Just knock and adds a message', () => {
    setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    expect(screen.getByText('Just knock')).toBeTruthy();
    expect(screen.getAllByLabelText('Message text')).toHaveLength(1);
    fireEvent.click(screen.getByText('Add message'));
    expect(screen.getAllByLabelText('Message text')).toHaveLength(2);
  });

  it('add disabled at 10', () => {
    setup(Array.from({ length: 10 }, (_, i) => ({ text: `m${i}`, replies: ['ok'], pose: 'idle' })));
    expect((screen.getByText('Add message') as HTMLButtonElement).disabled).toBe(true);
  });

  it('removing last reply disabled', () => {
    setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    expect((screen.getByLabelText('Remove reply') as HTMLButtonElement).disabled).toBe(true);
  });

  it('save sends messages', () => {
    const onSave = setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    fireEvent.change(screen.getByLabelText('Message text'), { target: { value: 'Lunch?' } });
    fireEvent.click(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'Lunch?', replies: ['Yo'], pose: 'idle' }]);
  });

  it('delete and move work', () => {
    const onSave = setup([{ text: 'A', replies: ['a'], pose: 'idle' }, { text: 'B', replies: ['b'], pose: 'idle' }]);
    fireEvent.click(screen.getAllByLabelText('Move down')[0]);
    fireEvent.click(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'B', replies: ['b'], pose: 'idle' }, { text: 'A', replies: ['a'], pose: 'idle' }]);
  });

  it('delete removes a message', () => {
    const onSave = setup([{ text: 'A', replies: ['a'], pose: 'idle' }, { text: 'B', replies: ['b'], pose: 'idle' }]);
    fireEvent.click(screen.getAllByLabelText('Delete message')[1]);
    fireEvent.click(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'A', replies: ['a'], pose: 'idle' }]);
  });

  it('message without reply disables Save and shows hint', () => {
    const onSave = setup([]);
    fireEvent.click(screen.getByText('Add message'));
    fireEvent.change(screen.getByLabelText('Message text'), { target: { value: 'Lunch?' } });
    const save = screen.getByText('Save') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.getByText('Each message needs text and at least one reply')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Sure' } });
    expect(save.disabled).toBe(false);
    expect(screen.queryByText('Each message needs text and at least one reply')).toBeNull();
    fireEvent.click(save);
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'Lunch?', replies: ['Sure'], pose: 'idle' }]);
  });

  it('pose dropdown shows starter poses, saves a change, and new messages default to idle', () => {
    const onSave = setup([
      { text: 'Hi 👋', replies: ['Yo'], pose: 'wave' },
      { text: 'Coffee? ☕', replies: ['Yes'], pose: 'coffee' },
    ]);
    const first = screen.getByLabelText('Pose for message 1') as HTMLSelectElement;
    expect(first.value).toBe('wave');
    expect(Array.from(first.options).map((o) => o.text)).toEqual(
      ['Standing', 'Wave', 'Coffee', 'Yawn', 'Need help', 'Thumbs up', 'One sec']);
    fireEvent.change(screen.getByLabelText('Pose for message 2'), { target: { value: 'yawn' } });
    fireEvent.click(screen.getByText('Add message'));
    expect((screen.getByLabelText('Pose for message 3') as HTMLSelectElement).value).toBe('idle');
    fireEvent.change(screen.getAllByLabelText('Message text')[2], { target: { value: 'x' } });
    fireEvent.change(screen.getAllByLabelText('Reply')[2], { target: { value: 'y' } });
    fireEvent.click(screen.getByText('Save'));
    const saved = onSave.mock.calls[0][0].messages;
    expect(saved[1].pose).toBe('yawn');
    expect(saved[2].pose).toBe('idle');
  });
});
