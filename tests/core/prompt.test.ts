import { describe, it, expect } from 'vitest';
import { isCurrentKnock, promptOptions, parsePromptSubmit, MAX_PROMPT_LEN, MAX_PROMPT_CHIPS, quickReplyChips, promptPeer } from '../../src/core/prompt';
import { MAX_MESSAGES, MAX_REPLIES, QUICK_REPLIES } from '../../src/core/messages';
import type { PeerView } from '../../src/core/peers';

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
  it('chip cap covers every saved message and every reply chip', () => {
    expect(MAX_PROMPT_CHIPS).toBe(Math.max(MAX_MESSAGES, MAX_REPLIES + QUICK_REPLIES.length));
    expect(MAX_PROMPT_CHIPS).toBeGreaterThanOrEqual(MAX_MESSAGES);
  });
  it('promptOptions strips control characters from context.said and caps replies at MAX_PROMPT_CHIPS', () => {
    const o = promptOptions({
      title: 'Reply to Stark', placeholder: 'Type a reply…', maxLength: 80,
      context: {
        mode: 'reply', peer: { name: 'Stark\u0007', characterId: 'bob', statusText: 'Available' },
        said: 'ha\u0000ha\nha', replies: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'],
      },
    });
    expect(o.context).toEqual({
      mode: 'reply', peer: { name: 'Stark', characterId: 'bob', statusText: 'Available' },
      said: 'ha ha ha', replies: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
    });
  });
  it('promptOptions keeps a null said, cleans saved messages, keeps all MAX_MESSAGES (caps at MAX_PROMPT_CHIPS) and fixes bad poses', () => {
    const peer = { name: 'Ali', characterId: 'bob', statusText: 'Busy' };
    expect(promptOptions({ title: 't', placeholder: '', maxLength: 80, context: { mode: 'reply', peer, said: null, replies: ['👍'] } }).context)
      .toEqual({ mode: 'reply', peer, said: null, replies: ['👍'] });
    const saved = Array.from({ length: 12 }, (_, i) => ({ text: `m${i}\n`, pose: i === 0 ? 'dance' : 'coffee' }));
    const o = promptOptions({ title: 't', placeholder: '', maxLength: 40, context: { mode: 'custom', peer, saved } as never });
    expect(o.context).toEqual({
      mode: 'custom', peer,
      saved: [{ text: 'm0', pose: 'idle' }, ...Array.from({ length: 9 }, (_, i) => ({ text: `m${i + 1}`, pose: 'coffee' }))],
    });
  });
  it('promptOptions drops a context with an invalid mode or peer', () => {
    const peer = { name: 'Ali', characterId: 'bob', statusText: 'Busy' };
    const base = { title: 't', placeholder: '', maxLength: 40 };
    for (const context of [
      { mode: 'evil', peer, said: null, replies: [] },
      { mode: 'reply', peer: null, said: null, replies: [] },
      { mode: 'reply', peer: { ...peer, characterId: '../x' }, said: null, replies: [] },
      { mode: 'custom', peer, saved: 'nope' },
      'reply',
    ]) {
      expect(promptOptions({ ...base, context } as never).context).toBeUndefined();
    }
    expect(promptOptions(base)).not.toHaveProperty('context');
  });
  it('quickReplyChips: the knock labels, then 👍 and 😂, deduped', () => {
    expect(quickReplyChips(['Coming', 'Busy · 5 min'])).toEqual(['Coming', 'Busy · 5 min', '👍', '😂']);
    expect(quickReplyChips(['Yes ☕', '👍', 'Yes ☕'])).toEqual(['Yes ☕', '👍', '😂']);
  });
  it('promptPeer: display name, character and the status line', () => {
    const now = 1_000_000_000;
    const p: PeerView = {
      peerId: 'p', name: ' Stark\n', appVersion: '', protocolVersion: 3, characterId: 'bob', online: true,
      compatible: true, paused: false, away: false, status: { kind: 'available' }, lastSeen: null,
    };
    expect(promptPeer(p, 'bob', now)).toEqual({ name: 'Stark', characterId: 'bob', statusText: 'Available' });
    expect(promptPeer({ ...p, status: { kind: 'meeting' } }, 'bob', now).statusText).toBe('In a meeting');
    expect(promptPeer({ ...p, paused: true }, 'bob', now).statusText).toBe('Paused');
    expect(promptPeer({ ...p, online: false, lastSeen: now - 5 * 60_000 }, 'bob', now).statusText).toBe('Last seen 5m ago');
  });
  it('promptOptions keeps legacy only when true and cleans the note', () => {
    const base = { title: 'x', placeholder: '', maxLength: 40 };
    expect(promptOptions({ ...base, legacy: true, note: ' Ali needs\nDeskKnock 0.5 ' })).toMatchObject({ legacy: true, note: 'Ali needs DeskKnock 0.5' });
    const o = promptOptions({ ...base, legacy: false });
    expect('legacy' in o).toBe(false);
    expect('note' in o).toBe(false);
    expect(promptOptions({ ...base, note: 'n'.repeat(300) }).note).toHaveLength(120);
  });
});
