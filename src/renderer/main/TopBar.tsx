import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { relayPill, type AppState } from '../../core/appState';
import { displayName } from '../../core/displayName';
import { effectiveStatus, statusLabel, STATUS_COLORS, type MyStatus, type StatusKind } from '../../core/status';
import { CastFace } from '../shared/CastFigure';
import type { FloorFilter } from './OfficeFloor';
import { useFloorCss } from './floor.css';

const KINDS: { kind: StatusKind; label: string }[] = [
  { kind: 'available', label: 'Available' }, { kind: 'meeting', label: 'In a meeting' },
  { kind: 'busy', label: 'Busy' }, { kind: 'away', label: 'Away' },
];
const DURATIONS: { label: string; ms: number | null }[] = [
  { label: '30 min', ms: 30 * 60_000 }, { label: '1 hour', ms: 3_600_000 },
  { label: '2 hours', ms: 2 * 3_600_000 }, { label: 'until I change it', ms: null },
];
const INK: Record<StatusKind, string> = { available: '#1f7a45', meeting: '#6d3fd6', busy: '#b26a00', away: '#6b7280' };

/** Me chip: my face, name and status; ▾ menu picks a kind, then a duration for non-available kinds. */
function MeChip(props: { name: string; characterId: string; myStatus: MyStatus; now: number; onSetStatus(s: MyStatus): void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<StatusKind | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const close = (): void => { setOpen(false); setKind(null); };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent): void => { if (!wrap.current?.contains(e.target as Node)) close(); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const eff = effectiveStatus(props.myStatus, props.now);
  const label = statusLabel(eff, props.now);
  const pickKind = (k: StatusKind): void => {
    if (k === 'available') { close(); props.onSetStatus({ kind: 'available' }); } else setKind(k);
  };
  const pickDuration = (ms: number | null): void => {
    if (!kind) return;
    close();
    props.onSetStatus(ms === null ? { kind } : { kind, until: props.now + ms });
  };

  return (
    <div className="dk-mewrap" ref={wrap}>
      <button
        className="dk-me" aria-haspopup="menu" aria-expanded={open} aria-label={`My status: ${label}`}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <CastFace characterId={props.characterId} size={32} />
        <span>
          <b title={displayName(props.name)}>{displayName(props.name)}</b>
          <span className="dk-me-s" style={{ '--c': STATUS_COLORS[eff.kind], color: INK[eff.kind] } as CSSProperties}>
            <span className="dk-ell" title={label}>{label}</span> ▾
          </span>
        </span>
      </button>
      {open && (
        <div
          role="menu" className="dk-menu dk-menu-l"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }}
        >
          {kind === null ? KINDS.map((k) => (
            <button key={k.kind} role="menuitem" onClick={() => pickKind(k.kind)}>
              <span className="dk-dot" style={{ background: STATUS_COLORS[k.kind] }} aria-hidden />{k.label}
            </button>
          )) : (
            <>
              <div className="dk-menu-h" aria-hidden>{KINDS.find((k) => k.kind === kind)!.label} for…</div>
              {DURATIONS.map((d) => (
                <button key={d.label} role="menuitem" onClick={() => pickDuration(d.ms)}>{d.label}</button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function TopBar(props: {
  name: string; characterId: string; myStatus: MyStatus; now: number;
  query: string; onQuery(q: string): void;
  filter: FloorFilter; onFilter(f: FloorFilter): void;
  total: number; online: number;
  relay: AppState['relay']; updateAvailable: string | null;
  onSettings(): void; settingsDisabled?: boolean;
  onSetStatus(s: MyStatus): void;
}): JSX.Element {
  useFloorCss();
  const relay = relayPill(props.relay);
  return (
    <header className="dk-bar">
      <div className="dk-brand"><span className="dk-logo" aria-hidden>✊</span><span className="dk-brand-t">DeskKnock</span></div>
      <MeChip name={props.name} characterId={props.characterId} myStatus={props.myStatus} now={props.now} onSetStatus={props.onSetStatus} />
      <div className="dk-sp" />
      <input
        className="dk-search" type="search" placeholder="Search teammates" aria-label="Search teammates"
        value={props.query} onChange={(e) => props.onQuery(e.target.value)}
      />
      <div className="dk-seg" role="group" aria-label="Show">
        <button aria-pressed={props.filter === 'all'} onClick={() => props.onFilter('all')}>All · {props.total}</button>
        <button aria-pressed={props.filter === 'online'} onClick={() => props.onFilter('online')}>Online · {props.online}</button>
      </div>
      {relay && (
        <span className={'dk-pill ' + (props.relay === 'connected' ? 'dk-relay' : 'dk-relay-down')} title={relay.title}>
          <span className="dk-ell">{relay.text}</span>
        </span>
      )}
      {props.updateAvailable && (
        <span className="dk-pill dk-update" title={`Version ${props.updateAvailable} is on the network`}>
          <span className="dk-ell">Update available</span>
        </span>
      )}
      <button className="dk-ico" aria-label="Settings" title="Settings" onClick={props.onSettings} disabled={props.settingsDisabled}>⚙</button>
    </header>
  );
}
