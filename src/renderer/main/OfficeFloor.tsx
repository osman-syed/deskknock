import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { OutgoingView } from '../../core/knockEngine';
import type { PeerView } from '../../core/peers';
import type { KnockMessage } from '../../core/messages';
import { displayName } from '../../core/displayName';
import { OfficeCard } from './OfficeCard';
import { pickWaver } from './scene';
import { useFloorCss } from './floor.css';

export type FloorFilter = 'all' | 'online';

const WAVE_MS = 2000;
export const NO_TEAMMATES = 'No teammates yet. They appear here when DeskKnock runs on the same network.';

/** True when the OS asks for reduced motion (false where matchMedia is missing, e.g. jsdom). */
function useReducedMotion(): boolean {
  const query = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const [reduced, setReduced] = useState(() => query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const on = (): void => setReduced(query.matches);
    query.addEventListener?.('change', on);
    return () => query.removeEventListener?.('change', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return reduced;
}

/**
 * Ids of cards intersecting the floor's viewport; null = observer unavailable, treat all as visible.
 * Cards are found by their data-peer attribute under `root`.
 */
function useVisibleIds(root: RefObject<HTMLElement>, idsKey: string): Set<string> | null {
  const supported = typeof IntersectionObserver === 'function';
  const [visible, setVisible] = useState<Set<string> | null>(supported ? new Set() : null);
  useEffect(() => {
    if (!supported || !root.current) return;
    const io = new IntersectionObserver((entries) => {
      setVisible((prev) => {
        const next = new Set(prev ?? []);
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.peer;
          if (!id) continue;
          if (e.isIntersecting) next.add(id); else next.delete(id);
        }
        return next;
      });
    }, { root: root.current });
    root.current.querySelectorAll('[data-peer]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [supported, root, idsKey]);
  return visible;
}

const byName = (a: PeerView, b: PeerView): number => displayName(a.name).localeCompare(displayName(b.name));

export function OfficeFloor(props: {
  /** Teammates (not me). */
  peers: readonly PeerView[];
  outgoing: Record<string, OutgoingView>;
  now: number;
  messages: readonly KnockMessage[];
  query: string;
  filter: FloorFilter;
  onKnock(peerId: string, message?: KnockMessage): void;
  onCustom(peerId: string): void;
  onCancel(peerId: string): void;
  rand?: () => number;
}): JSX.Element {
  useFloorCss();
  const { peers, now, filter, rand = Math.random } = props;
  const q = props.query.trim().toLowerCase();
  const reduced = useReducedMotion();
  const grid = useRef<HTMLDivElement>(null);

  const { online, offline } = useMemo(() => {
    const match = peers.filter((p) => !q || displayName(p.name).toLowerCase().includes(q));
    return {
      online: match.filter((p) => p.online).sort(byName),
      offline: filter === 'online' ? [] : match.filter((p) => !p.online).sort(byName),
    };
  }, [peers, q, filter]);

  const idsKey = [...online, ...offline].map((p) => p.peerId).join('\n');
  const visible = useVisibleIds(grid, idsKey);
  const isVisible = (id: string): boolean => visible === null || visible.has(id);

  // Spontaneous waves: at most one every 6 s across the floor, only on visible online cards.
  const [waver, setWaver] = useState<string | null>(null);
  const lastWaveAt = useRef(now); // first spontaneous wave 6 s after the floor opens
  const waveTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(waveTimer.current), []);
  useEffect(() => {
    if (reduced) return;
    const id = pickWaver(online.map((p) => p.peerId).filter(isVisible), lastWaveAt.current, now, rand);
    if (id === null) return;
    lastWaveAt.current = now;
    setWaver(id);
    clearTimeout(waveTimer.current);
    waveTimer.current = setTimeout(() => setWaver(null), WAVE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const card = (p: PeerView): JSX.Element => (
    <OfficeCard
      key={p.peerId} peer={p} now={now} messages={props.messages}
      view={props.outgoing[p.peerId] ?? { kind: 'idle', canKnock: p.online }}
      animate={p.online && !reduced && isVisible(p.peerId)} waving={waver === p.peerId}
      onKnock={props.onKnock} onCustom={props.onCustom} onCancel={props.onCancel}
    />
  );

  let body: JSX.Element;
  if (peers.length === 0) body = <p className="dk-empty">{NO_TEAMMATES}</p>;
  else if (q && online.length === 0 && offline.length === 0) body = <p className="dk-empty">No one matches "{props.query.trim()}"</p>;
  else {
    body = (
      <>
        {(online.length > 0 || offline.length === 0) && <h2 className="dk-sec">Online · {online.length}</h2>}
        {online.map(card)}
        {offline.length > 0 && <h2 className="dk-sec">Offline · {offline.length}</h2>}
        {offline.map(card)}
      </>
    );
  }
  return <main className="dk-floor" ref={grid}>{body}</main>;
}
