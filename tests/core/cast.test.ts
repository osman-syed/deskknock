import { describe, it, expect } from 'vitest';
import {
  FRAMES, MESSAGE_POSES, isMessagePose, parseCast, isCharacterId, resolveCharacterId,
  ensureCharacterId, replyPose, framesFor, castUrl,
} from '../../src/core/cast';
import { FRAMES as SHEET_FRAMES } from '../../scripts/lib/sheet.mjs';

const cast = [{ id: 'c01', label: 'A' }, { id: 'c02', label: 'B' }];

describe('cast', () => {
  it('FRAMES matches the sheet script', () => { expect([...FRAMES]).toEqual(SHEET_FRAMES); });
  it('isMessagePose', () => {
    expect(MESSAGE_POSES).toHaveLength(7);
    expect(isMessagePose('wave')).toBe(true);
    expect(isMessagePose('dance')).toBe(false);
    expect(isMessagePose(3)).toBe(false);
  });
  it('isCharacterId', () => {
    expect(isCharacterId('c01')).toBe(true);
    expect(isCharacterId('C 1')).toBe(false);
    expect(isCharacterId('../x')).toBe(false);
    expect(isCharacterId('a'.repeat(33))).toBe(false);
    expect(isCharacterId(1)).toBe(false);
  });
  it('parseCast', () => {
    expect(parseCast({ characters: [{ id: 'c01', label: 'A' }, { id: 'C 1', label: 'B' }, { id: 'c01', label: 'dup' }] }))
      .toEqual([{ id: 'c01', label: 'A' }]);
    expect(parseCast({ characters: [{ id: 'c02', label: '' }, { id: 'c03', label: 'x'.repeat(41) }, { id: 'c04' }] })).toEqual([]);
    expect(parseCast(null)).toEqual([]);
    expect(parseCast('x')).toEqual([]);
    expect(parseCast({ characters: 5 })).toEqual([]);
  });
  it('resolveCharacterId', () => {
    expect(resolveCharacterId('c02', cast)).toBe('c02');
    expect(resolveCharacterId('c99', cast)).toBe('c01');
    expect(resolveCharacterId('../x', cast)).toBe('c01');
    expect(() => resolveCharacterId('c01', [])).toThrow();
  });
  it('ensureCharacterId', () => {
    expect(ensureCharacterId('c02', cast)).toEqual({ id: 'c02', changed: false });
    expect(ensureCharacterId(undefined, cast, () => 0.99)).toEqual({ id: 'c02', changed: true });
    expect(ensureCharacterId('zz', cast, () => 0)).toEqual({ id: 'c01', changed: true });
    expect(() => ensureCharacterId('c01', [])).toThrow();
  });
  it('replyPose / framesFor / castUrl', () => {
    expect(replyPose('coming')).toBe('thumbs');
    expect(replyPose('busy5')).toBe('onesec');
    expect(replyPose('text')).toBe('idle');
    expect(framesFor('wave')).toEqual(['wave1', 'wave2']);
    expect(framesFor('coffee')).toEqual(['coffee']);
    expect(castUrl('c01', 'idle.webp')).toBe('dkchar://cast/c01/idle.webp');
  });
});
