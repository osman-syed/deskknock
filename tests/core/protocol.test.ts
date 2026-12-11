import { describe, it, expect } from 'vitest';
import { encode, decode, MAX_MESSAGE_BYTES, PROTOCOL_VERSION, type Message } from '../../src/core/protocol';
import { DEFAULT_CHARACTER } from '../../src/core/character';

const samples: Message[] = [
  { t: 'hello', peerId: 'p1', name: 'Ann', appVersion: '0.1.0', protocolVersion: PROTOCOL_VERSION, character: DEFAULT_CHARACTER, photoHash: null },
  { t: 'hello', peerId: 'p1', name: 'Ann', appVersion: '0.1.0', protocolVersion: PROTOCOL_VERSION, character: DEFAULT_CHARACTER, photoHash: 'abc' },
  { t: 'presence', paused: false, away: true },
  { t: 'knock', id: 'k1' },
  { t: 'knock', id: 'k2', message: { text: 'Coffee? ☕', replies: ['Yes ☕', 'Not now'], pose: 'coffee' } },
  { t: 'reply', id: 'k1', answer: 'text', text: 'Be right there' },
  { t: 'status', id: 'k1', state: 'queued' },
  { t: 'reply', id: 'k1', answer: 'busy5' },
  { t: 'cancel', id: 'k1' },
  { t: 'getPhoto' },
  { t: 'photo', hash: 'abc', pngBase64: 'AAAA' },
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
  it('decode rejects bad character in hello', () => {
    const bad = { ...samples[0], character: {} };
    expect(decode(JSON.stringify(bad))).toBeNull();
  });
  it('decode rejects non-object JSON', () => {
    for (const s of ['null', '42', '"x"', '[]']) expect(decode(s)).toBeNull();
  });

  it('PROTOCOL_VERSION is 2', () => {
    expect(PROTOCOL_VERSION).toBe(2);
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
    expect(bad({ text: 'x'.repeat(41), replies: ['a'] })).toBeNull();
    expect(bad({ text: 'a', replies: [] })).toBeNull();
    expect(bad({ text: 'a', replies: ['1', '2', '3', '4'] })).toBeNull();
    expect(bad({ text: 'a', replies: ['x'.repeat(25)] })).toBeNull();
    expect(bad({ text: 'a', replies: [5] })).toBeNull();
    expect(bad({ text: 'a', replies: [' '] })).toBeNull();
    expect(bad('str')).toBeNull();
    expect(bad(null)).toBeNull();
  });
  it('decode rejects text reply without text or over 80', () => {
    const r = (o: object) => decode(JSON.stringify({ t: 'reply', id: 'k', ...o }));
    expect(r({ answer: 'text' })).toBeNull();
    expect(r({ answer: 'text', text: '  ' })).toBeNull();
    expect(r({ answer: 'text', text: 'x'.repeat(81) })).toBeNull();
    expect(r({ answer: 'text', text: 'x'.repeat(80) })).not.toBeNull();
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
