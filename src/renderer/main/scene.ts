/** Pure helpers for the office-window scenery and the floor's wave budget. */

const SKIES = {
  morning: 'linear-gradient(180deg, #bfe0ff, #eaf5ff)',
  afternoon: 'linear-gradient(180deg, #9ccfff, #e3f2ff)',
  evening: 'linear-gradient(180deg, #ffc9a3, #ffeedd)',
  night: 'linear-gradient(180deg, #1f2a4d, #3d4a78)',
} as const;

/** Sky gradient for a local hour (0–23): morning 5–11, afternoon 11–17, evening 17–21, night otherwise. */
export function skyFor(hour: number): string {
  if (hour >= 5 && hour < 11) return SKIES.morning;
  if (hour >= 11 && hour < 17) return SKIES.afternoon;
  if (hour >= 17 && hour < 21) return SKIES.evening;
  return SKIES.night;
}

/** Small seeded PRNG (FNV-1a hash of the seed into mulberry32). */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Skyline buildings in percent of the strip (x, width, height), stable for a seed (the peerId). */
export function skylineRects(seed: string): { x: number; w: number; h: number }[] {
  const r = seeded(seed);
  const out: { x: number; w: number; h: number }[] = [];
  let x = 0;
  while (x < 100) {
    const w = Math.round((6 + r() * 10) * 10) / 10;
    const h = Math.round(30 + r() * 70);
    out.push({ x, w, h });
    x = Math.round((x + w + 1) * 10) / 10;
  }
  return out;
}

export const WAVE_GAP_MS = 6000;

/** At most one spontaneous wave per WAVE_GAP_MS across the floor: null while the gap runs or with nobody to pick. */
export function pickWaver(ids: string[], lastWaveAt: number, now: number, rand: () => number): string | null {
  if (now - lastWaveAt < WAVE_GAP_MS || ids.length === 0) return null;
  return ids[Math.min(ids.length - 1, Math.floor(rand() * ids.length))];
}
