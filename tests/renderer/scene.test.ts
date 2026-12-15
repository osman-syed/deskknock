import { describe, it, expect } from 'vitest';
import { pickWaver, skyFor, skylineRects } from '../../src/renderer/main/scene';

describe('scene', () => {
  it('skyFor gives distinct gradients for morning, afternoon, evening and night', () => {
    const skies = [8, 14, 19, 23].map(skyFor);
    expect(new Set(skies).size).toBe(4);
    for (const s of skies) expect(s).toMatch(/^linear-gradient\(/);
  });
  it('skyFor maps early hours to night and wraps', () => {
    expect(skyFor(2)).toBe(skyFor(23));
    expect(skyFor(9)).toBe(skyFor(8));
  });
  it('skylineRects is stable per seed and differs between seeds', () => {
    expect(skylineRects('a')).toEqual(skylineRects('a'));
    expect(skylineRects('a')).not.toEqual(skylineRects('b'));
    const r = skylineRects('peer-1');
    expect(r.length).toBeGreaterThan(3);
    for (const b of r) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x).toBeLessThan(100);
      expect(b.w).toBeGreaterThan(0);
      expect(b.h).toBeGreaterThan(0);
      expect(b.h).toBeLessThanOrEqual(100);
    }
  });
  it('wave scheduler picks at most one per tick', () => {
    expect(pickWaver(['a', 'b'], 0, 5999, () => 0)).toBeNull();
    expect(pickWaver(['a', 'b'], 0, 6000, () => 0.9)).toBe('b');
    expect(pickWaver(['a', 'b'], 0, 6000, () => 0)).toBe('a');
    expect(pickWaver([], 0, 60_000, () => 0.5)).toBeNull();
  });
});
