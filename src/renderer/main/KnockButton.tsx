import { useEffect, useRef, useState } from 'react';
import type { KnockMessage } from '../../core/messages';
import { fitsPeer } from '../../core/knockGuard';
import { useFloorCss } from './floor.css';

/** Split Knock ▾ button: Knock knocks plainly; ▾ opens Just knock, my messages, ✏️ Custom…. Pending → Cancel. */
export function KnockButton(props: {
  peerId: string; knockEnabled: boolean; cancellable: boolean;
  /** Their latest answer was Coming: green "Coming ✓", still knockable. */
  coming: boolean;
  /** The teammate's DeskKnock version: decides whether messages over the old 40-code-point limit can be sent. */
  appVersion: string;
  messages: readonly KnockMessage[];
  /** No message = a plain knock. */
  onKnock(peerId: string, message?: KnockMessage): void;
  onCancel(peerId: string): void;
  /** ✏️ Custom…: main opens a prompt to type a message. */
  onCustom(peerId: string): void;
}): JSX.Element {
  useFloorCss();
  const { peerId: id, knockEnabled, cancellable } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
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

  if (cancellable) {
    return (
      <div className="dk-kb">
        <button className="dk-kbtn dk-cancel" onClick={() => props.onCancel(id)}>Cancel</button>
      </div>
    );
  }
  return (
    <div className="dk-kb" ref={wrap}>
      <button className={'dk-kbtn' + (props.coming ? ' dk-coming' : '')} disabled={!knockEnabled} onClick={() => props.onKnock(id)}>
        {props.coming ? 'Coming ✓' : 'Knock'}
      </button>
      <button
        className="dk-more" disabled={!knockEnabled} aria-label="More knock options"
        aria-haspopup="menu" aria-expanded={open} onClick={() => setMenuOpen((v) => !v)}
      >▾</button>
      {open && (
        <div
          role="menu" className="dk-menu dk-menu-r"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setMenuOpen(false); } }}
        >
          <button role="menuitem" onClick={choose(() => props.onKnock(id))}>Just knock</button>
          {props.messages.map((m, i) => {
            const fits = fitsPeer(m.text, { appVersion: props.appVersion }, 'message');
            return (
              <button key={i} role="menuitem" title={fits ? m.text : `${m.text} — needs DeskKnock 0.5`} disabled={!fits} onClick={choose(() => props.onKnock(id, m))}>
                <span className="dk-mt">{m.text}</span>
                {!fits && <span className="dk-nu"> (needs update)</span>}
              </button>
            );
          })}
          <hr />
          <button role="menuitem" onClick={choose(() => props.onCustom(id))}>✏️ Custom…</button>
        </div>
      )}
    </div>
  );
}
