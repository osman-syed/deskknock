import { describe, it, expect } from 'vitest';
import { isCurrentKnock, promptOptions, parsePromptSubmit, MAX_PROMPT_LEN } from '../../src/core/prompt';

describe('prompt helpers', () => {
  it('isCurrentKnock requires a string id equal to the shown knock', () => {
    expect(isCurrentKnock('k1', 'k1')).toBe(true);
    expect(isCurrentKnock('k1', 'k2')).toBe(false);
    expect(isCurrentKnock(null, 'k1')).toBe(false);
    expect(isCurrentKnock(undefined, undefined)).toBe(false);
    expect(isCurrentKnock('k1', 1)).toBe(false);
    expect(isCurrentKnock('', '')).toBe(false);
  });
  it('promptOptions cleans title/placeholder and clamps maxLength', () => {
    expect(promptOptions({ title: ' Reply to\nSara ', placeholder: 'Type a reply', maxLength: 80 }))
      .toEqual({ title: 'Reply to Sara', placeholder: 'Type a reply', maxLength: 80 });
    expect(promptOptions({ title: 'x', placeholder: '', maxLength: 0 }).maxLength).toBe(1);
    expect(promptOptions({ title: 'x', placeholder: '', maxLength: 10_000 }).maxLength).toBe(MAX_PROMPT_LEN);
    expect(promptOptions({ title: 'x', placeholder: '', maxLength: 12.7 }).maxLength).toBe(12);
    expect(promptOptions({ title: 'x', placeholder: '', maxLength: NaN }).maxLength).toBe(1);
  });
  it('parsePromptSubmit accepts non-empty strings, cleaned and capped', () => {
    expect(parsePromptSubmit(' on my\nway ', 80)).toBe('on my way');
    expect(parsePromptSubmit('x'.repeat(100), 80)).toBe('x'.repeat(79) + '…');
    for (const bad of ['', '  \n ', '‮', null, undefined, 5, {}, ['a']]) {
      expect(parsePromptSubmit(bad, 80)).toBeNull();
    }
  });
});
