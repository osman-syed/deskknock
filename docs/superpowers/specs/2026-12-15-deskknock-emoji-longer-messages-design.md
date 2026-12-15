# DeskKnock 0.5.0 — emoji row and longer messages

**Status:** draft for Osman's approval · 2026-12-15

## Why

The team wants emojis in custom knock messages. Today they can only paste them: Ubuntu's emoji
shortcut (Ctrl + .) does not work in DeskKnock's message box. They also find 40 characters too short.

## What we build

1. **Emoji row** (Osman picked option A, over a full searchable picker): a row of 16 work-friendly
   emojis under the text field: ☕ 🍕 👍 😂 🙏 🎉 ⏰ 👀 ✅ ❤️ 😅 🔥 💡 🤝 🍔 🏃, plus ➕.
   - Clicking one inserts it at the cursor and keeps focus in the field.
   - ➕ opens a "more" grid of about 100 common emojis in a few labelled groups (smileys,
     gestures, food & drink, work & objects), with no search. Clicking ➕ again, or Esc, closes it.
   - The row appears in three places: the custom message box ("✏️ Custom…" and the window's
     ▾ menu), the "Reply to …" box, and Settings → Messages (a 😊 button beside each message
     field opens the same row and grid as a small popover).
2. **Longer text:** messages go from 40 to **100** characters, and typed replies from 80 to 100.
   Saved-message reply-button labels keep their current limit.
3. **Emojis count as 1 character each,** including multi-part ones (👍🏽, 👨‍💻, ❤️). The counter,
   the input limit and every cleaning step cut on whole emojis and never split one.

## Teammates on older versions (approved by Osman)

A 0.4.x receiver drops a knock whose message is longer than 40 characters, silently and with no
error. To avoid lost knocks:

- A peer whose hello says `appVersion` < 0.5.0 is "short-only". For that peer the message box
  keeps the 40 limit and shows: "<Name> needs DeskKnock 0.5 for longer messages."
- In the tray and ▾ menus, a saved message longer than 40 is shown disabled for a short-only peer,
  with " (needs update)" after it. Shorter ones work as today.
- The main process enforces the same rule before sending (it never sends more than 40 characters to a
  short-only peer). The same applies to typed replies sent back to a short-only peer: those are
  limited to 80 today, so the reply box keeps 80 for them.
- Nobody is forced to upgrade. Short messages keep flowing both ways.
- `PROTOCOL_VERSION` stays 3. The version check uses `appVersion`, which every hello already carries.

## Constraints

- Release as **0.5.0**, a private `.deb` as before (it embeds `team.json` and the private cast).
- Keep the 0.4.1 installer behaviour (start or restart right away).
- The on-screen bubble (250 px wide) must fit 100 characters without covering the character's face.
  Long menu labels are shortened with "…" for display only.

## Approaches considered

- **Emoji picking:** a quick row (chosen: fast, fits the small 440×360 box) versus a full
  searchable picker of about 1,800 emojis (heavier, needs a bigger window).
- **Longer messages versus old versions:** everyone upgrades together, as in 0.4.0 (simple, but
  knocks are lost until everyone has upgraded), versus per-peer limits based on `appVersion`
  (chosen: no lost knocks, no forced upgrade).

## Left to the builder

The exact emojis in the "more" grid, how tall the prompt window grows when it opens, the popover
placement in Settings, and the bubble's font size or line clamp for 100 characters.
