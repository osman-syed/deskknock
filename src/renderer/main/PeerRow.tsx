import { useEffect, useRef, useState } from 'react';
import type { OutgoingView } from '../../core/knockEngine';
import type { PeerView } from '../../core/peers';
import type { KnockMessage } from '../../core/messages';
import { isCancellable, statusText } from '../../core/statusText';
import { displayName } from '../../core/displayName';
import { CastFace } from '../shared/CastFigure';

export function PeerRow(props: {
  peer: PeerView; view: OutgoingView; now: number; messages: readonly KnockMessage[];
  /** No message = a plain knock. */
  onKnock(peerId: string, message?: KnockMessage): void;
  onCancel(peerId: string): void;
  /** ✏️ Custom…: main opens a prompt to type a message. */
  onCustom(peerId: string): void;
}): JSX.Element {
  const { peer, view, now } = props;
  const { label, knockEnabled } = statusText(view, peer, now);
  const cancellable = peer.online && isCancellable(view);
  const [menuOpen, setMenuOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const open = menuOpen && knockEnabled && !cancellable;

  // Close on a click anywhere outside the button + menu.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent): void => {
      if (!wrap.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const choose = (fn: () => void) => (): void => { setMenuOpen(false); fn(); };
  const id = peer.peerId;

  return (
    <li data-testid="peer-row" data-peer={id} style={styles.row}>
      <div className="dk-face" style={styles.head} aria-hidden>
        <CastFace characterId={peer.characterId} size={64} />
      </div>
      <span
        style={{ ...styles.dot, background: peer.online ? '#2fb344' : '#c4c4c4', boxShadow: peer.online ? styles.dot.boxShadow : 'none' }}
        title={peer.online ? 'Online' : 'Offline'}
      />
      <span style={styles.name}>{displayName(peer.name)}</span>
      <span style={styles.status}>{label}</span>
      {cancellable ? (
        <button style={{ ...styles.btn, borderRadius: 10 }} onClick={() => props.onCancel(id)}>Cancel</button>
      ) : (
        <span ref={wrap} style={styles.split}>
          <button className="dk-primary" style={styles.btn} disabled={!knockEnabled} onClick={() => props.onKnock(id)}>Knock</button>
          <button
            className="dk-primary" style={styles.more} disabled={!knockEnabled} aria-label="More knock options"
            aria-haspopup="menu" aria-expanded={open} onClick={() => setMenuOpen((v) => !v)}
          >▾</button>
          {open && (
            <div
              role="menu" style={styles.menu}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setMenuOpen(false); } }}
            >
              <button role="menuitem" style={styles.item} onClick={choose(() => props.onKnock(id))}>Just knock</button>
              {props.messages.map((m, i) => (
                <button key={i} role="menuitem" style={styles.item} onClick={choose(() => props.onKnock(id, m))}>{m.text}</button>
              ))}
              <hr style={styles.sep} />
              <button role="menuitem" style={styles.item} onClick={choose(() => props.onCustom(id))}>✏️ Custom…</button>
            </div>
          )}
        </span>
      )}
    </li>
  );
}

const styles = {
  row: { display: 'flex', alignItems: 'center', gap: 14, padding: '10px 20px', borderBottom: '1px solid #ecebe8' },
  head: { width: 52, height: 52, flex: 'none', borderRadius: '50%', overflow: 'hidden', background: '#f1ece5', boxShadow: '0 0 0 2px #fff, 0 1px 4px rgba(0,0,0,.12)', display: 'grid', placeItems: 'center' },
  dot: { width: 9, height: 9, borderRadius: '50%', flex: 'none', boxShadow: '0 0 0 3px rgba(47,179,68,.12)' },
  name: { fontWeight: 600, fontSize: 15, minWidth: 130 },
  status: { flex: 1, color: '#7a7f8c', fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  btn: { minWidth: 84, padding: '7px 14px', borderRadius: '10px 0 0 10px' },
  split: { position: 'relative', display: 'inline-flex', gap: 1 },
  more: { padding: '7px 9px', borderRadius: '0 10px 10px 0' },
  menu: {
    position: 'absolute', right: 0, top: '100%', marginTop: 6, zIndex: 10, minWidth: 200,
    display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #ecebe8',
    borderRadius: 12, boxShadow: '0 10px 30px rgba(0,0,0,.14)', padding: 6,
  },
  item: { textAlign: 'left', background: 'none', border: 0, padding: '8px 12px', cursor: 'pointer', font: 'inherit', whiteSpace: 'nowrap' },
  sep: { border: 0, borderTop: '1px solid #ecebe8', margin: '4px 0' },
} as const;
