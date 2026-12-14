import { useEffect, useState } from 'react';
import type { AppState } from '../../core/appState';
import type { Settings as SettingsT } from '../../core/store';
import type { KnockMessage } from '../../core/messages';
import { AVAILABLE, type MyStatus } from '../../core/status';
import { Settings } from './Settings';
import { TopBar } from './TopBar';
import { OfficeFloor, type FloorFilter } from './OfficeFloor';
import { useFloorCss } from './floor.css';

export interface DeskKnockApi {
  onState(cb: (s: AppState) => void): void;
  knock(peerId: string, message?: KnockMessage): void;
  custom(peerId: string): void;
  cancel(peerId: string): void;
  saveSettings(s: SettingsT): void;
  chooseCharacter(): void;
  setMyStatus(s: MyStatus): void;
  setPaused(paused: boolean): void;
  setAutostart(enabled: boolean): void;
}

declare global {
  interface Window { deskknock: DeskKnockApi }
}

export function App(): JSX.Element {
  useFloorCss();
  const [state, setState] = useState<AppState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [showSettings, setShowSettings] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FloorFilter>('all');

  useEffect(() => { window.deskknock.onState(setState); }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const peers = (state?.peers ?? []).filter((p) => p.peerId !== state?.settings.peerId);
  const api = window.deskknock;

  return (
    <div className="dk-app">
      <TopBar
        name={state?.settings.name ?? ''} characterId={state?.settings.characterId ?? ''}
        myStatus={state?.settings.myStatus ?? AVAILABLE} now={now}
        query={query} onQuery={setQuery} filter={filter} onFilter={setFilter}
        total={peers.length} online={peers.filter((p) => p.online).length}
        relay={state?.relay ?? 'off'} updateAvailable={state?.updateAvailable ?? null}
        onSettings={() => setShowSettings((v) => !v)} settingsDisabled={!state}
        onSetStatus={(s) => api.setMyStatus(s)}
      />
      {state?.networkError && (
        <div role="alert" className="dk-error">{state.networkError}</div>
      )}
      {state && showSettings && (
        <div className="dk-settings-wrap">
          <Settings settings={state.settings} onSave={(s) => api.saveSettings(s)} onClose={() => setShowSettings(false)} onChooseCharacter={() => api.chooseCharacter()} />
        </div>
      )}
      {!state ? (
        <main className="dk-floor"><p className="dk-empty">Starting…</p></main>
      ) : (
        <OfficeFloor
          peers={peers} outgoing={state.outgoing} now={now} messages={state.settings.messages}
          query={query} filter={filter}
          onKnock={(id, m) => (m ? api.knock(id, m) : api.knock(id))}
          onCustom={(id) => api.custom(id)}
          onCancel={(id) => api.cancel(id)}
        />
      )}
    </div>
  );
}
