import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('electron', () => ({ protocol: {}, net: {} }));

import { charactersDir, resolveCastFile, loadCast } from '../../src/main/castAssets';

describe('charactersDir', () => {
  it('uses resourcesPath when packaged', () => {
    expect(charactersDir(true, '/res', '/app')).toBe(join('/res', 'characters'));
  });
  it('uses the app path in dev', () => {
    expect(charactersDir(false, '/res', '/app')).toBe(join('/app', 'resources', 'characters'));
  });
});

describe('loadCast', () => {
  it('reads cast.json', () => {
    const d = mkdtempSync(join(tmpdir(), 'cast-'));
    writeFileSync(join(d, 'cast.json'), JSON.stringify({ characters: [{ id: 'c01', label: 'Hi' }] }));
    expect(loadCast(d)).toEqual([{ id: 'c01', label: 'Hi' }]);
  });
  it('returns [] when missing', () => {
    expect(loadCast(join(tmpdir(), 'no-such-cast-dir-xyz'))).toEqual([]);
  });
});

describe('resolveCastFile', () => {
  const dir = '/d';
  it('resolves frames and faces', () => {
    expect(resolveCastFile(dir, 'dkchar://cast/c01/idle.webp')).toBe(join(dir, 'c01', 'idle.webp'));
    expect(resolveCastFile(dir, 'dkchar://cast/c01/face64.png')).toBe(join(dir, 'c01', 'face64.png'));
    expect(resolveCastFile(dir, 'dkchar://cast/c01/face32.png')).toBe(join(dir, 'c01', 'face32.png'));
  });
  it.each([
    'dkchar://cast/../etc/passwd',
    'dkchar://cast/c01/%2e%2e%2fx.webp',
    'dkchar://cast/c01/dance.webp',
    'dkchar://cast/c01/idle.webp?x=1',
    'dkchar://other/c01/idle.webp',
    'file:///etc/passwd',
    'dkchar://cast/C01/idle.webp',
    'not a url',
  ])('rejects %s', (u) => {
    expect(resolveCastFile(dir, u)).toBeNull();
  });
});
