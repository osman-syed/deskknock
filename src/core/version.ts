// Pure version helpers (no Node imports): the renderer uses these too.

/** Parses "x.y.z[-pre]" into numeric parts; null if not semver-like. */
export function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** True iff `appVersion` parses and is 0.5.0 or newer (understands 100-character, emoji-counted text). */
export function supportsLongText(appVersion: string): boolean {
  const v = parseVersion(appVersion);
  return v !== null && cmp(v, [0, 5, 0]) >= 0;
}
