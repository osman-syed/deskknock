# DeskKnock 0.4.0: Office floor, message box, Settings, My status, Last seen

Status: approved by Osman, 2026-12-14. Mockups (visual companion): `office-v2.html`, `prompt-v2.html`, `settings-v2.html` in `.superpowers/brainstorm/3575606-1796984923/content/`.

## Intent

The plain list window feels like every other app. DeskKnock's character is its cast of animated characters, so the main window should feel like a small office where the team lives: each teammate in their own office window, alive, with their status visible at a glance. It must stay professional and work for a team of 20–30+, not only 3. The message box and Settings move to the same look. Two new facts make the floor meaningful: a status you set yourself (**My status**), and when an offline teammate was **last seen**.

Everything ships in 0.4.0 together with the cast (not yet released), so no extra protocol bump is needed.

## Goals

- Main window becomes the **Office floor**: a responsive grid of office cards with an animated character in each window.
- **My status**: Available / In a meeting / Busy / Away, with an optional end time; teammates see it on your office, in the tray and in the main window.
- **Last seen** for offline teammates.
- **Message box** (reply and custom message) redesigned with context, quick chips, pose choice and a counter.
- **Settings** becomes a sectioned panel (Profile, Messages, Notifications, Network) with a **Start with my computer** switch.

## Non-goals

- No layout changes to the overlay peek or the tray menu beyond new status text.
- No themes / theme switcher.
- No server-side or relay change (the relay does not read payloads).
- No roles/job titles, no calendar integration (meeting status is manual).

## Anti-goals

- A window that is slow or heats the laptop because 30 characters animate at once.
- Anything that hides who is online or makes knocking take more clicks than today.
- Mixed 0.4.0 teams seeing wrong statuses (status must degrade to today's behaviour if absent).

## Approaches considered

1. **Re-skin the list** (27 colour variations shown): rejected by Osman — "common apps".
2. **Stage scene / hallway / night desks**: liked, but do not scale past ~5 people.
3. **Office floor grid** (chosen): scene feeling per person, scales by scrolling, professional.

## Design

### Office floor (main window)

- Window default 1000×700, min 680×480. Menu bar hidden (`autoHideMenuBar`, already done).
- **Top bar** (white): logo + "DeskKnock"; **me chip** (my face, name, my status with ▾ opening a small status menu); flexible space; **search** (filters by name, case-insensitive, live); **All · N / Online · M** segmented switch; relay pill (only when relay is on; red pill when disconnected, as today); update-available pill when relevant; ⚙ opens Settings.
- Network error banner stays under the bar as today.
- **Grid**: `repeat(auto-fill, minmax(210px, 1fr))`, scrolls vertically. Sections with a thin rule: **Online · M** then **Offline · K** (offline section hidden when filter = Online). Order inside a section: by name (as today). Empty states: "No teammates yet…" (today's copy) and "No one matches "<query>"".
- **Office card**:
  - *Window view* (150 px): sky gradient by local time of day (morning blue, afternoon light blue, evening peach, night deep blue), a city skyline silhouette, window frame lines, a desk strip with a mug and a plant. The teammate's **CastFigure** stands at the desk (≈132 px), breathing/blinking, in pose `idle` whatever their status; hover → `wave` for ~2 s.
  - *Status tag* (top-left, coloured dot): Available (green), In a meeting (purple, "In a meeting · till 15:00"), Busy (amber, "Busy · till 15:00"), Away (grey; also shown when their screen is locked), Paused (red, "Paused"). Needs update: grey "Needs update".
  - *Reply bubble*: when their latest answer to my knock is a text reply (or Coming/Busy), a dark bubble at the left of the window shows it ("Stark" small caption + text, max 3 lines). It stays until I knock them again.
  - *Info row*: name (ellipsis) with a sub-line (knock state: "Knocking… 20 s", "Answered just now", "Replied 2 min ago"; else empty), and the split **Knock ▾** button (same menu as today: Just knock, my messages, ✏️ Custom…). Pending knock → button reads **Cancel** and the card pulses orange. Coming → green "Coming ✓" button (still knockable).
  - *Offline card*: blinds pulled down over the window, cord on the right, tag "Last seen 2h ago" (or "Offline" when unknown), grey face next to the name, button disabled.
- **Animation budget**: breathing is CSS (cheap) on all visible online cards; blink timers only for cards in view (IntersectionObserver); at most one spontaneous wave every 6 s across the floor; hover wave always. `prefers-reduced-motion` disables breathing/waves.

### My status

- Kinds: `available` (default), `meeting`, `busy`, `away`. Optional `until` (epoch ms). When `until` passes, status returns to `available` automatically (checked every 30 s and at start).
- Set from the me chip menu (Available / In a meeting / Busy / Away, then "for 30 min / 1 hour / 2 hours / until I change it") and from Settings → Profile.
- Persisted in settings (`myStatus: {kind, until?}`), survives restart.
- Effect on knocks: status is informational only — teammates can still knock (Paused remains the way to block knocks).
- Sent in the `presence` message as `status: {kind, until?}` (optional field). Missing/invalid → `available`. Screen-locked `away` stays a separate flag and wins for display ("Away").
- Display text (core function, used by tray, rows and card tags): `Available` / `In a meeting` / `In a meeting · till hh:mm` / `Busy · till hh:mm` / `Away`. Precedence: Offline > Needs update > Paused > locked Away > my outgoing knock view (Knocking…, Coming…) > status.

### Last seen

- When a peer goes from online to offline, store `lastSeen = now` in the peer cache (`peers.json`), keyed by peerId. On startup cached peers carry their stored `lastSeen`.
- Text: "Last seen just now" (< 1 min), "Xm ago", "Xh ago", "yesterday", "Xd ago", "Xw ago". Unknown → "Offline".

### Message box (prompt window)

- Window 440×(auto ≈ 300–360). Same look as the floor (white, rounded, dark Send).
- Header: the teammate's face (ring coloured by their status), name, status line.
- **Reply mode**: context bubble with what they sent ("Stark knocked · just now" + message text, or "Stark is calling you" for a plain knock); input (placeholder "Type a reply…", counter `n / 80`); chips = the knock's own reply labels + 👍 + 😂 (deduped); clicking a chip sends that reply immediately (same as the overlay buttons).
- **Custom mode** (✏️ Custom…, and the reply peek's ✏️ Reply…): input (counter `n / 40`), **Pose** chips (Standing, Wave, Coffee, Yawn, Need help, Thumbs up, One sec — default Standing), chips of my saved messages (clicking one sends that saved message as-is, with its pose and replies), Send button labelled **Knock**.
- Footer hint "Enter to send · Esc to close", Cancel, Send/Knock. Errors inline as today. Enter/Esc/IME behaviour unchanged.

### Settings

- Opens as a panel over the floor (in the main window), not a separate window. Left nav: Profile, Messages, Notifications, Network; version at the bottom. Cancel / Save at the bottom (Save applies everything; Cancel discards). Esc closes (= Cancel).
- **Profile**: my character in a mini office window + quick-pick row of up to 6 cast faces (current first) + "See all characters →" (opens today's picker window); display name; My status (4 options + Until select).
- **Messages**: today's editor restyled: each message is a card (text input, pose select, reply chips with ✕ and "+ reply", up/down reorder buttons, delete); "Just knock always comes first" pinned note; "+ Add message". Same validation and limits as today.
- **Notifications**: Chime (= !muted), Pause knocks (= paused), **Start with my computer** (new).
- **Network**: relay status line, Port (+ restart hint), Manual peers textarea.
- **Start with my computer**: off → write `~/.config/autostart/deskknock.desktop` containing `Hidden=true` (overrides the system-wide /etc/xdg entry per the XDG autostart spec); on → remove that file if it is ours (contains `Name=DeskKnock` and `Hidden=true`). Reported state = not (our Hidden=true override exists). Existing `ensureAutostart` behaviour is kept.

## Protocol / data changes (all within v3, unreleased)

- `presence`: `{t:'presence', paused, away, status?: {kind:'available'|'meeting'|'busy'|'away', until?: number}}`. Decoder: invalid/missing status → `{kind:'available'}`; `until` must be a finite number > 0 else dropped.
- `PeerView` gains `status: MyStatus` and `lastSeen: number | null`.
- `Settings` gains `myStatus: MyStatus` (default available).
- `AppState` gains `cast: CastEntry[]` (for Profile quick picks) and `autostart: boolean`.
- Prompt options gain an optional context payload: `{mode:'reply'|'custom', peer:{name, characterId, statusText}, knock?:{text?: string, replies: string[]}, savedMessages?: KnockMessage[]}`.

## Left to the builder

- Exact sky colours per time band; skyline drawing (inline SVG generated once per card, seeded by peerId so it doesn't change between renders).
- Exact animation timing within the budget above.
- Component split inside `src/renderer/main/` (e.g. `OfficeFloor`, `OfficeCard`, `TopBar`, `SettingsPanel/*`).
- Keyboard: Tab order and focus rings must work; Knock reachable by keyboard.

## Testing

- Core: status decode/encode, status text and precedence, until-expiry, last-seen formatting, presence carries status, peer cache stores lastSeen, autostart override file on/off.
- Renderer: floor sections and counts, search and filter, card states (knocking/coming/reply bubble/offline with last seen), Knock ▾ menu unchanged behaviour, Settings sections save the same fields as today plus myStatus/autostart, prompt modes (chips send, pose chosen, saved message sends).
- Manual: real window on 1080p and a small 1366×768 laptop; 30 fake peers scroll smoothly; CPU stays low when idle.

## Builder questions settled (my calls, after the builder check)

1. **Autostart switch only when the system entry exists.** Show "Start with my computer" only if `/etc/xdg/autostart/deskknock.desktop` exists (the .deb installs it). Otherwise the switch is hidden, since there is nothing to turn on or off.
2. **`ensureAutostart` must not undo the override.** Our override file is `[Desktop Entry]`, `Type=Application`, `Name=DeskKnock`, `Hidden=true`. `isOutdatedOwnEntry` must return false for any file containing `Hidden=true`, so the launch-time upgrade never rewrites it.
3. **Reply bubble state lives in main-process memory only.** The answered outgoing view already holds the reply; add `at` (answer time) to the answered views for "Replied 2 min ago". It is not persisted, so a restart clears it. It survives the peer going offline and is replaced when I knock them again.
4. **Receivers check `until` against their own clock.** Status display takes `now`. An expired `until` shows as Available even if no fresh presence arrived. The sender broadcasts presence on every status change and when its own `until` expires. The main window already ticks every second.
5. **Limits stay as they are.** Custom messages use the existing `MAX_MESSAGE_LEN` (40) and replies use `MAX_TYPED_REPLY_LEN` (80).
6. **Settings works on a draft.** The panel's draft is seeded from current settings when it opens. Save writes the draft, including status, and Cancel discards it. A status change made through the me chip while the panel is open is overwritten if the panel is then saved. This is acceptable and rare.
