import { useMemo, type CSSProperties } from 'react';
import type { CastEntry } from '../../../core/cast';
import { hhmm, STATUS_COLORS, type StatusKind } from '../../../core/status';
import { CastFace, CastFigure } from '../../shared/CastFigure';
import { skyFor, skylineRects } from '../scene';
import type { Draft, SetDraft, UntilChoice } from './draft';

const QUICK_PICKS = 6;
const KINDS: { kind: StatusKind; label: string }[] = [
  { kind: 'available', label: 'Available' }, { kind: 'meeting', label: 'In a meeting' },
  { kind: 'busy', label: 'Busy' }, { kind: 'away', label: 'Away' },
];

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** My character standing in a small office window (same scenery as the floor cards). */
function MiniOffice({ characterId }: { characterId: string }): JSX.Element {
  const rects = useMemo(() => skylineRects('me'), []);
  return (
    <div className="dk-s-stage" aria-hidden>
      <div className="dk-s-sky" style={{ background: skyFor(new Date().getHours()) }} />
      <svg preserveAspectRatio="none" viewBox="0 0 100 100">
        {rects.map((r, i) => <rect key={i} x={r.x} y={100 - r.h} width={r.w} height={r.h} fill="#7d8fb3" />)}
      </svg>
      <div className="dk-s-fig"><CastFigure characterId={characterId} pose="idle" animate={!reducedMotion()} /></div>
    </div>
  );
}

export function ProfileSection(props: {
  draft: Draft; set: SetDraft;
  /** The character as main knows it now (follows the picker window). */
  currentCharacterId: string;
  cast: readonly CastEntry[];
  onChooseCharacter(): void;
}): JSX.Element {
  const { draft, set } = props;
  const selected = draft.characterId ?? props.currentCharacterId;
  const current = props.cast.find((c) => c.id === props.currentCharacterId);
  const picks = (current ? [current, ...props.cast.filter((c) => c !== current)] : props.cast).slice(0, QUICK_PICKS);
  const available = draft.statusKind === 'available';

  return (
    <>
      <div className="dk-s-card">
        <div className="dk-s-me">
          <MiniOffice characterId={selected} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <span className="dk-s-lbl">My character</span>
            <div className="dk-s-picks" role="group" aria-label="Quick pick character">
              {picks.map((c) => (
                <button
                  key={c.id} className="dk-s-pk" aria-label={c.label} title={c.label} aria-pressed={c.id === selected}
                  onClick={() => set({ characterId: c.id })}
                ><CastFace characterId={c.id} size={64} /></button>
              ))}
            </div>
            <button className="dk-s-more" onClick={props.onChooseCharacter}>See all characters →</button>
          </div>
        </div>
      </div>
      <div className="dk-s-card">
        <label>
          <span className="dk-s-lbl">Display name</span>
          <input type="text" value={draft.name} maxLength={64} onChange={(e) => set({ name: e.target.value })} />
        </label>
      </div>
      <div className="dk-s-card">
        <span className="dk-s-lbl" id="dk-s-status">My status (teammates see this on your office)</span>
        <div className="dk-s-stat" role="radiogroup" aria-labelledby="dk-s-status">
          {KINDS.map((k) => (
            <button
              key={k.kind} role="radio" aria-checked={draft.statusKind === k.kind}
              style={{ '--c': STATUS_COLORS[k.kind] } as CSSProperties}
              onClick={() => set({ statusKind: k.kind })}
            >{k.label}</button>
          ))}
        </div>
        <div className="dk-s-until">
          <span id="dk-s-until">Until</span>
          <select aria-labelledby="dk-s-until" value={available ? 'none' : draft.until} disabled={available} onChange={(e) => set({ until: e.target.value as UntilChoice })}>
            {draft.keptUntil !== undefined && <option value="keep">Till {hhmm(draft.keptUntil)}</option>}
            <option value="none">Until I change it</option>
            <option value="30">30 min</option>
            <option value="60">1 hour</option>
            <option value="120">2 hours</option>
          </select>
        </div>
      </div>
    </>
  );
}
