export const FRAMES: string[]
export function keyGreen(rgba: Uint8Array): void
export function keyMagenta(rgba: Uint8Array): void
export function headAnchor(rgba: Uint8Array, w: number, h: number): { x: number; top: number } | null
export function checkCell(rgba: Uint8Array, w: number, h: number, index: number, bg?: 'green' | 'magenta'): string | null
export function clearTopBleed(rgba: Uint8Array, w: number, h: number): void
