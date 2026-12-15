import { MORE_EMOJIS, QUICK_EMOJIS } from '../../core/emoji';

const keepFocus = (e: { preventDefault(): void }): void => e.preventDefault();

/** Quick emoji row plus a ➕ button that opens the grouped "more" grid. Buttons never take focus from the input. */
export function EmojiRow(props: { onPick(emoji: string): void; moreOpen: boolean; onToggleMore(): void }): JSX.Element {
  const { onPick, moreOpen, onToggleMore } = props;
  const btn = (e: string): JSX.Element => (
    <button key={e} type="button" className="dk-emoji" aria-label={e} onMouseDown={keepFocus} onClick={() => onPick(e)}>{e}</button>
  );
  return (
    <div className="dk-emoji-wrap">
      <div className="dk-emoji-row">
        {QUICK_EMOJIS.map(btn)}
        <button
          type="button" className="dk-emoji" aria-label="More emojis" aria-expanded={moreOpen}
          onMouseDown={keepFocus} onClick={onToggleMore}
        >➕</button>
      </div>
      {moreOpen && (
        <div className="dk-emoji-grid" style={{ maxHeight: '104px', overflowY: 'auto' }}>
          {MORE_EMOJIS.map((g) => (
            <section key={g.group}>
              <h2>{g.group}</h2>
              <div className="dk-emoji-row">{g.emojis.map(btn)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
