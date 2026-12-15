import { useEffect } from 'react';
import {
  classifyButton, cleanText, cleanLabel, PLAIN_REPLIES, QUICK_REPLIES, MAX_MESSAGE_LEN, MAX_REPLY_LABEL_LEN, MAX_TYPED_REPLY_LEN,
  type KnockMessage, type Reply,
  textLength,
} from '../../core/messages';
import type { MessagePose } from '../../core/cast';
import type { Edge } from '../../core/edge';
import { CastFigure } from '../shared/CastFigure';
import { displayName } from '../../core/displayName';
import chimeUrl from '../../../resources/chime.wav?url';

export interface OverlayPayload {
  mode: 'knock' | 'reply';
  id: string;
  name: string;
  /** Cast id, already resolved against this build's cast by main. */
  characterId: string;
  pose: MessagePose;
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
  /** ✏️ Reply… clicked: main opens a separate, focusable prompt window. The overlay itself never takes focus. */
  onReplyPrompt?: (id: string) => void;
  /** Reply peek's ✏️ Reply… clicked: main opens a custom-message prompt to whoever answered. */
  onMessageBack?: (id: string) => void;
}

/** One-tap reactions offered under every knock (sent as text replies, so older teammates understand them). */
export { QUICK_REPLIES };

const CSS = `
html, body { margin:0; background:transparent; overflow:hidden; font-family: Inter, system-ui, sans-serif; user-select:none; }
/* Window 540x400 (src/main/overlay.ts). Figure 240x240; the 250px bubble sits beside it, clear of the face.
   The frame ends at the waist cut; bottom:-14px keeps it below the edge through the rise overshoot (-4%) and sway. */
.dk-peek { position:absolute; width:240px; height:240px; }
.dk-mirror { position:absolute; inset:0; }
.dk-mirror.left { transform: scaleX(-1); }
.dk-peek.bottom { bottom:-14px; animation: dk-rise 1.1s cubic-bezier(.34,1.56,.64,1) both; }
.dk-peek.bottom.r { right:16px; } .dk-peek.bottom.l { left:16px; }
.dk-peek.side { right:-10px; bottom:40px; animation: dk-slide 1.1s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes dk-rise { 0% { transform: translateY(105%); } 70% { transform: translateY(-4%); } 100% { transform: translateY(0); } }
@keyframes dk-slide { 0% { transform: translateX(105%); } 70% { transform: translateX(-4%); } 100% { transform: translateX(0); } }
.dk-bubble { position:absolute; background:#fff; color:#1a1c26; border-radius:16px; padding:14px 16px 12px; width:250px; box-sizing:border-box;
  box-shadow:0 6px 18px rgba(0,0,0,.3); animation: dk-pop .35s ease-out 1s both; }
.dk-bubble::after { content:""; position:absolute; width:18px; height:18px; background:#fff; transform:rotate(45deg); border-radius:3px; }
.dk-bubble.to-left { right:262px; } .dk-bubble.to-left::after { right:-6px; bottom:22px; }
.dk-bubble.to-right { left:262px; } .dk-bubble.to-right::after { left:-6px; bottom:22px; }
.dk-bubble.bottom { bottom:100px; } .dk-bubble.side { bottom:150px; }
@keyframes dk-pop { 0% { opacity:0; transform: scale(.6) translateY(10px); } 100% { opacity:1; transform: none; } }
.dk-hi { font-size:12px; color:#7a7f8f; margin-bottom:2px; }
.dk-hi b { color:#e0663a; }
.dk-who { font-size:15px; font-weight:600; display:flex; align-items:center; gap:6px; }
.dk-who b { color:#e0663a; }
.dk-more { font-size:11px; color:#7a7f8f; margin-top:6px; }
.dk-msg { font-size:14px; margin-top:4px; overflow-wrap:anywhere; }
.dk-msg-line { overflow-wrap:anywhere; min-width:0; }
.dk-msg-line.long { font-size:13px; line-height:1.3; font-weight:500; }
.dk-acts { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.dk-acts button { flex:1 1 auto; font: 600 12px Inter, system-ui, sans-serif; padding:7px 10px; border-radius:999px; border:0; cursor:pointer; }
.dk-acts .dk-quick { flex:0 0 auto; background:#eef0f4; font-size:15px; padding:4px 10px; }
.dk-acts .dk-edit { flex:0 0 auto; background:transparent; color:#5a5f70; padding:7px 4px; }
.dk-yes { background:#1f9d55; color:#fff; } .dk-no { background:#eef0f4; color:#3a3d4a; }
.dk-answer { overflow-wrap:anywhere; }
.dk-x { position:absolute; top:6px; right:8px; border:0; background:transparent; color:#9a9eac; font-size:16px; line-height:1; cursor:pointer; }
`;

function peekText(r: OverlayPayload['reply']): string {
  if (!r || r.answer === 'coming') return 'Coming!';
  if (r.answer === 'busy5') return 'Busy, ~5 min';
  return cleanText(r.text, MAX_TYPED_REPLY_LEN);
}

function KnockActions(props: {
  id: string; labels: string[]; onAnswer: OverlayProps['onAnswer']; onReplyPrompt: (id: string) => void;
}): JSX.Element {
  const { id, labels, onAnswer, onReplyPrompt } = props;
  return (
    <div className="dk-acts">
      {labels.map((label, i) => (
        <button key={`${i}:${label}`} className={i === 0 ? 'dk-yes' : 'dk-no'} onClick={() => onAnswer(id, classifyButton(label))}>
          {label}
        </button>
      ))}
      {QUICK_REPLIES.filter((q) => !labels.includes(q)).map((q) => (
        <button key={`q:${q}`} className="dk-quick" onClick={() => onAnswer(id, { answer: 'text', text: q })}>{q}</button>
      ))}
      <button className="dk-edit" onClick={() => onReplyPrompt(id)}>✏️ Reply…</button>
    </div>
  );
}

const noop = (): void => {};

export function Overlay(props: OverlayProps): JSX.Element {
  const { payload: p, onAnswer, onReplyPrompt = noop, onMessageBack = noop } = props;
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
    ? p.message.replies.map((r) => cleanLabel(r, MAX_REPLY_LABEL_LEN)).filter((r) => r !== '')
    : [];
  const copy = knock
    ? p.reminder
      ? <>
          <div className="dk-who">You said 5 min — {name} is waiting</div>
          {msgText && <div className="dk-msg">{msgText}</div>}
        </>
      : <>
          <div className="dk-who">
            {msgText
              ? <span className={'dk-msg-line' + (textLength(msgText) > 60 ? ' long' : '')}><b>{name}</b>: {msgText}</span>
              : <span><b>{name}</b> is calling you</span>}
          </div>
        </>
    : <>
        <div className="dk-hi"><b>{name}</b> replied</div>
        <div className="dk-who dk-answer">{peekText(p.reply)}</div>
        <div className="dk-acts"><button className="dk-edit" onClick={() => onMessageBack(p.id)}>✏️ Reply…</button></div>
      </>;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <style>{CSS}</style>
      <div className={`dk-mirror${p.edge === 'left' ? ' left' : ''}`}>
        <div key={mountKey} data-peek={mountKey} className={`dk-peek ${placement}`}>
          <CastFigure characterId={p.characterId} pose={p.pose} lean={side} />
        </div>
      </div>
      <div key={`b:${mountKey}`} className={`dk-bubble ${faceRight ? 'to-right' : 'to-left'} ${side ? 'side' : 'bottom'}`}>
        {knock && <button className="dk-x" aria-label="Dismiss" onClick={() => onAnswer(p.id, { answer: 'dismissed' })}>×</button>}
        {copy}
        {knock && p.waitingBehind > 0 && <div className="dk-more">+{p.waitingBehind} more waiting</div>}
        {knock && (
          <KnockActions
            id={p.id} labels={labels.length ? labels : [...PLAIN_REPLIES]}
            onAnswer={onAnswer} onReplyPrompt={onReplyPrompt}
          />
        )}
      </div>
    </div>
  );
}
