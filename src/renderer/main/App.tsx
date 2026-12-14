import { useEffect, useState } from 'react';
import { relayLabel, type AppState } from '../../core/appState';
import type { Settings as SettingsT } from '../../core/store';
import type { KnockMessage } from '../../core/messages';
import type { MyStatus } from '../../core/status';
import { PeerRow } from './PeerRow';
import { Settings } from './Settings';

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
  const [state, setState] = useState<AppState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => { window.deskknock.onState(setState); }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const relayText = state ? relayLabel(state.relay) : null;
  const peers = (state?.peers ?? [])
    .filter((p) => p.peerId !== state?.settings.peerId)
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <h1 style={styles.title}>DeskKnock</h1>
        {relayText && (
          <span style={state?.relay === 'connected' ? styles.relayOk : styles.relayDown}>{relayText}</span>
        )}
        {state?.updateAvailable && (
          <span style={styles.update} title={`Version ${state.updateAvailable} is on the network`}>
            Update available
          </span>
        )}
        <button className="dk-pill" onClick={() => setShowSettings((v) => !v)} disabled={!state}>Settings</button>
      </header>
      {state?.networkError && (
        <div role="alert" style={styles.error}>{state.networkError}</div>
      )}
      {state && showSettings && (
        <Settings settings={state.settings} onSave={(s) => window.deskknock.saveSettings(s)} onClose={() => setShowSettings(false)} onChooseCharacter={() => window.deskknock.chooseCharacter()} />
      )}
      {!state ? (
        <p style={styles.empty}>Starting…</p>
      ) : peers.length === 0 ? (
        <p style={styles.empty}>No teammates yet. They appear here when DeskKnock runs on the same network.</p>
      ) : (
        <ul style={styles.list}>
          {peers.map((p) => (
            <PeerRow
              key={p.peerId}
              peer={p}
              view={state.outgoing[p.peerId] ?? { kind: 'idle', canKnock: p.online }}
              now={now}
              messages={state.settings.messages}
              onKnock={(id, m) => (m ? window.deskknock.knock(id, m) : window.deskknock.knock(id))}
              onCustom={(id) => window.deskknock.custom(id)}
              onCancel={(id) => window.deskknock.cancel(id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

const styles = {
  app: { minHeight: '100vh' },
  header: { display: 'flex', alignItems: 'center', gap: 12, padding: '16px 20px', borderBottom: '1px solid #ecebe8', background: '#fff' },
  title: { fontSize: 20, margin: 0, flex: 1, fontWeight: 800, letterSpacing: 0.2 },
  update: { background: '#fff4cc', color: '#7a5b00', borderRadius: 999, padding: '4px 11px', fontSize: 12, fontWeight: 600 },
  relayOk: { background: '#e8f6ec', color: '#23753f', borderRadius: 999, padding: '4px 11px', fontSize: 12, fontWeight: 600 },
  relayDown: { background: '#fde2e1', color: '#8a1c14', borderRadius: 999, padding: '4px 11px', fontSize: 12, fontWeight: 600 },
  error: { background: '#fde2e1', color: '#8a1c14', padding: '10px 20px', borderBottom: '1px solid #f3b7b3' },
  list: { listStyle: 'none', margin: 0, padding: '6px 0' },
  empty: { padding: 20, color: '#7a7f8c' },
} as const;
