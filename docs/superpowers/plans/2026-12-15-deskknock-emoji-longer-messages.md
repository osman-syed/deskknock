# Emoji row and longer messages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let people add emojis from a quick row and send messages and typed replies up to 100 characters, without ever losing a knock to a teammate on an older version.

**Architecture:** Text length moves from code points to graphemes (`Intl.Segmenter`) in `src/core/messages.ts`, so an emoji counts as 1 and is never split. A teammate's `appVersion` (already in every hello) decides whether they accept long text; for older peers every send path keeps their legacy limit, measured the legacy way (code points). The emoji row is one shared React component used by the prompt window and Settings.

**Tech Stack:** Electron 33, React 18, TypeScript, Vitest + jsdom + Testing Library, electron-builder `.deb`.

**Spec:** `docs/superpowers/specs/2026-12-15-deskknock-emoji-longer-messages-design.md`

## Global Constraints

- Messages: max **100** characters (graphemes). Typed replies: max **100**. Reply-button labels (`MAX_REPLY_LABEL_LEN` = 24) are unchanged.
- An emoji counts as 1 character, including multi-part ones (👍🏽, 👨‍💻, ❤️); no counter, limit or cleaning step ever splits one.
- Quick row, in this order: ☕ 🍕 👍 😂 🙏 🎉 ⏰ 👀 ✅ ❤️ 😅 🔥 💡 🤝 🍔 🏃, then ➕.
- ➕ opens a "more" grid of about 100 emojis in labelled groups (Smileys, Gestures, Food & drink, Work & objects), with no search; ➕ again or Esc closes it (Esc closes the grid, not the box).
- Clicking an emoji inserts it at the cursor (replacing any selection) and keeps focus in the field.
- The row appears in: the custom message box, the "Reply to …" box, and Settings → Messages (a 😊 button beside each message field opens the row and grid as a popover).
- Short-only peer = hello `appVersion` < 0.5.0 (or unparseable). Their limits: message **40**, typed reply **80**, both measured in **code points** (`[...s].length`), which is how 0.4.x receivers check.
- For a short-only peer, the message box shows exactly: `<Name> needs DeskKnock 0.5 for longer messages.` (`<Name>` display-safe).
- For a short-only peer, saved messages longer than 40 code points appear disabled in the tray and ▾ menus, with ` (needs update)` after the label.
- Main never sends a message or typed reply over the receiver's limit (send guard, not just UI).
- `PROTOCOL_VERSION` stays 3. Version **0.5.0**. Keep the 0.4.1 installer start/restart behaviour.
- Menu labels longer than 40 characters are shortened with "…" for display only; the full text is still sent.
- The overlay bubble (250 px wide) fits 100 characters without covering the character's face.
- No co-author tags in commits. Never open, print or commit `team.json`.

## Review Focus

1. Legacy counting: 30 × 👍🏽 is 30 graphemes but 60 code points; to a 0.4.x peer it must be refused (box limit and send guard), never sent and silently dropped. Pinned in Task 2's guard test.
2. Typing past the limit while an IME composition is active (or pasting a long string) must not split an emoji or exceed the limit. Pinned in Task 3's paste test.
3. Esc while the more-grid is open closes the grid only; Esc again closes the box. Pinned in Task 4.
4. A hostile peer sends 100 graphemes made of very long ZWJ sequences: the decoder caps raw size too (code points ≤ `MAX_TEXT_CODEPOINTS` = 400). Pinned in Task 1's protocol test.
5. Inserting an emoji when the field has a selection replaces the selection, and the caret lands after the emoji. Pinned in Task 4's `insertAt` tests.

---

### Task 1: Grapheme-based text limits and the long-text version check

**Files:**
- Modify: `src/core/messages.ts`, `src/core/protocol.ts`, `src/core/peers.ts` (export the version helpers)
- Test: `tests/core/messages.test.ts`, `tests/core/protocol.test.ts`, `tests/core/peers.test.ts`

**Interfaces:**
- Produces (in `src/core/messages.ts`):
  - `MAX_MESSAGE_LEN = 100`, `MAX_TYPED_REPLY_LEN = 100`, `LEGACY_MESSAGE_LEN = 40`, `LEGACY_TYPED_REPLY_LEN = 80`, `MAX_TEXT_CODEPOINTS = 400`
  - `graphemes(s: string): string[]` (via `Intl.Segmenter(undefined, { granularity: 'grapheme' })`)
  - `textLength(s: string): number` = `graphemes(s).length`
  - `legacyLength(s: string): number` = `[...s].length`
  - `cleanText(s, max)`: same contract as today, but counts and cuts on graphemes (the cut adds '…' and never splits a grapheme)
- Produces (in `src/core/peers.ts`): `export function supportsLongText(appVersion: string): boolean` (true iff it parses and is ≥ 0.5.0); export `parseVersion` and `cmp` if useful.

- [ ] **Step 1: Write failing tests**

```ts
// messages.test.ts
it('counts a multi-part emoji as one character', () => {
  expect(textLength('👍🏽👨‍💻❤️')).toBe(3);
  expect(legacyLength('👍🏽')).toBe(2);
});
it('cleanText cuts on whole emojis', () => {
  const s = 'a'.repeat(98) + '👨‍💻👨‍💻';
  expect(cleanText(s, 99)).toBe('a'.repeat(98) + '…');
  expect(cleanText('👨‍💻'.repeat(100), 100)).toBe('👨‍💻'.repeat(100));
});
it('accepts a 100-character saved message', () => {
  expect(isValidMessage({ text: 'x'.repeat(100), replies: ['ok'], pose: 'idle' })).toBe(true);
  expect(isValidMessage({ text: 'x'.repeat(101), replies: ['ok'], pose: 'idle' })).toBe(false);
});
// protocol.test.ts
it('accepts a 100-grapheme knock message and rejects 101', ...);
it('rejects a message over MAX_TEXT_CODEPOINTS even if under 100 graphemes', () => {
  // 60 family emojis: 60 graphemes, 420 code points
  expect(decode(encode({ t: 'knock', id: 'k', message: { text: '👨‍👩‍👧'.repeat(60), replies: ['ok'], pose: 'idle' } }))).toBeNull();
});
it('accepts a 100-grapheme typed reply', ...);
// peers.test.ts
it('supportsLongText', () => {
  expect(supportsLongText('0.5.0')).toBe(true);
  expect(supportsLongText('1.0.0')).toBe(true);
  expect(supportsLongText('0.4.1')).toBe(false);
  expect(supportsLongText('')).toBe(false);
  expect(supportsLongText('garbage')).toBe(false);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/core` and confirm the new tests fail.
- [ ] **Step 3: Implement.** In `protocol.ts`, `strict(v, max)` accepts iff it is non-empty, `textLength(c) <= max` and `legacyLength(c) <= MAX_TEXT_CODEPOINTS`. Update existing tests that pinned 40 or 80 to the new limits. Starter messages are unchanged.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`; all pass.
- [ ] **Step 5: Commit** `feat: 100-character messages and replies, counted per emoji`.

### Task 2: Short-only peers. Send guard, menus and reply limit

**Files:**
- Modify: `src/core/knockGuard.ts`, `src/core/trayItems.ts`, `src/main/tray.ts`, `src/main/app.ts` (`knockWith`, `openCustom`), `src/main/overlay.ts` (`openReplyPrompt`), `src/core/prompt.ts` (`PromptOptions`), `src/renderer/main/KnockButton.tsx` + its caller `OfficeCard.tsx`
- Test: `tests/core/knockGuard.test.ts`, `tests/core/trayItems.test.ts`, `tests/core/prompt.test.ts`, `tests/renderer/KnockButton.test.tsx`

**Interfaces:**
- Consumes: Task 1's `supportsLongText`, `legacyLength`, `LEGACY_MESSAGE_LEN`, `LEGACY_TYPED_REPLY_LEN`.
- Produces:
  - `KnockRefusal` gains `'tooLong'`; `refusalText('tooLong', name)` = `` `${name} needs DeskKnock 0.5 for longer messages.` ``
  - `fitsPeer(text: string, peer: Pick<PeerView,'appVersion'>, kind: 'message' | 'reply'): boolean`, in `knockGuard.ts` (long-text peers: `textLength` ≤ 100; short-only: `legacyLength` ≤ 40 for a message, ≤ 80 for a reply)
  - `PromptOptions` gains `legacy?: boolean` (the counter and limit use code points) and `note?: string` (one line shown under the field). `promptOptions()` cleans `note` with `cleanText(note, 120)` and keeps `legacy` only if it is `true`.
  - `TrayChoice` `'message'` variant gains `enabled: boolean`; `trayTeammateItems` sets it from `fitsPeer(m.text, peer, 'message')` and appends ` (needs update)` to the label when it is false; labels are display-shortened with `cleanText(label, 40)` before the suffix.
  - `KnockButton` gets `longText: boolean`; saved messages that don't fit render `disabled` with ` (needs update)`.

- [ ] **Step 1: Write failing tests**

```ts
// knockGuard.test.ts
it('refuses 30 skin-tone thumbs to a 0.4.1 peer (60 code points)', () => {
  expect(fitsPeer('👍🏽'.repeat(30), { appVersion: '0.4.1' }, 'message')).toBe(false);
  expect(fitsPeer('👍🏽'.repeat(20), { appVersion: '0.4.1' }, 'message')).toBe(true);
  expect(fitsPeer('👍🏽'.repeat(30), { appVersion: '0.5.0' }, 'message')).toBe(true);
  expect(fitsPeer('x'.repeat(80), { appVersion: '0.4.1' }, 'reply')).toBe(true);
  expect(fitsPeer('x'.repeat(81), { appVersion: '0.4.1' }, 'reply')).toBe(false);
});
it('refusalText tooLong', () => {
  expect(refusalText('tooLong', 'Stark')).toBe('Stark needs DeskKnock 0.5 for longer messages.');
});
// trayItems.test.ts
it('disables a long saved message for a 0.4.x peer', () => {
  // peer appVersion '0.4.1', message text of 50 chars → choice enabled false, label ends ' (needs update)'
});
it('keeps a long saved message enabled for a 0.5.0 peer and shortens its label to 40 with …', ...);
// KnockButton.test.tsx
it('renders a too-long saved message disabled with (needs update) when longText is false', ...);
```

- [ ] **Step 2: Run** the four test files; confirm the failures.
- [ ] **Step 3: Implement.**
  - `knockWith(peerId, message)`: after `knockRefusal`, if a message is present and `!fitsPeer(message.text, p, 'message')`, return `{ ok: false, reason: 'tooLong' }`. This covers the tray, the ▾ menu, the prompt and IPC.
  - `openCustom`: for a short-only peer, pass `maxLength: LEGACY_MESSAGE_LEN`, `legacy: true` and `note: refusalText('tooLong', name)`; otherwise `maxLength: MAX_MESSAGE_LEN`. The saved chips stay visible, and a too-long chip is refused inline by `knockWith`.
  - `openReplyPrompt`: if `this.knockFrom` is short-only, use `maxLength: LEGACY_TYPED_REPLY_LEN` with `legacy: true`; in the `typedReply` path, drop a reply that fails `fitsPeer(…, 'reply')` (the box already prevents it).
  - `tray.ts`: pass `enabled: c.kind !== 'message' || c.enabled` to the menu item.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat: teammates on 0.4.x keep the old limits; nothing is sent that they would drop`.

### Task 3: Prompt counts per emoji, shows the note, fits 100 characters on screen

**Files:**
- Modify: `src/renderer/prompt/Prompt.tsx`, `src/renderer/main/settings/MessagesSection.tsx`, `src/renderer/overlay/Overlay.tsx` (bubble fit only)
- Test: `tests/renderer/Prompt.test.tsx`, `tests/renderer/SettingsPanel.test.tsx`, `tests/renderer/Overlay.test.tsx`

**Interfaces:**
- Consumes: `textLength`, `legacyLength` (Task 1); `PromptOptions.legacy`, `PromptOptions.note` (Task 2).
- Produces: `clampText(s: string, max: number, legacy: boolean): string` in `src/core/messages.ts` (longest prefix of whole graphemes that fits by the chosen measure; no '…').

- [ ] **Step 1: Write failing tests**

```ts
// messages.test.ts
it('clampText keeps whole emojis', () => {
  expect(clampText('ab👍🏽', 3, false)).toBe('ab👍🏽');
  expect(clampText('ab👍🏽', 3, true)).toBe('ab');
});
// Prompt.test.tsx
it('counter counts an emoji as 1', () => { /* type 'hi 👍🏽' → shows '4 / 100' */ });
it('legacy prompt counts code points and shows the note', () => {
  /* options { maxLength: 40, legacy: true, note: 'Stark needs DeskKnock 0.5 for longer messages.' } → '👍🏽' shows '2 / 40' and the note text is visible */
});
it('pasting past the limit keeps whole emojis and stops at the limit', () => {
  /* maxLength 5, paste 'abcd👨‍💻👨‍💻' → value 'abcd👨‍💻' */
});
// SettingsPanel.test.tsx
it('message field accepts 100 characters and counts emojis as 1', ...);
// Overlay.test.tsx
it('shows a 100-character message in full in the bubble', ...);
```

- [ ] **Step 2: Run** them; confirm the failures.
- [ ] **Step 3: Implement.** Remove the HTML `maxLength` attribute from the prompt input and the Settings message input (it counts UTF-16 units). Apply `clampText` in `onChange`, but not while `e.nativeEvent.isComposing` is true: clamp on `compositionend` instead. The counter shows `textLength`, or `legacyLength` when `legacy` is set. Render `note` as a small grey line under the field. In the overlay bubble, make 100 characters fit: wrap with `overflow-wrap:anywhere`, and use a smaller font only when the text is over 60 characters. The face must stay clear.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat: message box counts per emoji and fits 100 characters`.

### Task 4: Emoji row and more-grid in the message box

**Files:**
- Create: `src/core/emoji.ts`, `src/renderer/shared/EmojiRow.tsx`
- Modify: `src/renderer/prompt/Prompt.tsx`, `src/main/prompt.ts` (`SIZE` height 360 → 420)
- Test: `tests/core/emoji.test.ts`, `tests/renderer/EmojiRow.test.tsx`, `tests/renderer/Prompt.test.tsx`

**Interfaces:**
- Produces:
  - `QUICK_EMOJIS: readonly string[]`: exactly the 16 from Global Constraints, in that order
  - `MORE_EMOJIS: readonly { group: 'Smileys' | 'Gestures' | 'Food & drink' | 'Work & objects'; emojis: readonly string[] }[]` (about 100 in total, no duplicates of each other; work-appropriate)
  - `insertAt(value: string, start: number, end: number, emoji: string): { value: string; caret: number }` (start and end are UTF-16 indexes, as `selectionStart` gives them)
  - `EmojiRow(props: { onPick(emoji: string): void; moreOpen: boolean; onToggleMore(): void }): JSX.Element`: renders the 16 buttons (`aria-label` = the emoji), a ➕ button (`aria-label="More emojis"`, `aria-expanded`), and, when `moreOpen`, the grouped grid (each group with a visible heading) inside a box with `max-height:140px; overflow-y:auto`. Buttons use `onMouseDown={e => e.preventDefault()}` so the input keeps focus.

- [ ] **Step 1: Write failing tests**

```ts
// emoji.test.ts
it('quick row is the 16 from the spec', () => {
  expect(QUICK_EMOJIS).toEqual(['☕','🍕','👍','😂','🙏','🎉','⏰','👀','✅','❤️','😅','🔥','💡','🤝','🍔','🏃']);
});
it('more grid has 4 labelled groups, ~100 emojis, no duplicates', () => {
  const all = MORE_EMOJIS.flatMap((g) => g.emojis);
  expect(MORE_EMOJIS.map((g) => g.group)).toEqual(['Smileys','Gestures','Food & drink','Work & objects']);
  expect(all.length).toBeGreaterThanOrEqual(90); expect(all.length).toBeLessThanOrEqual(120);
  expect(new Set(all).size).toBe(all.length);
});
it('insertAt replaces the selection and puts the caret after the emoji', () => {
  expect(insertAt('hello world', 6, 11, '🎉')).toEqual({ value: 'hello 🎉', caret: 8 });
  expect(insertAt('hi', 2, 2, '👍🏽')).toEqual({ value: 'hi👍🏽', caret: 6 });
});
// Prompt.test.tsx
it('clicking 👍 inserts at the cursor and keeps focus', ...);
it('emoji insert respects the limit (no insert when it would exceed)', ...);
it('➕ opens the grid; Esc closes the grid but not the box; Esc again cancels', ...);
it('the row shows in custom and reply modes', ...);
```

- [ ] **Step 2: Run** them; confirm the failures.
- [ ] **Step 3: Implement.** In `Prompt.tsx`, render `EmojiRow` under the field whenever the prompt has a context. A pick calls `insertAt` with the input's selection, then `clampText`; if the result would be unchanged because the text is full, nothing is inserted. Then set the caret and refocus. The root `onKeyDown` Esc handler closes the grid first, if it is open. Bump the window height to 420 in `src/main/prompt.ts`.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat: emoji row and more-grid in the message box`.

### Task 5: Emoji popover in Settings → Messages, version 0.5.0, docs

**Files:**
- Modify: `src/renderer/main/settings/MessagesSection.tsx`, `package.json` (version `0.5.0`), `docs/INSTALL.md`, `docs/MANUAL-CHECKS.md`
- Test: `tests/renderer/SettingsPanel.test.tsx`

**Interfaces:**
- Consumes: `EmojiRow`, `insertAt`, `clampText` (Task 4 and Task 3).

- [ ] **Step 1: Write failing tests**

```ts
it('😊 beside a message opens the emoji row; picking inserts at the cursor of that message', ...);
it('only one popover is open at a time; Esc or a click outside closes it', ...);
```

- [ ] **Step 2: Run** them; confirm the failures.
- [ ] **Step 3: Implement.** Add a 😊 button (`aria-label="Add emoji to message N"`) after each message input. It toggles a popover containing `EmojiRow`, anchored under that input, inside the panel. A pick inserts at that input's saved selection, clamps to `MAX_MESSAGE_LEN` and refocuses the input. Bump `package.json` to `0.5.0`. In `docs/INSTALL.md`, add a 0.5.0 note (the emoji row, 100 characters, and that teammates on 0.4.x keep 40 until they update; install with `sudo apt install ./deskknock_0.5.0_amd64.deb`). In `MANUAL-CHECKS.md`, add checks: send a 100-character message with emojis between two 0.5.0 machines; send to a 0.4.1 machine and see the 40 limit and the note; confirm a too-long saved message is disabled in the tray for the 0.4.1 peer.
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc --noEmit` and `npm run build`.
- [ ] **Step 5: Commit** `feat: emoji picker in Settings messages; 0.5.0`.
