/** The quick emoji row of the message box, in order. */
export const QUICK_EMOJIS: readonly string[] = ['☕', '🍕', '👍', '😂', '🙏', '🎉', '⏰', '👀', '✅', '❤️', '😅', '🔥', '💡', '🤝', '🍔', '🏃'];

/** The "more" grid: four labelled groups, no duplicates. */
export const MORE_EMOJIS: readonly {
  group: 'Smileys' | 'Gestures' | 'Food & drink' | 'Work & objects';
  emojis: readonly string[];
}[] = [
  { group: 'Smileys', emojis: [
    '😀', '😃', '😄', '😁', '😆', '🥹', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋', '😎', '🤓', '🤔', '🫡', '😐',
    '🙄', '😬', '😴', '🥱', '😮', '😢', '😭', '😤', '😱', '🤯', '🥳', '🤗',
  ] },
  { group: 'Gestures', emojis: [
    '👋', '🤚', '✋', '👌', '✌️', '🤞', '🤟', '🤙', '👈', '👉', '👆', '👇', '☝️', '👎', '👏', '🙌', '💪', '🫶',
  ] },
  { group: 'Food & drink', emojis: [
    '🍎', '🍌', '🍇', '🍓', '🍉', '🥑', '🥕', '🌽', '🥐', '🍞', '🧀', '🍳', '🥓', '🌭', '🌮', '🍟', '🥗', '🍝', '🍜', '🍣',
    '🍦', '🍩', '🍪', '🎂', '🍫', '🍿', '🍺', '🥤', '🍵', '🧃',
  ] },
  { group: 'Work & objects', emojis: [
    '💻', '⌨️', '🖱️', '📱', '📞', '📧', '📅', '📌', '📎', '📝', '📊', '📈', '🔍', '🔒', '🔑', '🛠️', '⚙️', '🚀', '🎯', '🏆',
    '📣', '🔔', '⏳', '🧠', '🐛', '🚧', '🎧', '🌱',
  ] },
];

/** Replace value[start, end) with `emoji`; the caret lands after it. Indexes are UTF-16 (as selectionStart). */
export function insertAt(value: string, start: number, end: number, emoji: string): { value: string; caret: number } {
  const lo = Math.max(0, Math.min(start, end, value.length));
  const hi = Math.min(value.length, Math.max(start, end));
  return { value: value.slice(0, lo) + emoji + value.slice(hi), caret: lo + emoji.length };
}
