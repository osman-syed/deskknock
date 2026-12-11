import { describe, it, expect } from 'vitest';
import {
  cleanText, STARTER_MESSAGES, isValidMessage, sanitizeMessages, classifyButton, typedReply,
} from '../../src/core/messages';

describe('messages', () => {
  it('cleanText strips control and bidi', () => {
    expect(cleanText('  a\u0000b‮c⁦d\n\t e\u007f ', 40)).toBe('a b c d e');
    expect(cleanText('a\n\nb   c', 40)).toBe('a b c');
    expect(cleanText('‮\u0001', 40)).toBe('');
  });
  it('cleanText caps with ellipsis', () => {
    const r = cleanText('x'.repeat(50), 40);
    expect(r.length).toBe(40);
    expect(r.endsWith('…')).toBe(true);
    expect(cleanText('x'.repeat(40), 40)).toBe('x'.repeat(40));
  });
  it('starter list is valid and exact', () => {
    expect(STARTER_MESSAGES).toEqual([
      { text: 'Hi 👋', replies: ['Hi back 👋', 'Busy · 5 min'] },
      { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'] },
      { text: 'Bored 😴', replies: ['Same 😅', 'Busy · 5 min'] },
      { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'] },
    ]);
    for (const m of STARTER_MESSAGES) expect(isValidMessage(m)).toBe(true);
  });
  it('isValidMessage rejects unclean/over-limit', () => {
    expect(isValidMessage({ text: 'a', replies: ['b'] })).toBe(true);
    expect(isValidMessage({ text: 'a\n', replies: ['b'] })).toBe(false);
    expect(isValidMessage({ text: 'x'.repeat(41), replies: ['b'] })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: [] })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: ['1', '2', '3', '4'] })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: ['x'.repeat(25)] })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: [1] })).toBe(false);
    expect(isValidMessage(null)).toBe(false);
  });
  it('classifyButton maps Coming, Busy · 5 min, other', () => {
    expect(classifyButton('Coming')).toEqual({ answer: 'coming' });
    expect(classifyButton('Busy · 5 min')).toEqual({ answer: 'busy5' });
    expect(classifyButton('Yes ☕')).toEqual({ answer: 'text', text: 'Yes ☕' });
  });
  it('typed reply is always text', () => {
    expect(typedReply('Coming')).toEqual({ answer: 'text', text: 'Coming' });
    expect(typedReply('   ')).toBeNull();
    expect((typedReply('y'.repeat(200)) as { text: string }).text.length).toBe(80);
  });
  it('sanitizeMessages caps at 10 and drops invalid', () => {
    const good = Array.from({ length: 12 }, (_, i) => ({ text: `m${i}`, replies: ['ok'] }));
    const out = sanitizeMessages([{ text: '', replies: ['a'] }, { text: 'a', replies: [] }, 5, ...good]);
    expect(out).toHaveLength(10);
    expect(out[0].text).toBe('m0');
    expect(sanitizeMessages('nope')).toEqual([]);
    expect(sanitizeMessages([{ text: ' a\n b ', replies: ['x', ' ', 'y‮'] }])).toEqual([{ text: 'a b', replies: ['x', 'y'] }]);
  });
});
