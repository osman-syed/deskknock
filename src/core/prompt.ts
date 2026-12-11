import { cleanText } from './messages';

/** Hard cap for any prompt input, whatever the caller asks for. */
export const MAX_PROMPT_LEN = 200;
const MAX_TITLE_LEN = 80;

export interface PromptOptions { title: string; placeholder: string; maxLength: number }

/** True if `id` (untrusted) names the knock currently shown. */
export function isCurrentKnock(currentId: string | null | undefined, id: unknown): id is string {
  return typeof id === 'string' && !!currentId && id === currentId;
}

/** Options as shown to the prompt window: clean one-line text, integer maxLength in 1..MAX_PROMPT_LEN. */
export function promptOptions(o: PromptOptions): PromptOptions {
  const n = Number.isFinite(o.maxLength) ? Math.floor(o.maxLength) : 1;
  return {
    title: cleanText(o.title, MAX_TITLE_LEN),
    placeholder: cleanText(o.placeholder, MAX_TITLE_LEN),
    maxLength: Math.min(MAX_PROMPT_LEN, Math.max(1, n)),
  };
}

/** Untrusted submitted text → cleaned and capped to maxLength, or null if not a non-empty string. */
export function parsePromptSubmit(text: unknown, maxLength: number): string | null {
  if (typeof text !== 'string') return null;
  return cleanText(text, maxLength) || null;
}
