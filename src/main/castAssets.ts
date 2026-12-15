import { net, protocol } from 'electron';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FRAMES, isCharacterId, parseCast, type CastEntry } from '../core/cast';

export const charactersDir = (isPackaged: boolean, resourcesPath: string, appPath: string): string =>
  isPackaged ? join(resourcesPath, 'characters') : join(appPath, 'resources', 'characters');

const FILE_RE = new RegExp(`^(?:(?:${FRAMES.join('|')})\\.webp|face32\\.png|face64\\.png)$`);

export function resolveCastFile(dir: string, url: string): string | null {
  const m = /^dkchar:\/\/cast\/([^/?#]+)\/([^/?#]+)$/.exec(url);
  if (!m) return null;
  const [, id, file] = m;
  if (!isCharacterId(id) || !FILE_RE.test(file)) return null;
  return join(dir, id, file);
}

export function loadCast(dir: string): CastEntry[] {
  try {
    return parseCast(JSON.parse(readFileSync(join(dir, 'cast.json'), 'utf8')));
  } catch {
    return [];
  }
}

export function registerCastScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'dkchar', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}

export function handleCastProtocol(dir: string): void {
  protocol.handle('dkchar', (req) => {
    const path = resolveCastFile(dir, req.url);
    if (!path) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(path).toString());
  });
}
