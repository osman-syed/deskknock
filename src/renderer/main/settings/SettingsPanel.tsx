import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { version } from '../../../../package.json';
import type { AppState } from '../../../core/appState';
import type { DeskKnockApi } from '../App';
import { draftStatus, messagesValid, portValid, seedDraft, type Draft } from './draft';
import { ProfileSection } from './ProfileSection';
import { MessagesSection } from './MessagesSection';
import { NotificationsSection } from './NotificationsSection';
import { NetworkSection } from './NetworkSection';
import { useSettingsCss } from './settings.css';

export type SettingsApi = Pick<DeskKnockApi, 'saveSettings' | 'setPaused' | 'setAutostart' | 'chooseCharacter'>;

type Section = 'Profile' | 'Messages' | 'Notifications' | 'Network';
const SECTIONS: { id: Section; icon: string }[] = [
  { id: 'Profile', icon: '👤' }, { id: 'Messages', icon: '💬' }, { id: 'Notifications', icon: '🔔' }, { id: 'Network', icon: '🌐' },
];

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Settings as a modal sheet over the floor. Works on a draft seeded when it opens:
 * Save applies it (settings, then pause / autostart only if changed); Cancel, ✕ and Esc discard it and send nothing.
 */
export function SettingsPanel(props: { state: AppState; api: SettingsApi; onClose(): void }): JSX.Element {
  useSettingsCss();
  const { state, api, onClose } = props;
  const [seed] = useState(() => seedDraft(state, Date.now()));
  const [draft, setDraft] = useState<Draft>(seed);
  const [section, setSection] = useState<Section>('Profile');
  const set = (patch: Partial<Draft>): void => setDraft((d) => ({ ...d, ...patch }));
  const sheet = useRef<HTMLDivElement>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); onCloseRef.current(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);

  // Keep Tab inside the sheet while it is open.
  const trapTab = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Tab' || !sheet.current) return;
    const items = Array.from(sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet.current)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  };

  const badMessages = !messagesValid(draft.messages);
  const badPort = !portValid(draft.port);

  const save = (): void => {
    if (badMessages || badPort) return;
    const cur = state.settings;
    api.saveSettings({
      ...cur,
      name: draft.name.trim(),
      muted: !draft.chime,
      port: Number(draft.port),
      manualPeers: draft.manual.split('\n').map((l) => l.trim()).filter(Boolean),
      messages: draft.messages.map((m) => ({ pose: m.pose, text: m.text.trim(), replies: m.replies.map((r) => r.trim()).filter(Boolean) })),
      characterId: draft.characterId ?? cur.characterId,
      myStatus: draftStatus(draft, Date.now()),
    });
    // Compared with the seed, not live state: a pause toggled from the tray meanwhile is not undone.
    if (draft.paused !== seed.paused) api.setPaused(draft.paused);
    if (state.autostart.available && draft.autostart !== seed.autostart) api.setAutostart(draft.autostart);
    onClose();
  };

  const bad: Partial<Record<Section, boolean>> = { Messages: badMessages, Network: badPort };

  return (
    <div className="dk-s-dim">
      <div
        className="dk-s-sheet" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1}
        ref={sheet} onKeyDown={trapTab}
      >
        <nav className="dk-s-nav" aria-label="Settings sections">
          <h2>Settings</h2>
          {SECTIONS.map((s) => (
            <button key={s.id} aria-current={section === s.id ? 'page' : undefined} onClick={() => setSection(s.id)}>
              <span aria-hidden>{s.icon}</span>{s.id}
              {bad[s.id] && <span className="dk-s-bad" title="Needs a fix before saving" aria-hidden />}
            </button>
          ))}
          <div className="dk-s-ver">DeskKnock {version}</div>
        </nav>
        <div className="dk-s-main">
          <div className="dk-s-head">
            <h3>{section}</h3>
            <button className="dk-s-x" aria-label="Close settings" title="Close (Esc)" onClick={onClose}>✕</button>
          </div>
          <div className="dk-s-body">
            {section === 'Profile' && (
              <ProfileSection
                draft={draft} set={set} currentCharacterId={state.settings.characterId} cast={state.cast}
                onChooseCharacter={() => api.chooseCharacter()}
              />
            )}
            {section === 'Messages' && <MessagesSection messages={draft.messages} onChange={(messages) => set({ messages })} />}
            {section === 'Notifications' && <NotificationsSection draft={draft} set={set} autostartAvailable={state.autostart.available} />}
            {section === 'Network' && <NetworkSection draft={draft} set={set} relay={state.relay} />}
          </div>
          <div className="dk-s-foot">
            <button className="dk-s-btn dk-s-ghost" onClick={onClose}>Cancel</button>
            <button className="dk-s-btn dk-s-dark" onClick={save} disabled={badMessages || badPort}>Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}
