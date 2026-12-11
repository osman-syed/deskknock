import { useEffect, useRef, useState } from 'react';
import { stripText } from '../../core/messages';
import type { PromptOptions } from '../../core/prompt';

const CSS = `
html, body { margin:0; font-family: Inter, system-ui, sans-serif; background:#fff; color:#1a1c26; }
.dk-prompt { padding:14px 16px; display:flex; flex-direction:column; gap:10px; }
.dk-prompt h1 { font-size:14px; font-weight:600; margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dk-prompt input { font:14px Inter, system-ui, sans-serif; padding:7px 10px; border-radius:8px; border:1px solid #cfd3dd; outline:none; }
.dk-prompt input:focus { border-color:#e0663a; }
.dk-row { display:flex; justify-content:flex-end; align-items:center; gap:8px; }
.dk-error { flex:1; color:#b42318; font-size:12px; line-height:1.25; overflow-wrap:anywhere; }
.dk-row button { font:600 12px Inter, system-ui, sans-serif; padding:7px 14px; border-radius:999px; border:0; cursor:pointer; }
.dk-send { background:#1f9d55; color:#fff; } .dk-send:disabled { opacity:.5; cursor:default; }
.dk-cancel { background:#eef0f4; color:#3a3d4a; }
`;

/**
 * One-line text prompt (reply to a knock, custom message…). Enter sends, Esc cancels.
 * `onSubmit` may resolve to an error string: it is shown inline and the input is kept (null = no error).
 */
export function Prompt(props: {
  options: PromptOptions; onSubmit: (text: string) => void | Promise<string | null>; onCancel: () => void;
}): JSX.Element {
  const { options, onSubmit, onCancel } = props;
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // sync guard: two Enters in one tick must not send twice
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  const empty = stripText(text) === '';
  const send = (): void => {
    if (empty || busy.current) return;
    const result = onSubmit(text);
    if (!result) return;
    busy.current = true;
    setSending(true);
    void result.then(
      (err) => { busy.current = false; setSending(false); setError(err || null); input.current?.focus(); },
      () => { busy.current = false; setSending(false); setError("Couldn't send — try again"); },
    );
  };

  return (
    <div
      className="dk-prompt"
      onKeyDown={(e) => {
        // IME composition: Esc dismisses the candidate window, it must not close the prompt.
        if (e.key === 'Escape' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); onCancel(); }
      }}
    >
      <style>{CSS}</style>
      <h1>{options.title}</h1>
      <input
        ref={input} type="text" autoFocus maxLength={options.maxLength} placeholder={options.placeholder}
        value={text} onChange={(e) => { setText(e.target.value); setError(null); }}
        onKeyDown={(e) => {
          // IME composition: Enter confirms the candidate, it must not send.
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          send();
        }}
      />
      <div className="dk-row">
        {error && <span className="dk-error" role="alert">{error}</span>}
        <button className="dk-cancel" onClick={onCancel}>Cancel</button>
        <button className="dk-send" disabled={empty || sending} onClick={send}>Send</button>
      </div>
    </div>
  );
}
