import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { OutgoingView } from '../../core/knockEngine';
import type { PeerView } from '../../core/peers';
import { supportsLongText } from '../../core/version';
import type { KnockMessage } from '../../core/messages';
import { isCancellable, statusText } from '../../core/statusText';
import { displayName } from '../../core/displayName';
import { effectiveStatus, lastSeenText, STATUS_COLORS } from '../../core/status';
import { CastFace, CastFigure } from '../shared/CastFigure';
import { KnockButton } from './KnockButton';
import { skyFor, skylineRects } from './scene';
import { useFloorCss } from './floor.css';

const HOVER_WAVE_MS = 2000;
const PAUSED_COLOR = '#e5484d';
const GREY = STATUS_COLORS.away;
/** Text colour per dot colour (darker shade for readable tag text). */
const INK: Record<string, string> = {
  [STATUS_COLORS.available]: '#1f7a45', [STATUS_COLORS.meeting]: '#6d3fd6', [STATUS_COLORS.busy]: '#b26a00',
  [GREY]: '#8a909c', [PAUSED_COLOR]: '#c0262b',
};

const isPending = (v: OutgoingView): boolean =>
  v.kind === 'knocking' || v.kind === 'shown' || v.kind === 'queued' || v.kind === 'away';

/** Tag on the window: Offline (last seen) > Needs update > Paused > locked Away > my status. Never the knock view. */
function tagFor(peer: PeerView, now: number): { text: string; color: string } {
  if (!peer.online) return { text: lastSeenText(peer.lastSeen, now), color: GREY };
  // statusText with an idle view applies the peer precedence without my knock state.
  const { label } = statusText({ kind: 'idle', canKnock: true }, peer, now);
  if (label === 'Paused') return { text: label, color: PAUSED_COLOR };
  if (label === 'Needs update' || label === 'Away') return { text: label, color: GREY };
  return { text: label || 'Available', color: STATUS_COLORS[effectiveStatus(peer.status, now).kind] };
}

function ago(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

/** Knock state under the name: pending timer, recent answer, text reply age; else empty. */
function subLine(view: OutgoingView, peer: PeerView, now: number, pendingSince: number | null): string {
  if (!peer.online) return 'Offline';
  if (isPending(view)) return `Knocking… ${Math.max(0, Math.floor((now - (pendingSince ?? now)) / 1000))}s`;
  switch (view.kind) {
    case 'not-answered': return 'Not answered yet';
    case 'paused': return 'Paused';
    case 'text': return `Replied ${ago(now - view.at)}`;
    case 'coming':
    case 'busy':
    case 'dismissed': return now - view.at < 60_000 ? 'Answered just now' : '';
    default: return '';
  }
}

function bubbleText(view: OutgoingView): string | null {
  switch (view.kind) {
    case 'text': return view.text;
    case 'coming': return 'Coming!';
    case 'busy': return 'Busy, ~5 min';
    default: return null;
  }
}

function Skyline({ seed }: { seed: string }): JSX.Element {
  const rects = useMemo(() => skylineRects(seed), [seed]);
  return (
    <svg className="dk-city" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
      {rects.map((r, i) => <rect key={i} x={r.x} y={100 - r.h} width={r.w} height={r.h} fill="#7d8fb3" />)}
    </svg>
  );
}

export function OfficeCard(props: {
  peer: PeerView; view: OutgoingView; now: number; messages: readonly KnockMessage[];
  /** Card is on screen and motion is allowed: blink, breathe and wave. */
  animate: boolean;
  /** Chosen by the floor for a spontaneous wave. */
  waving: boolean;
  onKnock(peerId: string, message?: KnockMessage): void;
  onCancel(peerId: string): void;
  onCustom(peerId: string): void;
}): JSX.Element {
  useFloorCss();
  const { peer, view, now, animate } = props;
  const id = peer.peerId;
  const name = displayName(peer.name);

  // When the current pending knock started (the view carries no timestamp).
  const pendingSince = useRef<number | null>(null);
  if (!isPending(view)) pendingSince.current = null;
  else if (pendingSince.current === null) pendingSince.current = now;

  const [hoverWave, setHoverWave] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  const onEnter = (): void => {
    if (!animate || !peer.online) return;
    clearTimeout(hoverTimer.current);
    setHoverWave(true);
    hoverTimer.current = setTimeout(() => setHoverWave(false), HOVER_WAVE_MS);
  };

  const { knockEnabled } = statusText(view, peer, now);
  const cancellable = peer.online && isCancellable(view);
  const tag = tagFor(peer, now);
  const bubble = peer.online ? bubbleText(view) : null;
  const sky = skyFor(new Date(now).getHours());
  const pose = animate && (props.waving || hoverWave) ? 'wave' : 'idle';
  const classes = 'dk-room' + (peer.online ? '' : ' off') + (cancellable ? ' knocking' : '');

  return (
    <article
      className={classes} data-testid="office-card" data-peer={id} data-knocking={cancellable || undefined}
      aria-label={name} onMouseEnter={onEnter}
    >
      <div className="dk-view">
        <div className="dk-sky" style={{ background: sky }} />
        <Skyline seed={id} />
        <div className="dk-frame" />
        <div className="dk-desk" />
        <span className="dk-plant" aria-hidden>🪴</span>
        <span className="dk-mug" aria-hidden>☕</span>
        {peer.online ? (
          <div className="dk-fig">
            <CastFigure characterId={peer.characterId} pose={pose} animate={animate} />
          </div>
        ) : (
          <>
            <div className="dk-blinds" data-blinds />
            <div className="dk-cord" />
          </>
        )}
        <span
          className="dk-tag" data-testid="status-tag" title={tag.text}
          style={{ '--c': tag.color, color: INK[tag.color] ?? '#8a909c' } as CSSProperties}
        >{tag.text}</span>
      </div>
      {bubble !== null && (
        <div className="dk-bub" data-testid="reply-bubble">
          <small>{name}</small>
          <div className="dk-bub-t" title={bubble}>{bubble}</div>
        </div>
      )}
      <div className="dk-info">
        {!peer.online && <span className="dk-face" aria-hidden><CastFace characterId={peer.characterId} size={32} /></span>}
        <div className="dk-nm">
          <b data-testid="peer-name" title={name}>{name}</b>
          <span data-testid="sub-line">{subLine(view, peer, now, pendingSince.current)}</span>
        </div>
        <KnockButton
          peerId={id} knockEnabled={knockEnabled} cancellable={cancellable} coming={view.kind === 'coming'}
          longText={supportsLongText(peer.appVersion)}
          messages={props.messages} onKnock={props.onKnock} onCancel={props.onCancel} onCustom={props.onCustom}
        />
      </div>
    </article>
  );
}
