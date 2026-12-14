import type { AppState } from '../../../core/appState';
import type { KnockMessage } from '../../../core/messages';
import { effectiveStatus, type MyStatus, type StatusKind } from '../../../core/status';

/** "Until" choices: keep the end time the status already had, none, or minutes from Save. */
export type UntilChoice = 'keep' | 'none' | '30' | '60' | '120';

/** Everything the panel edits. Seeded once when the panel opens; only Save applies it. */
export interface Draft {
  name: string;
  /** Chime on (= !muted). */
  chime: boolean;
  paused: boolean;
  autostart: boolean;
  port: string;
  manual: string;
  messages: KnockMessage[];
  /** Set by a quick-pick click; null keeps whatever character is current (the picker may change it meanwhile). */
  characterId: string | null;
  statusKind: StatusKind;
  until: UntilChoice;
  /** The end time 'keep' refers to (the seeded status's), if any. */
  keptUntil: number | undefined;
}

export type SetDraft = (patch: Partial<Draft>) => void;

export function seedDraft(state: AppState, now: number): Draft {
  const s = state.settings;
  const status = effectiveStatus(s.myStatus, now);
  return {
    name: s.name, chime: !s.muted, paused: s.paused, autostart: state.autostart.enabled,
    port: String(s.port), manual: s.manualPeers.join('\n'), messages: s.messages,
    characterId: null,
    statusKind: status.kind,
    until: status.until !== undefined ? 'keep' : 'none',
    keptUntil: status.until,
  };
}

export function draftStatus(d: Draft, now: number): MyStatus {
  if (d.statusKind === 'available') return { kind: 'available' };
  if (d.until === 'keep' && d.keptUntil !== undefined) return { kind: d.statusKind, until: d.keptUntil };
  if (d.until === 'none' || d.until === 'keep') return { kind: d.statusKind };
  return { kind: d.statusKind, until: now + Number(d.until) * 60_000 };
}

export function portValid(port: string): boolean {
  const n = Number(port);
  return port.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 65535;
}

export function messagesValid(messages: readonly KnockMessage[]): boolean {
  return messages.every((m) => m.text.trim() !== '' && m.replies.some((r) => r.trim() !== ''));
}
