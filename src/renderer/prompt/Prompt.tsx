import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { classifyButton, clampText, legacyLength, stripText, textLength } from '../../core/messages';
import type { MessagePose } from '../../core/cast';
import type { PromptContext, PromptOptions, PromptPeer } from '../../core/prompt';
import { STATUS_COLORS } from '../../core/status';
import { CastFace } from '../shared/CastFigure';
import { EmojiRow } from '../shared/EmojiRow';
import { insertAt } from '../../core/emoji';

const FONT = '"Ubuntu Sans", Ubuntu, system-ui, sans-serif';
const CSS = `
*, *::before, *::after { box-sizing:border-box; }
html, body { margin:0; font-family:${FONT}; background:#fff; color:#1d2230; }
body { overflow-y:auto; }
.dk-prompt { padding:16px 18px 14px; display:flex; flex-direction:column; }
.dk-prompt h1 { font-size:14px; font-weight:600; margin:0 0 10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dk-who { display:flex; align-items:center; gap:10px; min-width:0; }
.dk-face { width:40px; height:40px; flex:none; border-radius:50%; overflow:hidden; background:#e9eef7;
  box-shadow:0 0 0 2px #fff, 0 0 0 3.5px var(--ring); }
.dk-face img { width:100%; height:100%; object-fit:cover; object-position:top; display:block; }
.dk-who-text { min-width:0; }
.dk-who b { font-size:15px; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dk-who span { font-size:12px; color:var(--ink); }
.dk-ctx { margin-top:12px; background:#f4f5f7; border-radius:12px 12px 12px 4px; padding:9px 12px; font-size:13px; color:#333;
  overflow-wrap:anywhere; }
.dk-ctx small { display:block; font-size:10.5px; color:#8a909c; margin-bottom:2px; }
.dk-field { position:relative; }
.dk-who ~ .dk-field { margin-top:12px; }
.dk-field input { width:100%; font:14px ${FONT}; color:inherit; padding:10px 12px; border:1.5px solid #cfd3dd; border-radius:12px; outline:none; }
.dk-field input:focus { border-color:#1d2230; box-shadow:0 0 0 4px #1d22300f; }
.dk-field.counted input { padding-right:60px; }
.dk-cnt { position:absolute; right:12px; top:50%; transform:translateY(-50%); font-size:11px; color:#a0a6b1; pointer-events:none; }
.dk-emoji-wrap { margin-top:8px; }
.dk-emoji-row { display:flex; flex-wrap:wrap; gap:2px; }
.dk-emoji { font:16px/1 ${FONT}; width:24px; height:26px; padding:0; border:0; border-radius:6px; background:transparent; cursor:pointer; }
.dk-emoji:hover { background:#f4f5f7; }
.dk-emoji-grid { margin-top:6px; border:1px solid #e6e8ec; border-radius:10px; padding:6px 8px; }
.dk-emoji-grid h2 { font-size:10.5px; font-weight:600; color:#8a909c; margin:6px 0 2px; }
.dk-note { margin-top:6px; font-size:11.5px; color:#8a909c; overflow-wrap:anywhere; }
.dk-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }
.dk-chips button { font:12.5px ${FONT}; color:#1d2230; padding:5px 11px; border-radius:999px; background:#f4f5f7; border:1px solid #e6e8ec;
  cursor:pointer; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dk-chips button:hover:not(:disabled) { border-color:#e8743b; }
.dk-chips button.g { background:#e9f7ef; border-color:#cdebd9; color:#1f7a45; font-weight:600; }
.dk-chips button.a { background:#fff4e5; border-color:#fbdcb0; color:#b26a00; font-weight:600; }
.dk-pose { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; font-size:12px; color:#8a909c; align-items:center; }
.dk-pose button { font:12px ${FONT}; padding:4px 9px; border-radius:8px; background:#f4f5f7; border:1px solid #e6e8ec; color:#444; cursor:pointer; }
.dk-pose button[aria-checked="true"] { background:#1d2230; color:#fff; border-color:#1d2230; }
.dk-foot { display:flex; align-items:center; gap:8px; margin-top:14px; }
.dk-hint { font-size:11px; color:#a0a6b1; margin-right:auto; }
.dk-hint kbd { font:inherit; background:#f4f5f7; border:1px solid #e6e8ec; border-radius:4px; padding:0 4px; }
.dk-error { flex:1; margin-right:auto; color:#b42318; font-size:12px; line-height:1.25; overflow-wrap:anywhere; }
.dk-foot > button { border:0; border-radius:10px; padding:8px 15px; font:600 13px ${FONT}; cursor:pointer; }
.dk-send { background:#1d2230; color:#fff; } .dk-send:disabled { opacity:.45; cursor:default; }
.dk-cancel { background:transparent; color:#555c69; margin-left:auto; } .dk-cancel:hover { background:#f4f5f7; }
.dk-prompt button:focus-visible { outline:2px solid #e8743b; outline-offset:2px; }
`;

/** Custom-mode pose chips, in order; Standing (idle) is the default. */
const POSES: readonly { pose: MessagePose; label: string; emoji: string }[] = [
  { pose: 'idle', label: 'Standing', emoji: '🙂' },
  { pose: 'wave', label: 'Wave', emoji: '👋' },
  { pose: 'coffee', label: 'Coffee', emoji: '☕' },
  { pose: 'yawn', label: 'Yawn', emoji: '🥱' },
  { pose: 'help', label: 'Need help', emoji: '🙏' },
  { pose: 'thumbs', label: 'Thumbs up', emoji: '👍' },
  { pose: 'onesec', label: 'One sec', emoji: '☝️' },
];

const PAUSED = '#e5484d';
/** Ring and text colour for a status line (same colours as the office floor's tag). */
function statusColors(text: string): { ring: string; ink: string } {
  if (text === 'Available') return { ring: STATUS_COLORS.available, ink: '#1f7a45' };
  if (text.startsWith('In a meeting')) return { ring: STATUS_COLORS.meeting, ink: '#6d3fd6' };
  if (text.startsWith('Busy')) return { ring: STATUS_COLORS.busy, ink: '#b26a00' };
  if (text === 'Paused') return { ring: PAUSED, ink: '#c0262b' };
  return { ring: STATUS_COLORS.away, ink: '#8a909c' };
}

function Who({ peer }: { peer: PromptPeer }): JSX.Element {
  const c = statusColors(peer.statusText);
  return (
    <div className="dk-who" style={{ ['--ring' as string]: c.ring, ['--ink' as string]: c.ink }}>
      <div className="dk-face"><CastFace characterId={peer.characterId} size={64} /></div>
      <div className="dk-who-text">
        <b title={peer.name}>{peer.name}</b>
        <span>{peer.statusText}</span>
      </div>
    </div>
  );
}

function Said({ context }: { context: Extract<PromptContext, { mode: 'reply' }> }): JSX.Element {
  const name = context.peer.name;
  return context.said === null
    ? <div className="dk-ctx">{name} is calling you</div>
    : <div className="dk-ctx"><small>{name} knocked</small>{context.said}</div>;
}

/** Chip colour for a reply label: green for Coming, amber for Busy · 5 min (as the overlay's buttons answer). */
function replyClass(label: string): string | undefined {
  const a = classifyButton(label).answer;
  return a === 'coming' ? 'g' : a === 'busy5' ? 'a' : undefined;
}

type Result = void | Promise<string | null>;

/**
 * The message box. Without a context: a one-line text prompt (title, input, Cancel/Send).
 * Reply mode: who, what they said, quick-reply chips. Custom mode: pose chips, saved-message chips, Knock.
 * Enter sends, Esc cancels (both ignored during IME composition).
 * `onSubmit`/`onChip` may resolve to an error string: it is shown inline and the input is kept (null = no error).
 * `onSubmit` gets the chosen pose as a second argument in custom mode only.
 */
export function Prompt(props: {
  options: PromptOptions;
  onSubmit: (text: string, pose?: MessagePose) => Result;
  onCancel: () => void;
  onChip?: (index: number) => Result;
}): JSX.Element {
  const { options, onSubmit, onCancel, onChip } = props;
  const ctx = options.context;
  const custom = ctx?.mode === 'custom';
  const [text, setText] = useState('');
  const [pose, setPose] = useState<MessagePose>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // sync guard: two Enters in one tick must not send twice
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const caret = useRef<number | null>(null); // caret to restore after the next render (a controlled input resets it)
  useLayoutEffect(() => {
    if (caret.current === null) return;
    input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);
  useEffect(() => { input.current?.focus(); }, []);

  const legacy = options.legacy === true;
  const limit = (v: string): string => clampText(v, options.maxLength, legacy);
  const empty = stripText(text) === '';
  /** Run one send (typed text or a chip); a returned promise keeps the box busy until it settles. */
  const run = (fn: () => Result): void => {
    if (busy.current) return;
    const result = fn();
    if (!result) return;
    busy.current = true;
    setSending(true);
    void result.then(
      (err) => { busy.current = false; setSending(false); setError(err || null); input.current?.focus(); },
      () => { busy.current = false; setSending(false); setError("Couldn't send — try again"); },
    );
  };
  const send = (): void => {
    if (empty) return;
    const t = limit(text); // an open IME composition may have left over-limit text
    run(() => (custom ? onSubmit(t, pose) : onSubmit(t)));
  };
  const pick = (emoji: string): void => {
    const el = input.current;
    if (!el) return;
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? start;
    const next = insertAt(text, start, end, emoji);
    if (next.value === text || limit(next.value) !== next.value) return; // over the limit or unchanged: insert nothing, no pending caret
    setText(next.value);
    setError(null);
    el.focus();
    caret.current = next.caret;
  };
  const chip = (i: number): void => { if (onChip) run(() => onChip(i)); };

  const field = (
    <div className={'dk-field' + (ctx ? ' counted' : '')}>
      <input
        ref={input} type="text" autoFocus placeholder={options.placeholder}
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          setText(composing.current || (e.nativeEvent as InputEvent).isComposing ? v : limit(v));
          setError(null);
        }}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={(e) => { composing.current = false; setText(limit(e.currentTarget.value)); }}
        onKeyDown={(e) => {
          // IME composition: Enter confirms the candidate, it must not send.
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          send();
        }}
      />
      {ctx && <span className="dk-cnt">{legacy ? legacyLength(text) : textLength(text)} / {options.maxLength}</span>}
      {options.note && <div className="dk-note">{options.note}</div>}
    </div>
  );

  return (
    <div
      className="dk-prompt"
      onKeyDown={(e) => {
        // IME composition: Esc dismisses the candidate window, it must not close the prompt.
        if (e.key === 'Escape' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          if (moreOpen) setMoreOpen(false); else onCancel();
        }
      }}
    >
      <style>{CSS}</style>
      {ctx ? <Who peer={ctx.peer} /> : <h1>{options.title}</h1>}
      {ctx?.mode === 'reply' && <Said context={ctx} />}
      {field}
      {ctx && <EmojiRow onPick={pick} moreOpen={moreOpen} onToggleMore={() => setMoreOpen((o) => !o)} />}
      {ctx?.mode === 'custom' && (
        <div className="dk-pose" role="radiogroup" aria-label="Pose">
          Pose:
          {POSES.map((p) => (
            <button
              key={p.pose} type="button" role="radio" aria-checked={pose === p.pose} aria-label={p.label}
              onClick={() => { setPose(p.pose); input.current?.focus(); }}
            >
              <span aria-hidden="true">{p.emoji} </span>{p.label}
            </button>
          ))}
        </div>
      )}
      {ctx && (
        <div className="dk-chips">
          {ctx.mode === 'reply'
            ? ctx.replies.map((r, i) => (
                <button key={`${i}:${r}`} type="button" className={replyClass(r)} disabled={sending} onClick={() => chip(i)}>{r}</button>
              ))
            : ctx.saved.map((m, i) => (
                <button key={`${i}:${m.text}`} type="button" title={m.text} disabled={sending} onClick={() => chip(i)}>{m.text}</button>
              ))}
        </div>
      )}
      <div className="dk-foot">
        {error
          ? <span className="dk-error" role="alert">{error}</span>
          : ctx && <span className="dk-hint"><kbd>Enter</kbd> to send · <kbd>Esc</kbd> to close</span>}
        <button className="dk-cancel" onClick={onCancel}>Cancel</button>
        <button className="dk-send" disabled={empty || sending} onClick={send}>{custom ? 'Knock' : 'Send'}</button>
      </div>
    </div>
  );
}
