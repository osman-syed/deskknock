import { describe, it, expect } from 'vitest';
import {
  cleanText, STARTER_MESSAGES, isValidMessage, sanitizeMessages, classifyButton, typedReply,
  parseReply, parseOverlayAnswer, textLength, legacyLength, cleanLabel, clampText,
} from '../../src/core/messages';

describe('messages', () => {
  it('clampText keeps whole emojis', () => {
    expect(clampText('ab👍🏽', 3, false)).toBe('ab👍🏽');
    expect(clampText('ab👍🏽', 3, true)).toBe('ab');
  });
  it('clampText never exceeds MAX_TEXT_CODEPOINTS', () => {
    expect([...clampText('👨‍👩‍👧‍👦'.repeat(100), 100, false)].length).toBeLessThanOrEqual(400);
  });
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
  it('counts a multi-part emoji as one character', () => {
    expect(textLength('👍🏽👨‍💻❤️')).toBe(3);
    expect(legacyLength('👍🏽')).toBe(2);
  });
  it('cleanText cuts on whole emojis', () => {
    const s = 'a'.repeat(98) + '👨‍💻👨‍💻';
    expect(cleanText(s, 99)).toBe('a'.repeat(98) + '…');
    expect(cleanText('👨‍💻'.repeat(100), 100)).toBe('👨‍💻'.repeat(100));
  });
  it('accepts a 100-character saved message', () => {
    expect(isValidMessage({ text: 'x'.repeat(100), replies: ['ok'], pose: 'idle' })).toBe(true);
    expect(isValidMessage({ text: 'x'.repeat(101), replies: ['ok'], pose: 'idle' })).toBe(false);
  });
  it('keeps messages within MAX_TEXT_CODEPOINTS', () => {
    const fam = '👨‍👩‍👧‍👦'.repeat(60);
    expect(isValidMessage({ text: fam, replies: ['ok'], pose: 'idle' })).toBe(false);
    const c = cleanText(fam, 100);
    expect(legacyLength(c)).toBeLessThanOrEqual(400);
    expect(c.endsWith('…')).toBe(true);
    expect(isValidMessage({ text: c, replies: ['ok'], pose: 'idle' })).toBe(true);
    expect(sanitizeMessages([{ text: fam, replies: ['ok'] }])[0].text).toBe(c);
  });
  it('reply labels are limited in code points, cut on whole graphemes', () => {
    const l = '👍🏽'.repeat(24);
    expect(isValidMessage({ text: 'a', replies: [l], pose: 'idle' })).toBe(false);
    const c = cleanLabel(l, 24);
    expect(legacyLength(c)).toBeLessThanOrEqual(24);
    expect(c).toBe('👍🏽'.repeat(11) + '…');
    expect(isValidMessage({ text: 'a', replies: [c], pose: 'idle' })).toBe(true);
    expect(sanitizeMessages([{ text: 'a', replies: [l] }])[0].replies).toEqual([c]);
  });
  it('starter list is valid and exact', () => {
    expect(STARTER_MESSAGES).toEqual([
      { text: 'Hi 👋', replies: ['Hi back 👋', 'Busy · 5 min'], pose: 'wave' },
      { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' },
      { text: 'Bored 😴', replies: ['Same 😅', 'Busy · 5 min'], pose: 'yawn' },
      { text: 'Need help 🙏', replies: ['Coming', 'In 10 min'], pose: 'help' },
    ]);
    for (const m of STARTER_MESSAGES) expect(isValidMessage(m)).toBe(true);
  });
  it('isValidMessage rejects unclean/over-limit', () => {
    expect(isValidMessage({ text: 'a', replies: ['b'], pose: 'idle' })).toBe(true);
    expect(isValidMessage({ text: 'a\n', replies: ['b'], pose: 'idle' })).toBe(false);
    expect(isValidMessage({ text: 'x'.repeat(101), replies: ['b'], pose: 'idle' })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: [], pose: 'idle' })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: ['1', '2', '3', '4'], pose: 'idle' })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: ['x'.repeat(25)], pose: 'idle' })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: [1], pose: 'idle' })).toBe(false);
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
    expect((typedReply('y'.repeat(200)) as { text: string }).text.length).toBe(100);
  });
  it('sanitizeMessages caps at 10 and drops invalid', () => {
    const good = Array.from({ length: 12 }, (_, i) => ({ text: `m${i}`, replies: ['ok'] }));
    const out = sanitizeMessages([{ text: '', replies: ['a'] }, { text: 'a', replies: [] }, 5, ...good]);
    expect(out).toHaveLength(10);
    expect(out[0].text).toBe('m0');
    expect(sanitizeMessages('nope')).toEqual([]);
    expect(sanitizeMessages([{ text: ' a\n b ', replies: ['x', ' ', 'y‮'] }])).toEqual([{ text: 'a b', replies: ['x', 'y'], pose: 'idle' }]);
  });

  it('parseReply accepts well-formed replies and rebuilds them explicitly', () => {
    expect(parseReply({ answer: 'coming' })).toEqual({ answer: 'coming' });
    expect(parseReply({ answer: 'busy5', t: 'knock', id: 'x' })).toEqual({ answer: 'busy5' });
    expect(parseReply({ answer: 'dismissed' })).toEqual({ answer: 'dismissed' });
    expect(parseReply({ answer: 'text', text: 'Yes ☕' })).toEqual({ answer: 'text', text: 'Yes ☕' });
    expect(parseReply({ answer: 'text', text: ' a\n b ' })).toEqual({ answer: 'text', text: 'a b' });
    expect(parseReply({ answer: 'text', text: 'x'.repeat(150) })).toEqual({ answer: 'text', text: 'x'.repeat(99) + '…' });
  });
  it('parseReply rejects anything else', () => {
    for (const bad of [null, undefined, 'coming', 42, [], {}, { answer: 'nope' }, { answer: 'text' },
      { answer: 'text', text: '' }, { answer: 'text', text: ' \n\u202e ' }, { answer: 'text', text: 5 },
      { answer: 'toString' }, { answer: 'constructor' }]) {
      expect(parseReply(bad)).toBeNull();
    }
  });
  it('parseOverlayAnswer only accepts the current knock id', () => {
    expect(parseOverlayAnswer('k1', 'k1', { answer: 'coming' })).toEqual({ answer: 'coming' });
    expect(parseOverlayAnswer('k1', 'k2', { answer: 'coming' })).toBeNull();
    expect(parseOverlayAnswer(null, 'k1', { answer: 'coming' })).toBeNull();
    expect(parseOverlayAnswer('k1', 1, { answer: 'coming' })).toBeNull();
    expect(parseOverlayAnswer('k1', 'k1', { answer: 'text', text: '  ' })).toBeNull();
  });
});

describe('poses', () => {
  it('derives pose from starter text, else idle, keeps valid pose', () => {
    expect(sanitizeMessages([{ text: 'Coffee? ☕', replies: ['Yes ☕'] }])[0].pose).toBe('coffee');
    expect(sanitizeMessages([{ text: 'Lunch?', replies: ['ok'] }])[0].pose).toBe('idle');
    expect(sanitizeMessages([{ text: 'Lunch?', replies: ['ok'], pose: 'yawn' }])[0].pose).toBe('yawn');
    expect(sanitizeMessages([{ text: 'Lunch?', replies: ['ok'], pose: 'dance' }])[0].pose).toBe('idle');
  });
  it('starter poses', () => {
    expect(STARTER_MESSAGES.map((m) => m.pose)).toEqual(['wave', 'coffee', 'yawn', 'help']);
  });
  it('isValidMessage requires a valid pose', () => {
    expect(isValidMessage({ text: 'a', replies: ['b'] })).toBe(false);
    expect(isValidMessage({ text: 'a', replies: ['b'], pose: 'dance' })).toBe(false);
  });
});
