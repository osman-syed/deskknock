import { describe, it, expect } from 'vitest';
import { encode, decode, MAX_MESSAGE_BYTES, PROTOCOL_VERSION, type Message } from '../../src/core/protocol';

const samples: Message[] = [
  { t: 'hello', peerId: 'p1', name: 'Ann', appVersion: '0.4.0', protocolVersion: PROTOCOL_VERSION, characterId: 'c01' },
  { t: 'presence', paused: false, away: true, status: { kind: 'available' } },
  { t: 'knock', id: 'k1' },
  { t: 'knock', id: 'k2', message: { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' } },
  { t: 'reply', id: 'k1', answer: 'text', text: 'Be right there' },
  { t: 'status', id: 'k1', state: 'queued' },
  { t: 'reply', id: 'k1', answer: 'busy5' },
  { t: 'cancel', id: 'k1' },
];

describe('protocol', () => {
  it('round-trips every message type', () => {
    for (const m of samples) expect(decode(encode(m))).toEqual(m);
  });
  it('decode rejects non-JSON', () => {
    expect(decode('{oops')).toBeNull();
  });
  it('decode rejects unknown type', () => {
    expect(decode('{"t":"explode"}')).toBeNull();
  });
  it('decode rejects missing fields', () => {
    expect(decode('{"t":"reply","id":"x"}')).toBeNull();
    expect(decode('{"t":"reply","id":"x","answer":"maybe"}')).toBeNull();
  });
  it('decode rejects oversized', () => {
    expect(decode('x'.repeat(MAX_MESSAGE_BYTES + 1))).toBeNull();
  });
  it('decodes a v3 hello with a characterId', () => {
    const h = { t: 'hello', peerId: 'p', name: 'N', appVersion: '0.4.0', protocolVersion: 3, characterId: 'c07' };
    expect(decode(JSON.stringify(h))).toEqual(h);
  });
  it('decodes a hello with a bad or missing characterId leniently as \'\'', () => {
    const base = { t: 'hello', peerId: 'p', name: 'N', appVersion: '0.4.0', protocolVersion: 3 };
    expect(decode(JSON.stringify({ ...base, characterId: '../x' }))).toEqual({ ...base, characterId: '' });
    expect(decode(JSON.stringify({ ...base, characterId: 5 }))).toEqual({ ...base, characterId: '' });
    expect(decode(JSON.stringify(base))).toEqual({ ...base, characterId: '' });
  });
  it('decodes a 0.3.x (v2) hello with characterId \'\' and protocolVersion 2', () => {
    const oldCharacter = { face: 'oval', skin: '#e8b58f', hair: 'short-2', hairColor: '#2b1d16', glasses: 'none', beard: 'none', shirt: '#3b6fe0' };
    const v2 = { t: 'hello', peerId: 'p', name: 'N', appVersion: '0.3.0', protocolVersion: 2, character: oldCharacter, photoHash: 'abc' };
    expect(decode(JSON.stringify(v2))).toEqual({ t: 'hello', peerId: 'p', name: 'N', appVersion: '0.3.0', protocolVersion: 2, characterId: '' });
  });
  it('still rejects a hello missing required fields', () => {
    expect(decode(JSON.stringify({ t: 'hello', peerId: 'p', name: 'N', appVersion: '0.4.0' }))).toBeNull();
    expect(decode(JSON.stringify({ t: 'hello', peerId: 5, name: 'N', appVersion: '0.4.0', protocolVersion: 3 }))).toBeNull();
  });
  it('encoded hello carries the fixed legacy fields 0.3.x needs to accept it', () => {
    const h: Message = { t: 'hello', peerId: 'p', name: 'N', appVersion: '0.4.0', protocolVersion: PROTOCOL_VERSION, characterId: 'c01' };
    const o = JSON.parse(encode(h));
    expect(o.character).toEqual({ face: 'oval', skin: '#e8b58f', hair: 'short-2', hairColor: '#2b1d16', glasses: 'none', beard: 'none', shirt: '#3b6fe0' });
    expect(o.photoHash).toBeNull();
    expect(o.characterId).toBe('c01');
    expect(decode(encode(h))).toEqual(h);
  });
  it('encode can add extra envelope fields', () => {
    const h: Message = { t: 'hello', peerId: 'p', name: 'N', appVersion: '0.4.0', protocolVersion: PROTOCOL_VERSION, characterId: 'c01' };
    const o = JSON.parse(encode(h, { re: true }));
    expect(o.re).toBe(true);
    expect(o.photoHash).toBeNull();
    expect(JSON.parse(encode({ t: 'cancel', id: 'k' }))).toEqual({ t: 'cancel', id: 'k' });
  });
  it('MAX_MESSAGE_BYTES is 16 KB', () => {
    expect(MAX_MESSAGE_BYTES).toBe(16 * 1024);
  });
  it('decode rejects the removed photo messages', () => {
    expect(decode(JSON.stringify({ t: 'photo', hash: 'abc', pngBase64: 'AAAA' }))).toBeNull();
    expect(decode(JSON.stringify({ t: 'getPhoto' }))).toBeNull();
  });
  it('decode rejects non-object JSON', () => {
    for (const s of ['null', '42', '"x"', '[]']) expect(decode(s)).toBeNull();
  });

  it('PROTOCOL_VERSION is 3', () => {
    expect(PROTOCOL_VERSION).toBe(3);
  });
  it('round-trips knock with message', () => {
    const m: Message = { t: 'knock', id: 'k', message: { text: 'Hi 👋', replies: ['Hi back 👋'], pose: 'wave' } };
    expect(decode(encode(m))).toEqual(m);
  });
  it('round-trips text reply', () => {
    const m: Message = { t: 'reply', id: 'k', answer: 'text', text: 'ok' };
    expect(decode(encode(m))).toEqual(m);
  });
  it('decode cleans incoming message text', () => {
    const raw = JSON.stringify({ t: 'knock', id: 'k', message: { text: ' Hi\n\u202E there ', replies: ['Ok\u0000'] } });
    expect(decode(raw)).toEqual({ t: 'knock', id: 'k', message: { text: 'Hi there', replies: ['Ok'], pose: 'idle' } });
  });
  it('decode rejects bad message knocks', () => {
    const bad = (message: unknown) => decode(JSON.stringify({ t: 'knock', id: 'k', message }));
    expect(bad({ text: '', replies: ['a'] })).toBeNull();
    expect(bad({ text: 'x'.repeat(101), replies: ['a'] })).toBeNull();
    expect(bad({ text: 'a', replies: [] })).toBeNull();
    expect(bad({ text: 'a', replies: ['1', '2', '3', '4'] })).toBeNull();
    expect(bad({ text: 'a', replies: ['x'.repeat(25)] })).toBeNull();
    expect(bad({ text: 'a', replies: [5] })).toBeNull();
    expect(bad({ text: 'a', replies: [' '] })).toBeNull();
    expect(bad('str')).toBeNull();
    expect(bad(null)).toBeNull();
  });
  it('decode rejects text reply without text or over 100', () => {
    const r = (o: object) => decode(JSON.stringify({ t: 'reply', id: 'k', ...o }));
    expect(r({ answer: 'text' })).toBeNull();
    expect(r({ answer: 'text', text: '  ' })).toBeNull();
    expect(r({ answer: 'text', text: 'x'.repeat(101) })).toBeNull();
    expect(r({ answer: 'text', text: 'x'.repeat(100) })).not.toBeNull();
  });
});

describe('grapheme limits', () => {
  const knock = (text: string) => decode(encode({ t: 'knock', id: 'k', message: { text, replies: ['ok'], pose: 'idle' } }));
  it('accepts a 100-grapheme knock message and rejects 101', () => {
    expect(knock('x'.repeat(100))).not.toBeNull();
    expect(knock('x'.repeat(101))).toBeNull();
    expect(knock('👨‍💻'.repeat(100))).not.toBeNull();
  });
  it('rejects a message over MAX_TEXT_CODEPOINTS even if under 100 graphemes', () => {
    expect(knock('👨‍👩‍👧‍👦'.repeat(60))).toBeNull();
  });
  it('accepts a 100-grapheme typed reply', () => {
    const r = (text: string) => decode(JSON.stringify({ t: 'reply', id: 'k', answer: 'text', text }));
    expect(r('👍🏽'.repeat(100))).not.toBeNull();
    expect(r('👍🏽'.repeat(101))).toBeNull();
  });
});

describe('reply labels', () => {
  it('are measured in code points like 0.4.x', () => {
    const k = (l: string) => decode(JSON.stringify({ t: 'knock', id: 'k', message: { text: 'a', replies: [l] } }));
    expect(k('x'.repeat(24))).not.toBeNull();
    expect(k('👍🏽'.repeat(12))).not.toBeNull();
    expect(k('👍🏽'.repeat(13))).toBeNull();
  });
});

describe('knock pose decode', () => {
  const k = (extra: object) => decode(JSON.stringify({ t: 'knock', id: 'k', message: { text: 'a', replies: ['b'], ...extra } }));
  it('defaults missing/invalid to idle, keeps valid', () => {
    expect(k({})).toEqual({ t: 'knock', id: 'k', message: { text: 'a', replies: ['b'], pose: 'idle' } });
    expect(k({ pose: 'dance' })).toEqual({ t: 'knock', id: 'k', message: { text: 'a', replies: ['b'], pose: 'idle' } });
    expect(k({ pose: 'help' })).toEqual({ t: 'knock', id: 'k', message: { text: 'a', replies: ['b'], pose: 'help' } });
  });
});

describe('presence status', () => {
  it('without status decodes as available', () => {
    expect(decode('{"t":"presence","paused":false,"away":false}')).toEqual({ t: 'presence', paused: false, away: false, status: { kind: 'available' } });
  });
  it('meeting status round-trips', () => {
    const m: Message = { t: 'presence', paused: false, away: false, status: { kind: 'meeting', until: 1_700_000_000_000 } };
    expect(decode(encode(m))).toEqual(m);
  });
  it('invalid kind decodes as available', () => {
    expect(decode('{"t":"presence","paused":false,"away":false,"status":{"kind":"../x"}}'))
      .toEqual({ t: 'presence', paused: false, away: false, status: { kind: 'available' } });
  });
});
