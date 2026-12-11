import { useEffect, useRef, useState } from 'react';
import {
  classifyButton, cleanText, typedReply, PLAIN_REPLIES, MAX_MESSAGE_LEN, MAX_REPLY_LABEL_LEN, MAX_TYPED_REPLY_LEN,
  type KnockMessage, type Reply,
} from '../../core/messages';
import type { Character } from '../../core/character';
import type { Edge } from '../../core/edge';
import { CharacterSvg } from '../shared/CharacterSvg';
import { displayName } from '../../core/displayName';
import chimeUrl from '../../../resources/chime.wav?url';

export interface OverlayPayload {
  mode: 'knock' | 'reply';
  id: string;
  name: string;
  character: Character;
  /** data: URL of the caller's photo, if any */
  photo: string | null;
  reminder: boolean;
  waitingBehind: number;
  muted: boolean;
  edge: Edge;
  /** knock mode: the caller's message, if any */
  message?: KnockMessage;
  /** reply mode: what the teammate answered */
  reply?: Exclude<Reply, { answer: 'dismissed' }>;
}

export interface OverlayProps {
  payload: OverlayPayload;
  onAnswer: (id: string, a: Reply) => void;
  /** Ask main to make the window focusable and focus it (only after the user clicks Reply…). */
  wantFocus?: () => void;
  /** Ask main to make the window non-focusable again and give focus back. */
  releaseFocus?: () => void;
}

const CSS = `
html, body { margin:0; background:transparent; overflow:hidden; font-family: Inter, system-ui, sans-serif; user-select:none; }
.dk-peek { position:absolute; width:100px; height:100px; }
.dk-peek svg { width:100%; height:100%; display:block; }
.dk-mirror { position:absolute; inset:0; }
.dk-mirror.left { transform: scaleX(-1); }
.dk-peek.bottom { bottom:-4px; animation: dk-rise 1.1s cubic-bezier(.34,1.56,.64,1) both; }
.dk-peek.bottom.r { right:28px; } .dk-peek.bottom.l { left:28px; }
.dk-peek.side { right:-6px; bottom:70px; animation: dk-slide 1.1s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes dk-rise { 0% { transform: translateY(105%); } 70% { transform: translateY(-4%); } 100% { transform: translateY(0); } }
@keyframes dk-slide { 0% { transform: translateX(105%); } 70% { transform: translateX(-4%); } 100% { transform: translateX(0); } }
.dk-bubble { position:absolute; background:#fff; color:#1a1c26; border-radius:16px; padding:14px 16px 12px; width:250px; box-sizing:border-box;
  box-shadow:0 6px 18px rgba(0,0,0,.3); animation: dk-pop .35s ease-out 1s both; }
.dk-bubble::after { content:""; position:absolute; width:18px; height:18px; background:#fff; transform:rotate(45deg); border-radius:3px; }
.dk-bubble.to-left { right:122px; } .dk-bubble.to-left::after { right:-6px; bottom:22px; }
.dk-bubble.to-right { left:122px; } .dk-bubble.to-right::after { left:-6px; bottom:22px; }
.dk-bubble.bottom { bottom:78px; } .dk-bubble.side { bottom:110px; }
@keyframes dk-pop { 0% { opacity:0; transform: scale(.6) translateY(10px); } 100% { opacity:1; transform: none; } }
.dk-hi { font-size:12px; color:#7a7f8f; margin-bottom:2px; }
.dk-who { font-size:15px; font-weight:600; display:flex; align-items:center; gap:6px; }
.dk-who b { color:#e0663a; }
.dk-photo { width:32px; height:32px; border-radius:50%; object-fit:cover; flex:none; }
.dk-more { font-size:11px; color:#7a7f8f; margin-top:6px; }
.dk-msg { font-size:14px; margin-top:4px; overflow-wrap:anywhere; }
.dk-acts { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.dk-acts button { flex:1 1 auto; font: 600 12px Inter, system-ui, sans-serif; padding:7px 10px; border-radius:999px; border:0; cursor:pointer; }
.dk-acts .dk-edit { flex:0 0 auto; background:transparent; color:#5a5f70; padding:7px 4px; }
.dk-acts input { flex:1 1 0; min-width:0; font: 13px Inter, system-ui, sans-serif; padding:6px 10px; border-radius:999px;
  border:1px solid #cfd3dd; outline:none; user-select:text; }
.dk-acts input:focus { border-color:#e0663a; }
.dk-yes { background:#1f9d55; color:#fff; } .dk-no { background:#eef0f4; color:#3a3d4a; }
.dk-answer { overflow-wrap:anywhere; }
.dk-x { position:absolute; top:6px; right:8px; border:0; background:transparent; color:#9a9eac; font-size:16px; line-height:1; cursor:pointer; }
`;

function peekText(r: OverlayPayload['reply']): string {
  if (!r || r.answer === 'coming') return 'Coming!';
  if (r.answer === 'busy5') return 'Busy, ~5 min';
  return cleanText(r.text, MAX_TYPED_REPLY_LEN);
}

/**
 * Reply buttons, or the typed-reply input after ✏️ Reply…. Remounted per knock id (parent key),
 * so same-id updates (queue count, reminder) keep what the user is typing.
 */
function KnockActions(props: {
  id: string; labels: string[]; onAnswer: OverlayProps['onAnswer'];
  wantFocus: () => void; releaseFocus: () => void;
}): JSX.Element {
  const { id, labels, onAnswer, wantFocus, releaseFocus } = props;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const editingRef = useRef(false);
  editingRef.current = editing;

  useEffect(() => { if (editing) input.current?.focus(); }, [editing]);
  // Never leave the window focusable if this knock goes away mid-typing.
  useEffect(() => () => { if (editingRef.current) releaseFocus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (): void => { setEditing(true); wantFocus(); };
  const cancel = (): void => { setEditing(false); setText(''); releaseFocus(); };
  const send = (): void => {
    const r = typedReply(text);
    if (!r) return;
    editingRef.current = false;
    releaseFocus();
    onAnswer(id, r);
  };

  if (editing) {
    return (
      <div className="dk-acts">
        <input
          ref={input} type="text" maxLength={MAX_TYPED_REPLY_LEN} value={text} placeholder="Type a reply"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); send(); }
            else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
          }}
        />
        <button className="dk-yes" style={{ flex: '0 0 auto' }} onClick={send}>Send</button>
      </div>
    );
  }
  return (
    <div className="dk-acts">
      {labels.map((label, i) => (
        <button key={`${i}:${label}`} className={i === 0 ? 'dk-yes' : 'dk-no'} onClick={() => onAnswer(id, classifyButton(label))}>
          {label}
        </button>
      ))}
      <button className="dk-edit" onClick={open}>✏️ Reply…</button>
    </div>
  );
}

const noop = (): void => {};

export function Overlay(props: OverlayProps): JSX.Element {
  const { payload: p, onAnswer, wantFocus = noop, releaseFocus = noop } = props;
  const side = p.edge === 'left' || p.edge === 'right';
  const faceRight = p.edge === 'bottom-left' || p.edge === 'left'; // character on the left, bubble to its right
  const knock = p.mode === 'knock';
  const mountKey = `${p.mode}:${p.id}`;

  // Chime once per shown knock (keyed on id), never for replies or muted.
  useEffect(() => {
    if (!knock || p.muted) return;
    try { void new Audio(chimeUrl).play().catch(() => {}); } catch { /* no audio available */ }
  }, [mountKey, knock]); // eslint-disable-line react-hooks/exhaustive-deps

  const placement = side ? 'side' : `bottom ${faceRight ? 'l' : 'r'}`;
  const name = displayName(p.name);
  const msgText = p.message ? cleanText(p.message.text, MAX_MESSAGE_LEN) : '';
  const labels = p.message
    ? p.message.replies.map((r) => cleanText(r, MAX_REPLY_LABEL_LEN)).filter((r) => r !== '')
    : [];
  const copy = knock
    ? p.reminder
      ? <>
          <div className="dk-who">You said 5 min — {name} is waiting</div>
          {msgText && <div className="dk-msg">{msgText}</div>}
        </>
      : <>
          <div className="dk-hi">Hi! Look here 👋</div>
          <div className="dk-who">
            {p.photo && <img className="dk-photo" src={p.photo} alt="" />}
            {msgText
              ? <span className="dk-msg-line"><b>{name}</b>: {msgText}</span>
              : <span><b>{name}</b> is calling you</span>}
          </div>
        </>
    : <div className="dk-who dk-answer">{peekText(p.reply)}</div>;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <style>{CSS}</style>
      <div className={`dk-mirror${p.edge === 'left' ? ' left' : ''}`}>
        <div key={mountKey} data-peek={mountKey} className={`dk-peek ${placement}`}>
          <CharacterSvg character={p.character} pose={side ? 'lean' : 'rise'} animate />
        </div>
      </div>
      <div key={`b:${mountKey}`} className={`dk-bubble ${faceRight ? 'to-right' : 'to-left'} ${side ? 'side' : 'bottom'}`}>
        {knock && <button className="dk-x" aria-label="Dismiss" onClick={() => onAnswer(p.id, { answer: 'dismissed' })}>×</button>}
        {copy}
        {knock && p.waitingBehind > 0 && <div className="dk-more">+{p.waitingBehind} more waiting</div>}
        {knock && (
          <KnockActions
            id={p.id} labels={labels.length ? labels : [...PLAIN_REPLIES]}
            onAnswer={onAnswer} wantFocus={wantFocus} releaseFocus={releaseFocus}
          />
        )}
      </div>
    </div>
  );
}
