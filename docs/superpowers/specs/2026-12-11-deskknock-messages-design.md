# DeskKnock Knock Messages — Design

## Why

Teammates asked to say *why* they're knocking — "Hi", "Coffee?", "Bored" — and to answer in kind instead of only Coming / Busy. A knock should stay a knock (it peeks in, chimes, waits for an answer); the message just makes it richer.

**Success:** from the tray, a teammate picks a message for a colleague in two clicks; the colleague sees "**Osman**: Coffee? ☕" in the peeking bubble with fitting reply buttons (or types a short reply), and the answer peeks back to the sender.

## Goals

1. Knock with a message chosen from the sender's personal list, or a typed one-off message.
2. Each message carries its own 1–3 reply buttons; the receiver's bubble shows them.
3. Every bubble also offers **✏️ Reply…** for a short typed reply.
4. The reply peeks back to the sender showing the reply text.
5. Each person edits their own message list in Settings → **My messages**.

## Non-goals

- Chat, threads, history, read receipts.
- A team-wide shared message list.
- Messages to several people at once.
- Rich text, images, attachments.

## Anti-goals

- The overlay taking keyboard focus by itself (typing in someone's editor must never be interrupted). Focus is only taken after the receiver clicks ✏️ Reply….
- Knocking getting slower: "Just knock" stays one click away and behaves exactly as today.
- Untrusted text breaking the UI: messages and replies from peers are cleaned and length-capped like names.

## Constraints

- Ubuntu tray menus support sub-menus but no text input.
- Works over LAN and the relay (envelope ≤ 256 KB — trivially satisfied).
- Protocol change → bump `PROTOCOL_VERSION`; older peers show "Needs update" (accepted by Osman: everyone upgrades together). App version **0.3.0**.

## Approaches considered

- **Replies travel with the knock (chosen):** the knock carries the message text and its reply labels; the receiver just renders them. Works for custom and typed messages, no shared state.
- **Team-wide shared list:** needs syncing between laptops; too heavy now. Rejected.
- **Receiver-side reply table per message id:** breaks for custom/typed messages. Rejected.

## Design (decided with Osman)

### Messages and replies
- A knock may carry `message: { text: string; replies: string[] }` (1–3 replies). No message = today's plain knock (shown as "is calling you", replies Coming / Busy · 5 min).
- Starter list (each person's default, editable):

  | Message | Replies |
  |---|---|
  | Just knock | *(plain knock: Coming / Busy · 5 min)* |
  | Hi 👋 | Hi back 👋 / Busy · 5 min |
  | Coffee? ☕ | Yes ☕ / Not now |
  | Bored 😴 | Same 😅 / Busy · 5 min |
  | Need help 🙏 | Coming / In 10 min |
- Up to **10** messages per person; message text ≤ **40** chars; reply label ≤ **24** chars; typed reply ≤ **80** chars.
- A typed one-off message (tray → ✏️ Custom…) gets replies **Coming / Busy · 5 min**.
- A reply label exactly `Busy · 5 min` keeps today's busy semantics (caller sees "Busy until hh:mm", receiver gets the 5-minute reminder). `Coming` keeps today's coming semantics. Any other button or a typed reply is a **text reply**: caller's row shows the text, the reply peek shows it, and the normal 30 s cooldown applies.
- The × dismiss stays (→ "Seen").

### Receiver bubble
```
 Hi! Look here 👋
 Osman: Coffee? ☕
 [ Yes ☕ ] [ Not now ]   ✏️ Reply…        ×
```
- ✏️ Reply… swaps the buttons for a one-line input + Send; only then does the overlay window become focusable and take focus (user-initiated). Esc cancels back to the buttons and releases focus. Send with Enter.
- Queue / "+N more waiting" / reminder behaviour unchanged.

### Sender side
- Tray: each teammate row becomes a sub-menu: `Just knock`, the person's messages, separator, `✏️ Custom…`. While a knock is pending the row's sub-menu shows `Cancel` instead.
- ✏️ Custom… opens a small focused compose window (one line, ≤ 40 chars, Send / Cancel).
- Main window rows get the same choices (a small dropdown next to Knock).
- Settings → **My messages**: list editor (add / edit / delete / reorder), each with 1–3 reply labels; "Just knock" is fixed at the top and not editable.

### Status labels
- Caller's row after a text reply: `"<reply text>"` (quoted, capped); after Coming/Busy: as today.

### Builder questions settled (Claude's calls)
1. **Reply wire format:** the receiver classifies by the button pressed: `reply { answer: 'coming' | 'busy5' | 'dismissed' | 'text', text? }`. A button labelled exactly `Coming` → `coming`; exactly `Busy · 5 min` → `busy5`; any other button or a typed reply → `text` with that text. Typed replies are always `text`, even if they say "Coming".
2. **Busy reminder** re-shows the original message and its reply buttons (the message is stored with the reminder).
3. **Tray rows:** disabled in the same cases as today (offline, paused, incompatible, cooldown). When knockable, the row opens the sub-menu. While a knock is pending, the row's sub-menu contains only `Cancel`.
4. **Caller's row** shows `Knocking…` while pending, and the quoted reply text after a text reply; it persists like Coming/Busy until the next knock. The reply peek gets a text variant showing the reply text.
5. **Storage:** messages live in `Settings.messages`; seeded with the starter list when the field is absent; an empty list is allowed (Just knock and ✏️ Custom… always remain). Main validates limits (10 / 40 / 24 / 1–3 replies) on save.
6. **Cleaning:** a new `cleanText(s, max)` helper (same unsafe-character stripping as names, no "Unnamed" fallback). `decode` rejects knocks/replies with empty, oversize or too many fields; senders validate before sending, so only malformed/malicious peers are affected.
7. **Compose window:** a new small renderer entry (`compose`), focusable, for one target peer; at Send it goes through the same guarded knock path and shows an inline error ("Priya is offline") if refused.

## Left to the builder

- Exact protocol field names and validation (strict, like today's decode), compose-window and settings layouts, sanitising helper reuse (`displayName`-style), tests.

## Risks

- Focus handling of the overlay on GNOME/XWayland when switching to focusable on click — verify early in the manual checks.
