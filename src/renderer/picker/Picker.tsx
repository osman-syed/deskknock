import { useEffect, useState } from 'react';
import type { CastEntry } from '../../core/cast';
import { CastFigure } from '../shared/CastFigure';

export interface PickerApi {
  load(): Promise<{ cast: CastEntry[]; characterId: string }>;
  save(id: string): Promise<unknown>;
}

/** Grid of the whole cast; click one, then Save. Main closes the window after a save. */
export function Picker({ api }: { api: PickerApi }): JSX.Element {
  const [cast, setCast] = useState<CastEntry[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.load().then(
      (r) => { setCast(r.cast); setCurrent(r.characterId); setSelected(r.characterId); },
      () => setError('Could not load the characters. Close this window and try again.'),
    );
  }, [api]);

  const save = async (): Promise<void> => {
    if (!selected || selected === current) return;
    setSaving(true);
    setError(null);
    try {
      await api.save(selected);
      setCurrent(selected);
    } catch {
      setError('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={styles.root}>
      <h2 style={styles.title}>Choose your character</h2>
      <div style={styles.grid}>
        {cast.map((c) => {
          const on = c.id === selected;
          return (
            <button
              key={c.id} aria-pressed={on} onClick={() => setSelected(c.id)}
              style={{ ...styles.card, ...(on ? styles.cardOn : null) }}
            >
              <div style={styles.figure}><CastFigure characterId={c.id} pose="idle" animate={false} /></div>
              <span style={styles.label}>{c.label}</span>
            </button>
          );
        })}
      </div>
      {error && <div role="alert" style={styles.error}>{error}</div>}
      <div style={styles.footer}>
        <button onClick={() => void save()} disabled={saving || !selected || selected === current}>Save</button>
      </div>
    </div>
  );
}

const styles = {
  root: { fontFamily: 'system-ui, sans-serif', color: '#222', padding: 16, display: 'flex', flexDirection: 'column', gap: 12, height: '100vh', boxSizing: 'border-box' },
  title: { margin: 0, fontSize: 18 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12, overflowY: 'auto', flex: 1, padding: 4 },
  card: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '10px 6px', background: '#f4f5f8', border: '2px solid transparent', borderRadius: 12, cursor: 'pointer', font: 'inherit' },
  cardOn: { border: '2px solid #3b6fe0', background: '#e8eefc' },
  figure: { width: 120, height: 120 },
  label: { fontSize: 13 },
  error: { color: '#b00020' },
  footer: { display: 'flex', justifyContent: 'flex-end' },
} as const;
