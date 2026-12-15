import { describe, it, expect } from 'vitest';
import { QUICK_EMOJIS, MORE_EMOJIS, insertAt } from '../../src/core/emoji';

describe('emoji', () => {
  it('quick row is the 16 from the spec', () => {
    expect(QUICK_EMOJIS).toEqual(['☕','🍕','👍','😂','🙏','🎉','⏰','👀','✅','❤️','😅','🔥','💡','🤝','🍔','🏃']);
  });
  it('more grid has 4 labelled groups, ~100 emojis, no duplicates', () => {
    const all = MORE_EMOJIS.flatMap((g) => g.emojis);
    expect(MORE_EMOJIS.map((g) => g.group)).toEqual(['Smileys','Gestures','Food & drink','Work & objects']);
    expect(all.length).toBeGreaterThanOrEqual(90); expect(all.length).toBeLessThanOrEqual(120);
    expect(new Set(all).size).toBe(all.length);
  });
  it('insertAt replaces the selection and puts the caret after the emoji', () => {
    expect(insertAt('hello world', 6, 11, '🎉')).toEqual({ value: 'hello 🎉', caret: 8 });
    expect(insertAt('hi', 2, 2, '👍🏽')).toEqual({ value: 'hi👍🏽', caret: 6 });
  });
});
