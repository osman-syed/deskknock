# DeskKnock Knock Messages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Knocks can carry a message ("Coffee? ☕") with its own reply buttons, receivers can also type a short reply, and each person edits their own message list.

**Architecture:** The knock message and its reply labels travel inside the knock; the receiver renders them and classifies the pressed button into a typed reply. Pure logic (limits, cleaning, classification, engine state) lives in `src/core/`; Electron pieces (overlay focus, tray sub-menus, compose window) in `src/main/` and `src/renderer/`.

**Tech Stack:** existing Electron 33 / React 18 / TS / Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-deskknock-messages-design.md`

## Global Constraints

- `PROTOCOL_VERSION = 2`; app version **0.3.0**; older peers show "Needs update".
- Limits: ≤ **10** messages per person; message text ≤ **40** chars; reply label ≤ **24** chars; **1–3** replies per message; typed reply ≤ **80** chars; typed one-off message ≤ **40** chars.
- Starter list (exact): `Hi 👋` → `Hi back 👋`, `Busy · 5 min`; `Coffee? ☕` → `Yes ☕`, `Not now`; `Bored 😴` → `Same 😅`, `Busy · 5 min`; `Need help 🙏` → `Coming`, `In 10 min`. "Just knock" is not stored; it's always first.
- A button labelled exactly `Coming` → answer `coming`; exactly `Busy · 5 min` → `busy5`; any other button or any typed reply → `text`.
- Plain knock (no message): bubble "is calling you", buttons `Coming` / `Busy · 5 min` (unchanged). Typed one-off message: replies `Coming` / `Busy · 5 min`.
- Overlay never takes focus by itself; only after the receiver clicks `✏️ Reply…`; Esc or Send releases it.
- Receiver bubble copy: `Hi! Look here 👋` then `<Name>: <message>`; caller row after a text reply: `"<text>"`.
- Peer-supplied text is cleaned (control/bidi chars stripped, whitespace collapsed, trimmed) and capped; decode rejects empty/oversize/too many fields.
- Never `--no-sandbox`. Commit messages: no co-author lines.

## Review Focus

1. **Peer sends a knock with junk message fields** (newlines, bidi, 500-char text, 0 or 4 replies) → knock rejected by decode, nothing shown, no crash. (Task 1: `decode rejects bad message knocks`.)
2. **Receiver types "Coming"** → it's a text reply (no busy/coming semantics). (Task 1: `typed reply is always text`; Task 2: `text reply sets text view`.)
3. **Busy reminder for a message knock** → re-shows the same message and buttons, reply still reaches the caller. (Task 2: `busy reminder keeps message`.)
4. **Settings file from 0.2.x without `messages`** → starter list appears; a hand-edited file with 50 messages or 100-char labels is trimmed/rejected safely. (Task 4: `seeds starter list when absent`, `rejects over-limit messages on load`.)
5. **Receiver starts typing then a second caller's knock arrives** → typed text isn't lost and focus isn't stolen from the input mid-typing; queue still shows "+1 more waiting". (Task 3: `new queued knock does not reset reply input`.)

---

### Task 1: Message model, cleaning and protocol v2

**Files:**
- Create: `src/core/messages.ts`, `tests/core/messages.test.ts`
- Modify: `src/core/protocol.ts`, `tests/core/protocol.test.ts`

**Interfaces:**
- Produces:
```ts
// messages.ts
export interface KnockMessage { text: string; replies: string[] }
export const MAX_MESSAGES = 10, MAX_MESSAGE_LEN = 40, MAX_REPLY_LABEL_LEN = 24, MAX_TYPED_REPLY_LEN = 80, MAX_REPLIES = 3;
export const STARTER_MESSAGES: readonly KnockMessage[]; // exact list from Global Constraints
export const PLAIN_REPLIES: readonly string[]; // ['Coming', 'Busy · 5 min']
export function cleanText(s: string, max: number): string; // strip U+0000–001F, U+007F, U+202A–202E, U+2066–2069; collapse whitespace; trim; cap with '…' (result length ≤ max); may return ''
export function isValidMessage(m: unknown): m is KnockMessage; // text 1..40 after cleanText unchanged-length check, replies 1..3 each 1..24
export function sanitizeMessages(list: unknown): KnockMessage[]; // clean each, drop invalid, cap at 10
export type Reply = { answer: 'coming' } | { answer: 'busy5' } | { answer: 'dismissed' } | { answer: 'text'; text: string };
export function classifyButton(label: string): Reply; // 'Coming'→coming, 'Busy · 5 min'→busy5, else text
export function typedReply(text: string): Reply | null; // always {answer:'text'}; cleaned; null if empty; capped 80
// protocol.ts
export const PROTOCOL_VERSION = 2;
// Message variants change:
//   { t: 'knock'; id: string; message?: KnockMessage }
//   { t: 'reply'; id: string } & Reply
export type Answer = Reply['answer'];
```

- [ ] **Step 1: Failing tests:** `cleanText strips control and bidi`; `cleanText caps with ellipsis` (`cleanText('x'.repeat(50), 40).length === 40` ending `…`); `starter list is valid and exact` (deep-equals the four entries); `classifyButton maps Coming, Busy · 5 min, other`; `typed reply is always text` (`typedReply('Coming')` → `{answer:'text', text:'Coming'}`); `typedReply('   ')` → `null`; `sanitizeMessages caps at 10 and drops invalid`; protocol: `round-trips knock with message`, `round-trips text reply`, `decode rejects bad message knocks` (empty text, 41-char text, 0 replies, 4 replies, 25-char label, non-string reply), `decode rejects text reply without text or over 80`, `PROTOCOL_VERSION is 2`.
- [ ] **Step 2:** `npx vitest run tests/core/messages.test.ts tests/core/protocol.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Decode applies `cleanText` to incoming message text/labels/reply text and rejects if the cleaned value is empty or a limit is exceeded.
- [ ] **Step 4:** → PASS (fix any existing callers' type errors with minimal edits; full `npm test`, `npm run build`).
- [ ] **Step 5:** Commit `feat: knock messages model and protocol v2`.

### Task 2: Engine and status labels

**Files:**
- Modify: `src/core/knockEngine.ts`, `src/core/statusText.ts`, `src/core/trayItems.ts` (dot for the new view), their tests

**Interfaces:**
- Consumes: `KnockMessage`, `Reply` (Task 1).
- Produces:
```ts
export interface IncomingKnock { id: string; fromPeerId: string; reminder: boolean; message?: KnockMessage }
// OutgoingView gains: | { kind: 'text'; text: string; canKnock: boolean }
export interface EngineEffects { /* … */ showReply(fromPeerId: string, reply: { answer: 'coming' } | { answer: 'busy5' } | { answer: 'text'; text: string }): void; }
// KnockEngine:
knock(peerId: string, message?: KnockMessage): boolean;
answer(id: string, r: Reply): void;
```
- Rules: knock sends `{t:'knock', id, message}`; reminders store and re-show the message; a `text` reply → caller view `{kind:'text', text, canKnock:false}` → cooldown re-emit with `canKnock:true` after 30 s (same as coming); `showReply` for coming/busy5/text, not dismissed. statusText: `text` → label `"<text>"` (quoted), knockEnabled from canKnock; tray dot 🟢 for text.

- [ ] **Step 1: Failing tests:** `knock carries message`; `plain knock has no message field`; `incoming message is passed to showIncoming`; `text reply sets text view` (and `showReply(B, {answer:'text', text:'after standup'})`); `text reply cooldown re-emits canKnock after 30s`; `busy reminder keeps message` (busy5 → +300 s → `showIncoming` with same `message`); `answer text sends reply with text`; statusText `text view → "after standup" quoted`; trayItems `text view → 🟢 "…"`. Existing engine tests updated to the `Reply` object form.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** full `npm test` → PASS (callers in app.ts updated minimally to compile; full wiring is Task 5).
- [ ] **Step 5:** Commit `feat: engine supports knock messages and text replies`.

### Task 3: Overlay — message bubble, reply buttons, typed reply

**Files:**
- Modify: `src/renderer/overlay/Overlay.tsx`, `src/renderer/overlay/main.tsx`, `src/preload/index.ts` (overlay API), `src/main/overlay.ts`, `tests/renderer/Overlay.test.tsx`

**Interfaces:**
- Consumes: `IncomingKnock.message`, `classifyButton`, `typedReply`, `PLAIN_REPLIES` (Tasks 1–2).
- Produces: `OverlayManager.showKnock({ …existing, message?: KnockMessage })`; `showReply({ from, reply })` where `reply` is the Task 2 showReply shape; `onAnswer(cb: (id: string, r: Reply) => void)`; preload `window.overlay.answer(id, r: Reply)`, `window.overlay.wantFocus()`, `window.overlay.releaseFocus()`.
- Behaviour: bubble line `<b>Name</b>: <message.text>` when a message exists, else today's "is calling you"; buttons = `message.replies` or `PLAIN_REPLIES`, each → `classifyButton(label)`; `✏️ Reply…` swaps buttons for an input (maxLength 80) + Send; on open the renderer calls `wantFocus()` → main `win.setFocusable(true); win.focus()`; Enter sends `typedReply`, Esc cancels; both call `releaseFocus()` → main `win.setFocusable(false)` and `win.blur()`. Reply peek shows `Coming!`, `Busy, ~5 min` or the text. Same-id updates (waitingBehind) must not reset the input.

- [ ] **Step 1: Failing tests (jsdom):** `message bubble shows name: text and its replies`; `plain knock shows is calling you and Coming/Busy`; `custom button sends text reply` (click `Yes ☕` → `answer(id, {answer:'text', text:'Yes ☕'})`); `Coming button sends coming`; `Reply… opens input and requests focus` (`wantFocus` called once); `Enter sends typed reply and releases focus`; `Esc restores buttons and releases focus`; `new queued knock does not reset reply input` (same id, waitingBehind 1 → input value kept, "+1 more waiting" shown); `reply peek shows text`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement (main: `overlay:wantFocus` / `overlay:releaseFocus` accepted only from the knock window's webContents). **Step 4:** → PASS; `npm run build`.
- [ ] **Step 5:** Append to `docs/MANUAL-CHECKS.md` "## Messages": Reply… takes focus only after the click; Esc returns focus to the previous app; typing in an editor while a knock arrives is never interrupted.
- [ ] **Step 6:** Commit `feat: overlay shows knock messages and typed replies`.

### Task 4: My messages — storage and settings editor

**Files:**
- Modify: `src/core/store.ts` (`Settings.messages`), `src/main/app.ts` (`sanitizeSettings`), `src/renderer/main/Settings.tsx`, tests (`tests/core/store.test.ts`, `tests/renderer/Settings.test.tsx` or the existing main-window test file)

**Interfaces:**
- Consumes: `KnockMessage`, `STARTER_MESSAGES`, `sanitizeMessages`, limits (Task 1).
- Produces: `Settings.messages: KnockMessage[]` (always present after load).
- Behaviour: load seeds `STARTER_MESSAGES` when the field is absent; present → `sanitizeMessages`; empty array allowed and kept. Renderer saves go through `sanitizeMessages` in main. Settings → "My messages": list with add (disabled at 10), edit text (maxLength 40), 1–3 reply inputs (maxLength 24, add/remove), delete, move up/down; "Just knock" shown fixed at top, not editable.

- [ ] **Step 1: Failing tests:** store `seeds starter list when absent`, `keeps empty list`, `rejects over-limit messages on load` (file with 12 messages and a 60-char text → 10 valid ones, bad one dropped); Settings UI `adds a message`, `add disabled at 10`, `removing last reply disabled`, `save sends messages`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat: personal message list with settings editor`.

### Task 5: Sending — tray sub-menus, main window picker, compose window, wiring, v0.3.0

**Files:**
- Create: `src/renderer/compose/index.html`, `src/renderer/compose/Compose.tsx`, `src/renderer/compose/main.tsx`, `tests/renderer/Compose.test.tsx`
- Modify: `src/core/trayItems.ts` (+tests), `src/main/tray.ts`, `src/main/app.ts`, `src/preload/index.ts`, `src/renderer/main/PeerRow.tsx` (+test), `electron.vite.config.ts` (entry `compose`), `package.json` (0.3.0), `docs/INSTALL.md`, `docs/MANUAL-CHECKS.md`

**Interfaces:**
- Consumes: everything above; existing guarded knock/cancel in app.ts.
- Produces:
```ts
// trayItems.ts
export type TrayChoice = { label: string; kind: 'plain' } | { label: string; kind: 'message'; message: KnockMessage } | { label: '✏️ Custom…'; kind: 'custom' } | { label: 'Cancel'; kind: 'cancel' };
// TrayTeammateItem: replace `action` with `choices: TrayChoice[]` (empty when disabled)
export function trayTeammateItems(peers, outgoing, nowMs, selfId, myMessages: readonly KnockMessage[]): TrayTeammateItem[];
// app.ts guarded entry point used by tray, IPC and compose:
function knockWith(peerId: string, message?: KnockMessage): { ok: true } | { ok: false; reason: 'offline' | 'paused' | 'incompatible' | 'busy' | 'self' };
// preload: window.deskknock.knock(peerId, message?) ; window.compose = { load(): Promise<{ peerName: string }>, send(text: string): Promise<{ ok: boolean; error?: string }>, cancel(): void }
```
- Tray: knockable row → sub-menu `Just knock`, each message (`Coffee? ☕`), separator, `✏️ Custom…`; pending → sub-menu with only `Cancel`; disabled rows unchanged. Compose window: ~360×140, focusable, title `Knock <Name>`, input maxLength 40, Send/Cancel; Send → `knockWith(peerId, { text: cleaned, replies: [...PLAIN_REPLIES] })`; refusal shows `<Name> is offline` / `<Name> has paused knocks` / `<Name> needs to update DeskKnock` / `You're already knocking <Name>` inline and keeps the window open. Main window row: Knock button gets a small ▾ menu with the same choices.
- Docs: INSTALL.md — everyone must upgrade to 0.3.0 together; MANUAL-CHECKS "## Messages" — send each starter message, custom message, each reply type, typed reply, busy reminder re-shows the message, compose error when peer goes offline.

- [ ] **Step 1: Failing tests:** trayItems `knockable row has Just knock, messages, Custom`; `pending row has only Cancel`; `disabled row has no choices`; `empty message list → Just knock and Custom only`; Compose `send calls compose.send with cleaned text`, `shows refusal error and stays open`, `Esc cancels`; PeerRow `▾ menu lists messages and calls knock with message`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement and wire (engine `knock(peerId, message)`; overlay answers → `engine.answer(id, reply)`; showReply → overlay reply peek). **Step 4:** `npm test`, `npm run build`, `npm run relay:test` → PASS; `npm run dist` builds `deskknock_0.3.0_amd64.deb`.
- [ ] **Step 5:** Commit `feat: send knock messages from tray, window and compose (v0.3.0)`.
