// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { SettingsPanel, type SettingsApi } from '../../src/renderer/main/settings/SettingsPanel';
import type { AppState } from '../../src/core/appState';
import type { Settings as SettingsT } from '../../src/core/store';
import type { KnockMessage } from '../../src/core/messages';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mkSettings = (messages: KnockMessage[] = []): SettingsT =>
  ({ peerId: 'me', name: 'Me', muted: false, paused: false, port: 47321, manualPeers: [], messages, characterId: 'c01', myStatus: { kind: 'available' } });

const mkState = (over: Partial<AppState> = {}): AppState => ({
  peers: [], outgoing: {}, updateAvailable: null, networkError: null, relay: 'off',
  settings: mkSettings(),
  cast: ['c01', 'c02', 'c03', 'c04', 'c05', 'c06', 'c07', 'c08'].map((id) => ({ id, label: id })),
  autostart: { available: true, enabled: true },
  ...over,
});

const mkApi = (): { [K in keyof SettingsApi]: ReturnType<typeof vi.fn> } =>
  ({ saveSettings: vi.fn(), setPaused: vi.fn(), setAutostart: vi.fn(), chooseCharacter: vi.fn() });

const open = (state: AppState = mkState()) => {
  const api = mkApi();
  const onClose = vi.fn();
  render(<SettingsPanel state={state} api={api} onClose={onClose} />);
  return { api, onClose };
};

const go = (section: string): void => {
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: section }));
};
const save = (): void => { fireEvent.click(screen.getByRole('button', { name: 'Save' })); };

describe('SettingsPanel: shell', () => {
  it('nav shows the four sections and switches the heading', () => {
    open();
    const nav = screen.getByRole('navigation');
    expect(within(nav).getAllByRole('button').map((b) => b.textContent?.replace(/^\W+/u, '').trim()))
      .toEqual(['Profile', 'Messages', 'Notifications', 'Network']);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Profile');
    for (const s of ['Messages', 'Notifications', 'Network', 'Profile']) {
      go(s);
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(s);
    }
  });

  it('shows the app version in the nav', () => {
    open();
    expect(within(screen.getByRole('navigation')).getByText(/^DeskKnock \d+\.\d+\.\d+/)).toBeTruthy();
  });

  it('cancel sends nothing', () => {
    const { api, onClose } = open();
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Someone else' } });
    go('Notifications');
    fireEvent.click(screen.getByRole('switch', { name: /Pause knocks/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled();
  });

  it('Esc discards like Cancel', () => {
    const { api, onClose } = open();
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Someone else' } });
    go('Notifications');
    fireEvent.click(screen.getByRole('switch', { name: /Pause knocks/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled();
  });

  it('the close button discards like Cancel', () => {
    const { api, onClose } = open();
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled();
  });

  it('save with no changes sends the settings only, then closes', () => {
    const { api, onClose } = open();
    save();
    expect(api.saveSettings).toHaveBeenCalledTimes(1);
    expect(api.saveSettings.mock.calls[0][0]).toEqual(mkSettings());
    expect(api.setPaused).not.toHaveBeenCalled();
    expect(api.setAutostart).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the draft is seeded on open and not reset by later state pushes', () => {
    const api = mkApi();
    const { rerender } = render(<SettingsPanel state={mkState()} api={api} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Draft' } });
    rerender(<SettingsPanel state={mkState({ settings: { ...mkSettings(), name: 'Pushed' } })} api={api} onClose={vi.fn()} />);
    expect((screen.getByLabelText('Display name') as HTMLInputElement).value).toBe('Draft');
  });
});

describe('SettingsPanel: Profile', () => {
  it('saves a trimmed display name', () => {
    const { api } = open();
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: '  Osman ' } });
    save();
    expect(api.saveSettings.mock.calls[0][0].name).toBe('Osman');
  });

  it('Busy + 30 min sends myStatus with until now+30 min', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { api } = open();
    fireEvent.click(screen.getByRole('radio', { name: 'Busy' }));
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '30' } });
    save();
    expect(api.saveSettings.mock.calls[0][0].myStatus).toEqual({ kind: 'busy', until: 1_000_000 + 1_800_000 });
  });

  it('a status until I change it has no until; Available disables Until', () => {
    const { api } = open();
    expect((screen.getByLabelText('Until') as HTMLSelectElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'In a meeting' }));
    expect((screen.getByLabelText('Until') as HTMLSelectElement).disabled).toBe(false);
    save();
    expect(api.saveSettings.mock.calls[0][0].myStatus).toEqual({ kind: 'meeting' });
  });

  it('keeps an existing end time unless changed', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const until = 5_000_000;
    const { api } = open(mkState({ settings: { ...mkSettings(), myStatus: { kind: 'away', until } } }));
    expect((screen.getByRole('radio', { name: 'Away' }) as HTMLElement).getAttribute('aria-checked')).toBe('true');
    save();
    expect(api.saveSettings.mock.calls[0][0].myStatus).toEqual({ kind: 'away', until });
  });

  it('an expired status opens as Available', () => {
    vi.spyOn(Date, 'now').mockReturnValue(10_000);
    open(mkState({ settings: { ...mkSettings(), myStatus: { kind: 'busy', until: 5_000 } } }));
    expect(screen.getByRole('radio', { name: 'Available' }).getAttribute('aria-checked')).toBe('true');
  });

  it('quick picks show up to 6 faces, current first', () => {
    open(mkState({ settings: { ...mkSettings(), characterId: 'c04' } }));
    const picks = within(screen.getByRole('group', { name: 'Quick pick character' })).getAllByRole('button');
    expect(picks.map((b) => b.getAttribute('aria-label'))).toEqual(['c04', 'c01', 'c02', 'c03', 'c05', 'c06']);
    expect(picks[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('a quick-pick face click, then Save, sends characterId', () => {
    const { api } = open();
    fireEvent.click(screen.getByRole('button', { name: 'c03' }));
    expect(screen.getByRole('button', { name: 'c03' }).getAttribute('aria-pressed')).toBe('true');
    save();
    expect(api.saveSettings.mock.calls[0][0].characterId).toBe('c03');
  });

  it('a character chosen in the picker while open is not undone by Save', () => {
    const api = mkApi();
    const { rerender } = render(<SettingsPanel state={mkState()} api={api} onClose={vi.fn()} />);
    rerender(<SettingsPanel state={mkState({ settings: { ...mkSettings(), characterId: 'c07' } })} api={api} onClose={vi.fn()} />);
    save();
    expect(api.saveSettings.mock.calls[0][0].characterId).toBe('c07');
  });

  it('See all characters opens the picker', () => {
    const { api } = open();
    fireEvent.click(screen.getByRole('button', { name: 'See all characters →' }));
    expect(api.chooseCharacter).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsPanel: Notifications', () => {
  it('toggling Chime off, then Save, sends muted:true', () => {
    const { api } = open();
    go('Notifications');
    const chime = screen.getByRole('switch', { name: /Chime/ });
    expect(chime.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(chime);
    expect(chime.getAttribute('aria-checked')).toBe('false');
    save();
    expect(api.saveSettings.mock.calls[0][0].muted).toBe(true);
  });

  it('toggling Pause on, then Save, calls setPaused(true)', () => {
    const { api } = open();
    go('Notifications');
    fireEvent.click(screen.getByRole('switch', { name: /Pause knocks/ }));
    save();
    expect(api.setPaused).toHaveBeenCalledWith(true);
    expect(api.saveSettings).toHaveBeenCalledTimes(1);
  });

  it('toggling Start with my computer off, then Save, calls setAutostart(false)', () => {
    const { api } = open();
    go('Notifications');
    fireEvent.click(screen.getByRole('switch', { name: /Start with my computer/ }));
    save();
    expect(api.setAutostart).toHaveBeenCalledWith(false);
  });

  it('the autostart switch is absent when autostart is not available', () => {
    open(mkState({ autostart: { available: false, enabled: false } }));
    go('Notifications');
    expect(screen.getByRole('switch', { name: /Chime/ })).toBeTruthy();
    expect(screen.queryByRole('switch', { name: /Start with my computer/ })).toBeNull();
  });
});

describe('SettingsPanel: Network', () => {
  it('shows the relay status line', () => {
    open(mkState({ relay: 'connected' }));
    go('Network');
    expect(screen.getByText(/Connected/)).toBeTruthy();
  });

  it('saves port and manual peers', () => {
    const { api } = open();
    go('Network');
    fireEvent.change(screen.getByLabelText('Port'), { target: { value: '47400' } });
    fireEvent.change(screen.getByLabelText(/Manual peers/), { target: { value: ' 10.0.0.2 \n\n10.0.0.3:47321' } });
    save();
    expect(api.saveSettings.mock.calls[0][0]).toMatchObject({ port: 47400, manualPeers: ['10.0.0.2', '10.0.0.3:47321'] });
  });

  it('an invalid port disables Save and shows the hint', () => {
    open();
    go('Network');
    fireEvent.change(screen.getByLabelText('Port'), { target: { value: '70000' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Enter a port between 1 and 65535.')).toBeTruthy();
  });
});

// Ported from the old Settings.test.tsx ("Settings: My messages").
describe('SettingsPanel: Messages', () => {
  const setup = (messages: KnockMessage[]) => {
    const { api } = open(mkState({ settings: mkSettings(messages) }));
    go('Messages');
    return api.saveSettings;
  };
  const addMessage = (): HTMLButtonElement => screen.getByRole('button', { name: 'Add message' }) as HTMLButtonElement;

  it('shows fixed Just knock and adds a message', () => {
    setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    expect(screen.getByText('Just knock')).toBeTruthy();
    expect(screen.getAllByLabelText('Message text')).toHaveLength(1);
    fireEvent.click(addMessage());
    expect(screen.getAllByLabelText('Message text')).toHaveLength(2);
  });

  it('add disabled at 10', () => {
    setup(Array.from({ length: 10 }, (_, i) => ({ text: `m${i}`, replies: ['ok'], pose: 'idle' as const })));
    expect(addMessage().disabled).toBe(true);
  });

  it('removing last reply disabled', () => {
    setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    expect((screen.getByLabelText('Remove reply') as HTMLButtonElement).disabled).toBe(true);
  });

  it('message field accepts 100 characters and counts emojis as 1', () => {
    setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    const f = screen.getByLabelText('Message text') as HTMLInputElement;
    expect(f.hasAttribute('maxlength')).toBe(false);
    fireEvent.change(f, { target: { value: '👍🏽'.repeat(100) } });
    expect(f.value).toBe('👍🏽'.repeat(100));
    fireEvent.change(f, { target: { value: '👍🏽'.repeat(101) } });
    expect(f.value).toBe('👍🏽'.repeat(100));
  });

  it('😊 beside a message opens the emoji row; picking inserts at the cursor of that message', () => {
    setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }, { text: 'Lunch?', replies: ['Yo'], pose: 'idle' }]);
    expect(screen.queryByRole('button', { name: '👍' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji to message 2' }));
    const f = screen.getAllByLabelText('Message text')[1] as HTMLInputElement;
    f.focus();
    f.setSelectionRange(5, 5);
    fireEvent.click(screen.getByRole('button', { name: '👍' }));
    expect(f.value).toBe('Lunch👍?');
    expect((screen.getAllByLabelText('Message text')[0] as HTMLInputElement).value).toBe('Hi');
    expect(document.activeElement).toBe(f);
    expect(f.selectionStart).toBe(7);
    // a pick past the limit inserts nothing
    fireEvent.change(f, { target: { value: 'x'.repeat(100) } });
    f.setSelectionRange(100, 100);
    fireEvent.click(screen.getByRole('button', { name: '👍' }));
    expect(f.value).toBe('x'.repeat(100));
    f.setSelectionRange(3, 3);
    fireEvent.change(f, { target: { value: 'abc' } });
    expect(f.selectionStart).toBe(3);
  });

  it('only one popover is open at a time; Esc or a click outside closes it', () => {
    const { onClose } = open(mkState({ settings: mkSettings([{ text: 'A', replies: ['Y'], pose: 'idle' }, { text: 'B', replies: ['Y'], pose: 'idle' }]) }));
    go('Messages');
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji to message 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji to message 2' }));
    expect(screen.getAllByRole('button', { name: '👍' })).toHaveLength(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: '👍' })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji to message 1' }));
    fireEvent.mouseDown(screen.getByRole('heading', { level: 3 }));
    expect(screen.queryByRole('button', { name: '👍' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('deleting a message closes the emoji popover', () => {
    setup([{ text: 'A', replies: ['a'], pose: 'idle' }, { text: 'B', replies: ['b'], pose: 'idle' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji to message 2' }));
    expect(screen.getAllByRole('button', { name: '👍' })).toHaveLength(1);
    fireEvent.click(screen.getAllByLabelText('Delete message')[0]);
    expect(screen.queryByRole('button', { name: '👍' })).toBeNull();
  });

  it('Esc during IME composition does not close the emoji popover', () => {
    const { onClose } = open(mkState({ settings: mkSettings([{ text: 'A', replies: ['Y'], pose: 'idle' }]) }));
    go('Messages');
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji to message 1' }));
    fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
    fireEvent.keyDown(document, { key: 'Escape', keyCode: 229 });
    expect(screen.getAllByRole('button', { name: '👍' })).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('save sends messages', () => {
    const onSave = setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    fireEvent.change(screen.getByLabelText('Message text'), { target: { value: 'Lunch?' } });
    save();
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'Lunch?', replies: ['Yo'], pose: 'idle' }]);
  });

  it('delete and move work', () => {
    const onSave = setup([{ text: 'A', replies: ['a'], pose: 'idle' }, { text: 'B', replies: ['b'], pose: 'idle' }]);
    fireEvent.click(screen.getAllByLabelText('Move down')[0]);
    save();
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'B', replies: ['b'], pose: 'idle' }, { text: 'A', replies: ['a'], pose: 'idle' }]);
  });

  it('delete removes a message', () => {
    const onSave = setup([{ text: 'A', replies: ['a'], pose: 'idle' }, { text: 'B', replies: ['b'], pose: 'idle' }]);
    fireEvent.click(screen.getAllByLabelText('Delete message')[1]);
    save();
    expect(onSave.mock.calls[0][0].messages).toEqual([{ text: 'A', replies: ['a'], pose: 'idle' }]);
  });

  it('message without reply disables Save and shows hint', () => {
    const onSave = setup([]);
    fireEvent.click(addMessage());
    fireEvent.change(screen.getByLabelText('Message text'), { target: { value: 'Lunch?' } });
    const saveBtn = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    expect(screen.getByText('Each message needs text and at least one reply')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Sure' } });
    expect(saveBtn.disabled).toBe(false);
    expect(screen.queryByText('Each message needs text and at least one reply')).toBeNull();
    fireEvent.click(saveBtn);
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
    fireEvent.click(addMessage());
    expect((screen.getByLabelText('Pose for message 3') as HTMLSelectElement).value).toBe('idle');
    fireEvent.change(screen.getAllByLabelText('Message text')[2], { target: { value: 'x' } });
    fireEvent.change(screen.getAllByLabelText('Reply')[2], { target: { value: 'y' } });
    save();
    const saved = onSave.mock.calls[0][0].messages;
    expect(saved[1].pose).toBe('yawn');
    expect(saved[2].pose).toBe('idle');
  });

  it('adds a reply chip, limited to the max replies', () => {
    const onSave = setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Add reply' }));
    fireEvent.change(screen.getAllByLabelText('Reply')[1], { target: { value: 'Later' } });
    save();
    expect(onSave.mock.calls[0][0].messages[0].replies).toEqual(['Yo', 'Later']);
  });

  it('message edits survive switching sections', () => {
    const onSave = setup([{ text: 'Hi', replies: ['Yo'], pose: 'idle' }]);
    fireEvent.change(screen.getByLabelText('Message text'), { target: { value: 'Tea?' } });
    go('Profile');
    go('Messages');
    expect((screen.getByLabelText('Message text') as HTMLInputElement).value).toBe('Tea?');
    save();
    expect(onSave.mock.calls[0][0].messages[0].text).toBe('Tea?');
  });
});
