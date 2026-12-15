import type { AppState } from '../../../core/appState';
import { portValid, type Draft, type SetDraft } from './draft';

const RELAY: Record<AppState['relay'], { text: string; color: string }> = {
  connected: { text: '● Connected: works across offices and Wi-Fi', color: '#1f7a45' },
  connecting: { text: '● Connecting…', color: '#b26a00' },
  unreachable: { text: '● Unreachable: same-network teammates only', color: '#c0262b' },
  off: { text: 'Off: same-network teammates only', color: '#8a909c' },
};

/** Relay status line, port (applies after restart) and manual peers. */
export function NetworkSection(props: { draft: Draft; set: SetDraft; relay: AppState['relay'] }): JSX.Element {
  const { draft, set } = props;
  const relay = RELAY[props.relay];
  const ok = portValid(draft.port);
  return (
    <>
      <div className="dk-s-card">
        <div className="dk-s-tog" style={{ padding: 0 }}>
          <div>Team relay<small className="dk-s-relay" style={{ color: relay.color }}>{relay.text}</small></div>
        </div>
      </div>
      <div className="dk-s-card">
        <label>
          <span className="dk-s-lbl">Port</span>
          <input
            type="text" inputMode="numeric" value={draft.port} style={{ width: 120 }}
            onChange={(e) => set({ port: e.target.value })} aria-invalid={!ok}
          />
        </label>
        <small className={'dk-s-hint' + (ok ? '' : ' dk-s-err')}>
          {ok ? 'Takes effect after restarting DeskKnock.' : 'Enter a port between 1 and 65535.'}
        </small>
      </div>
      <div className="dk-s-card">
        <label>
          <span className="dk-s-lbl">Manual peers (one per line, ip or ip:port)</span>
          <textarea rows={3} placeholder="192.168.1.20" value={draft.manual} onChange={(e) => set({ manual: e.target.value })} />
        </label>
      </div>
    </>
  );
}
