# DeskKnock 0.4.0 — Ready-made 3D cast (design)

## Intent

Today's characters are simple flat SVG drawings built from 7 options. Osman wants them to look
**polished** and feel **alive**, like Bitmoji or Meta avatars. His reference was a Pixar-style 3D
render. Being able to make a character that "looks like me" was explicitly *not* the goal.

The look that works comes from Pixar-style images made in Google Gemini, which Osman has through his
Pro subscription. A pilot proved it: one Gemini image holding a 3×3 grid of the same character in 9
poses, cut out of its solid green background, lined up by the head and shown with a white sticker
outline. This version replaces the drawn characters with a **ready-made cast** of such characters.
Each teammate picks one, and the character peeks in with a pose that matches the message.

## Goals

- A Pixar-like look for every character, using the same style prompt so the cast looks consistent.
- Characters that feel alive: they bounce in on entrance, breathe, blink, wave, and use a pose that
  matches each message or reply.
- Making a new character takes one Gemini image plus one script command.
- Start with about 24 characters. Characters can be added in later releases without changing any code.

## Non-goals

- Making a character from a selfie, or uploading your own art.
- Video animation. Osman preferred video, but Gemini's limits make it impractical. The frame format
  should not rule out swapping in clips later.
- Real-time 3D. It was tried and rejected: the free models (VRoid, Quaternius) didn't fit the team.
- Customising a cast member's colours or parts.

## Anti-goals

- Characters that look like a different art style from each other.
- A character that jumps or shifts position when its pose changes.
- Green fringes, the Gemini watermark, or bits of the grid showing on screen.
- A big installer, or any image traffic between peers. Peers exchange only a character id.

## Approaches considered

1. **Hand-drawn SVG, improved** (sticker style, 8 poses). A mockup was built and rejected as "not
   human like". Code-drawn art can't reach the reference look.
2. **Real-time 3D** (three.js plus VRM). A test with the free CC0 VRoid models worked technically, but
   the cast was rejected: they were anime schoolgirls and elves. Paid Pixar-quality rigged models were
   ruled out because there is no budget.
3. **Gemini-generated cast as images (chosen).** Each character is one 3×3 sheet, cut into 9 frames at
   build time. The app animates them by switching frames and adding CSS motion. Gemini video clips
   moved best, but daily generation limits make a cast of 24+ characters impractical.

## Decisions made with Osman

- **Sticker outline:** a white outline about 3 px wide plus a soft drop shadow. He chose this over a
  plain cut-out.
- **Picker replaces the builder.** The cast is shown as a grid and you click one. Two teammates may
  pick the same character.
- **Drawn characters and the photo upload are removed.** Everyone uses the cast.
- **Poses** (the order of cells in the sheet):

  | Cell | Frame id | Used for |
  |---|---|---|
  | 1 | `idle` | plain knock, waiting, custom one-off message, typed/other replies |
  | 2 | `blink` | shown for about 150 ms every 3–5 s, randomised, on top of `idle` only |
  | 3 | `wave1` | "Hi" pose, alternating with `wave2` |
  | 4 | `wave2` | |
  | 5 | `coffee` | "Coffee" pose |
  | 6 | `yawn` | "Bored" pose |
  | 7 | `help` | "Need help" pose |
  | 8 | `thumbs` | reply **Coming** |
  | 9 | `onesec` | reply **Busy · 5 min** |

- **Each message in Settings → My messages has a pose.** The choices are idle, wave, coffee, yawn,
  help, thumbs and one-sec. The starter messages map to them: Hi → wave, Coffee → coffee,
  Bored → yawn, Need help → help. ✏️ Custom one-off messages use idle.
- **Tray icon and peer list** use the character's face.
- **Release timing.** Development and testing use the pilot character. 0.4.0 is **released only once at
  least 12 characters exist**, so everyone has a real choice from day one. More are added in later
  releases.
- **Version 0.4.0.** Everyone upgrades together, the same as 0.3.0. On first start, and for anyone
  upgrading from 0.3.x, the app assigns a random cast member, which the user can change in the picker.
- **Hairstyles, glasses, beards, hijab, outfits, skin tones and gender are handled by the variety of
  the cast**, not by per-character options. I'll write the list of character descriptions.

## Constraints

- Linux, Electron 33 under XWayland, React 18, TypeScript and electron-builder `.deb`, as today.
  `sharp` is already a dependency.
- The overlay window stays non-focusable and transparent. It is currently 400×300 and may change size
  if the bigger figure needs it.
- Gemini sheets are 2048×2048 PNG, 3×3 cells, on a solid `#00FF00` background, with a sparkle
  watermark in the bottom-right corner. The pilot sheet is in `~/deskknock-pilot/sheet.png`. It is
  outside the repo and must stay out of git, because each sheet is about 6 MB.
- Gemini's daily image limit restricts how many sheets Osman can make per day. That doesn't block
  development, which can proceed with the pilot character.

## How it works

### Asset pipeline (developer-side, not in the app)

- `art/sheets/` holds the source sheets. It is gitignored.
- A script, `npm run import-character -- <sheet.png> <id>`, written in Node with `sharp`, does this:
  1. Splits the sheet into a 3×3 grid of equal cells.
  2. Paints over the watermark corner with green.
  3. Removes the green background. Pixels where green exceeds the larger of red and blue by more than
     90 become transparent. Between 25 and 90 they get partial alpha, and any green tint is removed.
     The pilot used these numbers and the edges came out clean.
  4. Lines up every frame by its **head anchor**: the top of the hair, and the horizontal centre of
     the top 18% of the figure. Each frame is placed on a fixed square canvas with the head at the same
     spot, then shrunk to the frame size, about 350 px.
  5. Writes `resources/characters/<id>/<frame>.webp` for the 9 frames, plus `face.png` at 32 and
     64 px, cropped around the head anchor of `idle`.
  6. **Validates the sheet.** It fails if:
     - any cell is empty or has the figure touching a cell edge, meaning the grid is not a clean 3×3;
     - the head anchors differ wildly between cells;
     - noticeable green is left over.

     It prints a clear message saying which cell failed.
  7. Adds or updates the entry in `resources/characters/cast.json`: id, label, and the order of the
     characters in the picker.
- `docs/characters/PROMPTS.md` holds the Gemini kit:
  - the style prompt;
  - a "base character" prompt;
  - the 3×3 sheet prompt, the same as the pilot's but asking for **clearly different hand angles in
    cells 3 and 4** (the pilot's two wave frames were almost identical);
  - the list of about 24 character descriptions;
  - step-by-step instructions, including choosing the **1:1 aspect ratio**.
- The pilot character goes in first, as `c01`.

### App

- **Character model.** A character is a cast **id string** (for example `c07`), not the old
  7-field object. `Settings`/store keep `characterId`. Old `character.json` and the photo files are
  ignored or removed.
- **Protocol v3.** The `hello` message carries `characterId: string` instead of `character` and
  `photoHash`. The `getPhoto` and `photo` messages are removed. The knock message gains a `pose` field.
  An unknown or invalid id from a peer is shown as a default cast member and is never an error. This
  happens when the peer has a character added in a newer release.
- **Peek.** The overlay shows the sender's frames with the sticker outline:
  - a bouncy entrance;
  - continuous breathing, a scale of about 1.006 × 1.016;
  - a gentle sway of about ±1°;
  - frame switching about every 260 ms for `wave1`/`wave2`;
  - occasional blinking when idle.

  On a **reply peek**, the pose comes from the reply: Coming → `thumbs`, Busy → `onesec`, anything
  else → `idle`.
- **Side edges** (left and right): the sticker is rotated so it leans in from the edge, the same as
  today's `lean` pose. *(My call: keeps today's behaviour. The alternative is only peeking from bottom
  corners.)*
- **Picker window.** It replaces the builder window. It shows a grid of every cast member's `idle`
  frame. Clicking one selects it, and Save sends a new hello to peers.
- **My messages editor.** Each message row gets a pose dropdown. Messages saved under 0.3.x have no
  pose; the starter texts map as above, and anything else defaults to `idle`.
- **Tray and peer list.** These use `face.png`. Runtime SVG rasterising (`headIcon.ts`) is no longer
  needed.
- **Removed:** `CharacterSvg`, `parts.ts`, `character.ts`'s object model, the builder UI, the photo
  upload, and the photo protocol messages.

## Left to the builder

- How the renderer loads frames: a custom protocol, file URLs, or preloaded data URLs. Pick what works
  in both dev and the packaged app, with `contextIsolation` on.
- The exact overlay size and placement, so a bigger figure plus the bubble fit at both bottom corners
  and side edges. Check against `docs/MANUAL-CHECKS.md`.
- The WebP quality setting, within the size budget: the whole cast of about 24 characters should add
  less than 10 MB.
- How the pose is stored in `KnockMessage` and validated (a closed set).
- The randomisation of blink timing.
- Picker layout details.

## Builder questions settled

- **The pilot sheet already uses the cell order in the pose table.** It ships as `c01` with its weak
  wave. Osman may regenerate it later with the new sheet prompt; re-running the import script replaces
  the frames.
- **An unknown character id from a peer is shown as the first entry in `cast.json`.** It's fixed, so
  the peer never changes face between renders. *(My call.)*
- **The relay doesn't need redeploying.** It only forwards encrypted payloads and never reads protocol
  versions. v2 and v3 peers ignore each other, the same as during the 0.3.0 rollout.
- **The random character is assigned once and saved.** This happens on first start, or on the first
  0.4.0 start after 0.3.x. It is never re-rolled. The old `character.json` and photo files are
  **ignored, not deleted**. *(My call: nothing irreversible on users' machines.)*
- **`pose` travels only with a knock's message.** A plain knock, and a ✏️ Custom one-off message, use
  `idle`. A reply peek's pose comes from the classified answer: `coming` → `thumbs`, `busy5` →
  `onesec`, `text` → `idle`.
- **`docs/characters/PROMPTS.md`, including the 24 descriptions, is written as part of this work.**

## Open risks

- **Gemini consistency across 24 sheets.** The style may drift. The validation catches broken sheets,
  not off-style ones, so Osman judges style by eye.
- **Wave frames may still look alike.** The sheet prompt asks for different hand angles. If Gemini
  ignores it, the wave becomes a gentle body sway with a small frame change.
- **Each sheet needs about 1–3 tries, plus daily limits.** Building the full cast is Osman's
  calendar time, not development time.
