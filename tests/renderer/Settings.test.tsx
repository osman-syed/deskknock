// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Settings } from '../../src/renderer/main/Settings';
import type { Settings as SettingsT } from '../../src/core/store';
import type { KnockMessage } from '../../src/core/messages';

afterEach(cleanup);

const mkSettings = (messages: KnockMessage[]): SettingsT =>
  ({ peerId: 'me', name: 'Me', muted: false, paused: false, port: 47321, manualPeers: [], messages });

const setup = (messages: KnockMessage[]) => {
  const onSave = vi.fn();
  render(<Settings settings={mkSettings(messages)} onSave={onSave} onClose={vi.fn()} onEditCharacter={vi.fn()} />);
  return onSave;
};

describe('Settings: My messages', () => {
  it('shows fixed Just knock and adds a message', () => {
    setup([{ text: 'Hi', replies: ['Yo'] }]);
    expect(screen.getByText('Just knock')).toBeTruthy();
    expect(screen.getAllByLabelText('Message text')).toHaveLength(1);
    fireEvent.click(screen.getByText('Add message'));
    expect(screen.getAllByLabelText('Message text')).toHaveLength(2);
  });

  it('add disabled at 10', () => {
    setup(Array.from({ length: 10 }, (_, i) => ({ text: `m${i}`, replies: ['ok'] })));
    expect((screen.getByText('Add message') as HTMLButtonElement).disabled).toBe(true);
  });

  it('removing last reply disabled', () => {
    setup([{ text: 'Hi', replies: ['Yo'] }]);
    expect((screen.getByLabelText('Remove reply') as HTMLButtonElement).disabled).toBe(true);
  });

  it('save sends messages', () => {
    const onSave = setup([{ text: 'Hi', replies: ['Yo'] }]);
    fireEvent.change(screen.getByLabelText('Message text'), { target: { value: 'Lunch?' } });
    fireEvent.click(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'Lunch?', replies: ['Yo'] }]);
  });

  it('delete and move work', () => {
    const onSave = setup([{ text: 'A', replies: ['a'] }, { text: 'B', replies: ['b'] }]);
    fireEvent.click(screen.getAllByLabelText('Move down')[0]);
    fireEvent.click(screen.getAllByLabelText('Delete message')[0]);
    fireEvent.click(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'A', replies: ['a'] }]);
  });
});
