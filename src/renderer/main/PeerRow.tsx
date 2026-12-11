import { useEffect, useRef, useState } from 'react';
import type { OutgoingView } from '../../core/knockEngine';
import type { PeerView } from '../../core/peers';
import type { KnockMessage } from '../../core/messages';
import { isCancellable, statusText } from '../../core/statusText';
import { displayName } from '../../core/displayName';
import { CharacterSvg } from '../shared/CharacterSvg';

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
      {/* Head only: crop the bottom of the 200x200 drawing (hands start around y=170). */}
      <div style={styles.head} aria-hidden>
        <CharacterSvg character={peer.character} pose="rise" animate={false} />
      </div>
      <span
        style={{ ...styles.dot, background: peer.online ? '#2fb344' : '#b8b8b8' }}
        title={peer.online ? 'Online' : 'Offline'}
      />
      <span style={styles.name}>{displayName(peer.name)}</span>
      <span style={styles.status}>{label}</span>
      {cancellable ? (
        <button style={styles.btn} onClick={() => props.onCancel(id)}>Cancel</button>
      ) : (
        <span ref={wrap} style={styles.split}>
          <button style={styles.btn} disabled={!knockEnabled} onClick={() => props.onKnock(id)}>Knock</button>
          <button
            style={styles.more} disabled={!knockEnabled} aria-label="More knock options"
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
  row: { display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', borderBottom: '1px solid #eee' },
  head: { width: 48, height: 40, overflow: 'hidden', flex: 'none' },
  dot: { width: 10, height: 10, borderRadius: '50%', flex: 'none' },
  name: { fontWeight: 600, minWidth: 120 },
  status: { flex: 1, color: '#666', fontSize: 14 },
  btn: { minWidth: 80, padding: '6px 12px' },
  split: { position: 'relative', display: 'inline-flex', gap: 2 },
  more: { padding: '6px 8px' },
  menu: {
    position: 'absolute', right: 0, top: '100%', marginTop: 4, zIndex: 10, minWidth: 180,
    display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #ddd',
    borderRadius: 6, boxShadow: '0 4px 14px rgba(0,0,0,.12)', padding: 4,
  },
  item: { textAlign: 'left', background: 'none', border: 0, padding: '6px 10px', cursor: 'pointer', font: 'inherit', whiteSpace: 'nowrap' },
  sep: { border: 0, borderTop: '1px solid #eee', margin: '4px 0' },
} as const;
