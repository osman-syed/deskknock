import { useState } from 'react';
import type { Settings as SettingsT } from '../../core/store';
import { MESSAGE_POSES, type MessagePose } from '../../core/cast';
import { MAX_MESSAGES, MAX_MESSAGE_LEN, MAX_REPLIES, MAX_REPLY_LABEL_LEN, type KnockMessage } from '../../core/messages';

const POSE_LABELS: Record<MessagePose, string> = {
  idle: 'Standing', wave: 'Wave', coffee: 'Coffee', yawn: 'Yawn', help: 'Need help', thumbs: 'Thumbs up', onesec: 'One sec',
};

export function Settings(props: { settings: SettingsT; onSave(s: SettingsT): void; onClose(): void; onChooseCharacter(): void }): JSX.Element {
  const s = props.settings;
  const [name, setName] = useState(s.name);
  const [muted, setMuted] = useState(s.muted);
  const [port, setPort] = useState(String(s.port));
  const [manual, setManual] = useState(s.manualPeers.join('\n'));
  const [messages, setMessages] = useState<KnockMessage[]>(s.messages);
  const portNum = Number(port);
  const portValid = Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;

  const update = (i: number, m: KnockMessage): void => setMessages(messages.map((x, j) => (j === i ? m : x)));
  const move = (i: number, d: number): void => {
    const k = i + d;
    if (k < 0 || k >= messages.length) return;
    const next = [...messages];
    [next[i], next[k]] = [next[k], next[i]];
    setMessages(next);
  };

  const messagesValid = messages.every((m) => m.text.trim() !== '' && m.replies.some((r) => r.trim() !== ''));

  const save = (): void => {
    if (!portValid || !messagesValid) return;
    props.onSave({
      ...s,
      name: name.trim(),
      muted,
      port: portNum,
      manualPeers: manual.split('\n').map((l) => l.trim()).filter(Boolean),
      messages: messages.map((m) => ({ pose: m.pose, text: m.text.trim(), replies: m.replies.map((r) => r.trim()).filter(Boolean) })),
    });
    props.onClose();
  };

  return (
    <section style={styles.box}>
      <h2 style={{ marginTop: 0 }}>Settings</h2>
      <label style={styles.field}>
        Display name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} />
      </label>
      <label style={styles.check}>
        <input type="checkbox" checked={muted} onChange={(e) => setMuted(e.target.checked)} />
        Mute chime
      </label>
      <label style={styles.field}>
        Port
        <input value={port} onChange={(e) => setPort(e.target.value)} inputMode="numeric" style={{ width: 100 }} />
        <small style={styles.hint}>
          {portValid ? 'Port changes take effect after restarting DeskKnock.' : 'Enter a port between 1 and 65535.'}
        </small>
      </label>
      <label style={styles.field}>
        Manual peers (one per line, ip or ip:port)
        <textarea value={manual} onChange={(e) => setManual(e.target.value)} rows={4} />
      </label>
      <fieldset style={styles.msgs}>
        <legend>My messages</legend>
        <div style={styles.msg}><strong>Just knock</strong> <small style={styles.hint}>(always first)</small></div>
        {messages.map((m, i) => (
          <div key={i} style={styles.msg}>
            <div style={{ display: 'flex', gap: 4 }}>
              <input aria-label="Message text" value={m.text} maxLength={MAX_MESSAGE_LEN} style={{ flex: 1 }}
                onChange={(e) => update(i, { ...m, text: e.target.value })} />
              <select aria-label={`Pose for message ${i + 1}`} value={m.pose}
                onChange={(e) => update(i, { ...m, pose: e.target.value as MessagePose })}>
                {MESSAGE_POSES.map((p) => <option key={p} value={p}>{POSE_LABELS[p]}</option>)}
              </select>
              <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button aria-label="Move down" disabled={i === messages.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button aria-label="Delete message" onClick={() => setMessages(messages.filter((_, j) => j !== i))}>🗑</button>
            </div>
            {m.replies.map((r, k) => (
              <div key={k} style={{ display: 'flex', gap: 4, marginTop: 4, marginLeft: 16 }}>
                <input aria-label="Reply" value={r} maxLength={MAX_REPLY_LABEL_LEN} style={{ flex: 1 }}
                  onChange={(e) => update(i, { ...m, replies: m.replies.map((x, j) => (j === k ? e.target.value : x)) })} />
                <button aria-label="Remove reply" disabled={m.replies.length <= 1}
                  onClick={() => update(i, { ...m, replies: m.replies.filter((_, j) => j !== k) })}>✕</button>
              </div>
            ))}
            <button style={{ marginTop: 4, marginLeft: 16 }} disabled={m.replies.length >= MAX_REPLIES}
              onClick={() => update(i, { ...m, replies: [...m.replies, ''] })}>Add reply</button>
          </div>
        ))}
        <button disabled={messages.length >= MAX_MESSAGES}
          onClick={() => setMessages([...messages, { text: '', replies: [''], pose: 'idle' }])}>Add message</button>
        {!messagesValid && <small style={styles.hint}>Each message needs text and at least one reply</small>}
      </fieldset>
      <button onClick={props.onChooseCharacter} style={{ marginBottom: 12 }}>Choose my character</button>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={save} disabled={!portValid || !messagesValid}>Save</button>
        <button onClick={props.onClose}>Close</button>
      </div>
    </section>
  );
}

const styles = {
  box: { padding: '18px 20px', borderBottom: '1px solid #ecebe8', background: '#fff' },
  field: { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 },
  check: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 },
  msgs: { marginBottom: 12, padding: 12 },
  msg: { marginBottom: 8 },
  hint: { color: '#7a7f8c' },
} as const;
