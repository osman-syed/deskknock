import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MESSAGE_POSES, type MessagePose } from '../../../core/cast';
import { clampText, MAX_MESSAGES, MAX_MESSAGE_LEN, MAX_REPLIES, MAX_REPLY_LABEL_LEN, type KnockMessage } from '../../../core/messages';
import { insertAt } from '../../../core/emoji';
import { EmojiRow } from '../../shared/EmojiRow';
import { messagesValid } from './draft';

const POSE_LABELS: Record<MessagePose, string> = {
  idle: 'Standing', wave: 'Wave', coffee: 'Coffee', yawn: 'Yawn', help: 'Need help', thumbs: 'Thumbs up', onesec: 'One sec',
};

/** My messages: one card per message (text, pose, reply chips), reorder and delete. Same limits as before. */
export function MessagesSection(props: { messages: KnockMessage[]; onChange(m: KnockMessage[]): void }): JSX.Element {
  const { messages, onChange } = props;
  const update = (i: number, m: KnockMessage): void => onChange(messages.map((x, j) => (j === i ? m : x)));
  const move = (i: number, d: number): void => {
    const k = i + d;
    if (k < 0 || k >= messages.length) return;
    const next = [...messages];
    [next[i], next[k]] = [next[k], next[i]];
    onChange(next);
    setOpenIdx(null);
  };

  const [openIdx, setOpenIdx] = useState<number | null>(null); // message whose emoji popover is open
  const [moreOpen, setMoreOpen] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const pop = useRef<HTMLDivElement>(null);
  const caret = useRef<{ i: number; at: number } | null>(null); // caret to restore after the next render
  useLayoutEffect(() => {
    const c = caret.current;
    if (!c) return;
    caret.current = null;
    inputs.current[c.i]?.setSelectionRange(c.at, c.at);
  }, [messages]);
  const closePop = (): void => { setOpenIdx(null); setMoreOpen(false); };
  const toggle = (i: number): void => { setMoreOpen(false); setOpenIdx((o) => (o === i ? null : i)); };

  useEffect(() => {
    if (openIdx === null) return;
    // Esc closes only the popover: stop it before Settings' own Esc handler (discard) sees it.
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return; // IME: Esc dismisses the candidates
      e.preventDefault(); e.stopPropagation(); closePop();
    };
    const onDown = (e: MouseEvent): void => {
      const t = e.target as Element | null;
      if (t && (pop.current?.contains(t) || t.closest('[data-emoji-toggle]'))) return;
      closePop();
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey, true); document.removeEventListener('mousedown', onDown); };
  }, [openIdx]);

  const pick = (i: number, emoji: string): void => {
    const el = inputs.current[i];
    const m = messages[i];
    if (!el || !m) return;
    const start = el.selectionStart ?? m.text.length;
    const end = el.selectionEnd ?? start;
    const next = insertAt(m.text, start, end, emoji);
    if (next.value === m.text || clampText(next.value, MAX_MESSAGE_LEN, false) !== next.value) return; // nothing fits: insert nothing
    caret.current = { i, at: next.caret };
    update(i, { ...m, text: next.value });
    el.focus();
  };

  return (
    <>
      <div className="dk-s-pin">📌 <b>Just knock</b> always comes first</div>
      {messages.map((m, i) => (
        <div key={i} className="dk-s-msg">
          <div className="dk-s-ord">
            <button className="dk-s-icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="dk-s-icon" aria-label="Move down" disabled={i === messages.length - 1} onClick={() => move(i, 1)}>↓</button>
          </div>
          <div className="dk-s-m">
            <div className="dk-s-top">
              <input
                ref={(el) => { inputs.current[i] = el; }}
                type="text" aria-label="Message text" value={m.text} placeholder="Message"
                onChange={(e) => update(i, { ...m, text: clampText(e.target.value, MAX_MESSAGE_LEN, false) })}
              />
              <button
                type="button" className="dk-s-icon" data-emoji-toggle aria-label={`Add emoji to message ${i + 1}`}
                aria-expanded={openIdx === i} onMouseDown={(e) => e.preventDefault()} onClick={() => toggle(i)}
              >😊</button>
              <select
                aria-label={`Pose for message ${i + 1}`} value={m.pose}
                onChange={(e) => update(i, { ...m, pose: e.target.value as MessagePose })}
              >
                {MESSAGE_POSES.map((p) => <option key={p} value={p}>{POSE_LABELS[p]}</option>)}
              </select>
            </div>
            {openIdx === i && (
              <div className="dk-s-emoji" ref={pop}>
                <EmojiRow onPick={(e) => pick(i, e)} moreOpen={moreOpen} onToggleMore={() => setMoreOpen((o) => !o)} />
              </div>
            )}
            <div className="dk-s-reps">
              {m.replies.map((r, k) => (
                <span key={k} className="dk-s-chip">
                  <input
                    type="text" aria-label="Reply" value={r} maxLength={MAX_REPLY_LABEL_LEN} placeholder="Reply"
                    style={{ width: `${Math.max(4, [...r].length + 1)}ch` }}
                    onChange={(e) => update(i, { ...m, replies: m.replies.map((x, j) => (j === k ? e.target.value : x)) })}
                  />
                  <button
                    aria-label="Remove reply" disabled={m.replies.length <= 1}
                    onClick={() => update(i, { ...m, replies: m.replies.filter((_, j) => j !== k) })}
                  >✕</button>
                </span>
              ))}
              <button
                className="dk-s-addrep" aria-label="Add reply" disabled={m.replies.length >= MAX_REPLIES}
                onClick={() => update(i, { ...m, replies: [...m.replies, ''] })}
              >+ reply</button>
            </div>
          </div>
          <button className="dk-s-icon" aria-label="Delete message" onClick={() => { setOpenIdx(null); setMoreOpen(false); onChange(messages.filter((_, j) => j !== i)); }}>🗑</button>
        </div>
      ))}
      <button
        className="dk-s-addmsg" aria-label="Add message" disabled={messages.length >= MAX_MESSAGES}
        onClick={() => onChange([...messages, { text: '', replies: [''], pose: 'idle' }])}
      >+ Add message</button>
      {!messagesValid(messages) && <small className="dk-s-hint dk-s-err">Each message needs text and at least one reply</small>}
    </>
  );
}
