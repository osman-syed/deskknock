# Office floor, My status, Last seen, message box and Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the list window with the animated Office floor, add My status and Last seen, and restyle the message box and Settings to match. All of this ships in 0.4.0.

**Architecture:**
- New pure core modules (`status.ts`) plus small extensions to protocol, peers, store and engine carry the data.
- Main wires the new data into presence, state and IPC, and adds an autostart override.
- The renderer gets new components under `src/renderer/main/` (floor, card, top bar, settings panel) and a redesigned `Prompt`.
- Existing knock and menu behaviour is reused, not rewritten.

**Tech Stack:** Electron 33 (XWayland), React 18, TypeScript, Vitest with Testing Library (jsdom), electron-vite.

**Spec:** `docs/superpowers/specs/2026-12-14-deskknock-office-floor-design.md`. Mockups are in `.superpowers/brainstorm/3575606-1796984923/content/` (`office-v2.html`, `prompt-v2.html`, `settings-v2.html`). They are the visual reference for colours and spacing.

## Global Constraints

**Protocol, data and security**
- Stay on `PROTOCOL_VERSION` 3. The new presence `status` field is optional. A missing or invalid status → `{kind:'available'}`. An `until` that is not a finite number > 0 is dropped.
- Status kinds are exactly `available | meeting | busy | away`.
- Status display precedence: Offline > Needs update > Paused > locked Away > outgoing knock view > my-status.
- Status labels: `Available`, `In a meeting`, `In a meeting · till hh:mm`, `Busy`, `Busy · till hh:mm`, `Away`, `Away · till hh:mm`.
- Receivers judge `until` against their own clock; an expired `until` means `available`. The sender broadcasts presence on every status change and when its own `until` expires (check every 30 s).
- Status is informational only. It never blocks knocks; only Paused does.
- Last seen formats as:
  - `Last seen just now` (< 60 s)
  - `Last seen Xm ago` (< 60 min)
  - `Last seen Xh ago` (< 24 h)
  - `Last seen yesterday` (< 48 h)
  - `Last seen Xd ago` (< 7 d)
  - `Last seen Xw ago`
  - Unknown → `Offline`
- `lastSeen` is persisted in `peers.json` per peer. It is set when a peer goes from online to offline.
- Never open, print or commit `team.json`.
- Renderer input is untrusted. Every new IPC checks its sender (`fromMain`, or the prompt window) and validates its payload.

**Office floor UI**
- Main window: 1000×700 default, min 680×480, `autoHideMenuBar: true`.
- Grid: `repeat(auto-fill, minmax(210px, 1fr))`.
- Sections: `Online · M`, then `Offline · K`. The offline section is hidden when the filter is Online.
- Empty-state copy:
  - `No teammates yet. They appear here when DeskKnock runs on the same network.`
  - `No one matches "<query>"`
- Status tag dot colours: available `#22b35e`, meeting `#8b5cf6`, busy `#f59e0b`, away/offline/needs-update `#b8bdc6`, paused `#e5484d`.
- Accents: dark `#1d2230` for primary buttons, orange `#e8743b` for knock-pending pulse and hover. Font stack `"Ubuntu Sans", Ubuntu, system-ui, sans-serif`.
- Animation budget:
  - Breathing is CSS on online cards.
  - Blink timers run only for cards intersecting the viewport.
  - At most one spontaneous wave every 6000 ms across the floor.
  - Hover shows pose `wave` for 2000 ms.
  - `prefers-reduced-motion: reduce` disables breathing, blinking and waves.

**Message box and Settings**
- Message box limits stay at the existing constants: custom `MAX_MESSAGE_LEN` (40), reply `MAX_TYPED_REPLY_LEN` (80).
- Quick reply chips are the knock's own reply labels, then `👍`, then `😂`, deduped.
- Custom-mode pose chip labels are Standing / Wave / Coffee / Yawn / Need help / Thumbs up / One sec, for `idle / wave / coffee / yawn / help / thumbs / onesec`.
- Settings is a panel inside the main window. Its sections are Profile, Messages, Notifications and Network.
  - It works on a draft seeded on open. Save applies the draft; Cancel and Esc discard it.
  - The "Start with my computer" switch is shown only when `/etc/xdg/autostart/deskknock.desktop` exists.
  - Turning it off writes `~/.config/autostart/deskknock.desktop` with exactly these lines: `[Desktop Entry]`, `Type=Application`, `Name=DeskKnock`, `Hidden=true`. Turning it on deletes that file only if it contains `Hidden=true` and `Name=DeskKnock`.
  - `isOutdatedOwnEntry` returns false for files containing `Hidden=true`.

**Process**
- Git commits have no co-author or attribution lines.

## Review Focus

1. **Peer with no or garbage `status`.** A 0.4.0 dev build without the field, or a hostile value, shows `Available` and never throws (Task 1 test `presence without status decodes as available`).
2. **Clock skew.** A peer's `until` already in my past shows `Available` (Task 1 test `expired until reads as available`).
3. **Long names and long reply text.** These must not break the card. The name ellipsises with a `title` attribute, and the bubble is clamped to 3 lines (Task 4 test `long name keeps full text in title`).
4. **Many teammates (30+).** No more than one spontaneous wave per 6 s, and offline cards render no figure (Task 4 tests `wave scheduler picks at most one per tick` and `offline card has no figure`).
5. **Settings Cancel after edits.** Cancel leaves settings, paused and autostart untouched, with no IPC sent (Task 5 test `cancel sends nothing`).

---

### Task 1: Core status model, presence status, status text

**Files:**
- Create: `src/core/status.ts`, `tests/core/status.test.ts`
- Modify:
  - `src/core/protocol.ts` (presence `status?`)
  - `src/core/peers.ts` (`PeerView.status`, `setPresence` takes status)
  - `src/core/store.ts` (`Settings.myStatus`, load default)
  - `src/core/settingsInput.ts` (accept `myStatus`)
  - `src/core/statusText.ts` (status after view)
  - `src/core/trayItems.ts` (dot for meeting/busy → 🟡, away → 🔴, if idle)
- Tests: `tests/core/protocol.test.ts`, `peers.test.ts`, `store.test.ts`, `settingsInput.test.ts`, `statusText.test.ts`, `trayItems.test.ts`

**Interfaces:**
- Produces, in `src/core/status.ts`:
  - `type StatusKind = 'available'|'meeting'|'busy'|'away'`
  - `interface MyStatus { kind: StatusKind; until?: number }`
  - `const AVAILABLE: MyStatus`
  - `parseStatus(raw: unknown): MyStatus`. Never throws; anything invalid → AVAILABLE.
  - `effectiveStatus(s: MyStatus, now: number): MyStatus`. An expired `until` → AVAILABLE.
  - `statusLabel(s: MyStatus, now: number): string`. Labels per Global Constraints; local `hh:mm` 24 h, the same as `statusText`'s busy view.
  - `STATUS_COLORS: Record<StatusKind,string>`
- Produces in other files:
  - Protocol presence: `{ t:'presence'; paused:boolean; away:boolean; status?: MyStatus }`
  - `PeerView.status: MyStatus`, default AVAILABLE
  - `PeerRegistry.setPresence(peerId, p: {paused:boolean; away:boolean; status?: MyStatus})`. The registry resets status to AVAILABLE when the peer goes offline.
  - `Settings.myStatus: MyStatus`
- `statusText(v, peer, now)` keeps its signature. When the view is idle and the peer is online/compatible/unpaused/not locked away, the label is `statusLabel(effectiveStatus(peer.status, now), now)`, except that `available` shows `''`, as today. `knockEnabled` is unchanged.

- [ ] **Step 1: Write the failing tests**
  - `status.test.ts`:
    - `parseStatus(undefined)`, `parseStatus({kind:'x'})` and `parseStatus('busy')` all equal `{kind:'available'}`.
    - `parseStatus({kind:'busy', until: 'x'})` equals `{kind:'busy'}`.
    - `parseStatus({kind:'meeting', until: 1_700_000_000_000})` keeps `until`.
    - `expired until reads as available`: `effectiveStatus({kind:'busy', until: 1000}, 2000)` equals AVAILABLE.
    - `statusLabel({kind:'meeting', until: <today 15:00 local>}, <today 14:00>)` is `'In a meeting · till 15:00'`.
    - `statusLabel({kind:'away'}, 0)` is `'Away'`.
  - `protocol.test.ts`:
    - `presence without status decodes as available`: decode `{t:'presence',paused:false,away:false}` → `status` equals AVAILABLE.
    - A presence with `status:{kind:'meeting'}` round-trips.
    - A presence with `status:{kind:'../x'}` decodes with AVAILABLE.
  - `peers.test.ts`:
    - `setPresence` with a status shows in `list()`.
    - `setOnline(false)` resets status to AVAILABLE.
  - `statusText.test.ts`:
    - idle + peer meeting until 15:00 → label `'In a meeting · till 15:00'`, knockEnabled true.
    - idle + paused peer → `'Paused'`.
    - knocking + busy status → `'Knocking…'`.
  - `trayItems.test.ts`: idle + meeting → 🟡.
  - `store.test.ts`: loading settings without `myStatus` → AVAILABLE; a saved `myStatus` round-trips.
  - `settingsInput.test.ts`: `myStatus` is accepted via `parseStatus`; a missing `myStatus` keeps `cur.myStatus`.
- [ ] **Step 2:** Run `npx vitest run tests/core` and confirm the new tests FAIL.
- [ ] **Step 3:** Implement the interfaces above. Protocol `encode` passes `status` through; `decode` uses `parseStatus` (decode always sets `status`).
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`. Everything should PASS; fix callers broken by the new required fields (`app.ts` presence handling may pass `status: m.status`).
- [ ] **Step 5:** Commit with `feat: my status in presence, peers, settings and status text`.

### Task 2: Last seen and answer time

**Files:**
- Modify:
  - `src/core/peers.ts` (lastSeen)
  - `src/core/store.ts` (`cachePeer` keeps lastSeen; `setLastSeen`)
  - `src/core/status.ts` (`lastSeenText`)
  - `src/core/knockEngine.ts` (answered views carry `at`)
  - `src/core/statusText.ts` (no change in labels; types only)
- Tests: `tests/core/status.test.ts`, `peers.test.ts`, `store.test.ts`, `knockEngine.test.ts`

**Interfaces:**
- `lastSeenText(lastSeen: number | null, now: number): string`, per Global Constraints.
- `PeerView.lastSeen: number | null`.
  - `PeerRegistry` constructor accepts `cached: (PeerProfile & { lastSeen?: number | null })[]`.
  - `setOnline(peerId, false, now = Date.now())` sets `lastSeen = now` when the peer was online.
  - The registry emits `'lastSeen'` with `(peerId, t)` so main can persist it.
- `Store.loadCachedPeers(): (PeerProfile & { lastSeen: number | null })[]`, with lastSeen validated as a finite number > 0, else null.
- `Store.setLastSeen(peerId: string, t: number): void` updates `peers.json`.
- `cachePeer(p)` preserves an existing lastSeen.
- Answered `OutgoingView`s `coming | busy | text | dismissed` gain `at: number`, the engine's `now()` when the reply arrived. `idle` is unchanged.

- [ ] **Step 1: Failing tests**
  - `lastSeenText(null, 0)` is `'Offline'`.
  - `lastSeenText(now-30_000, now)` is `'Last seen just now'`.
  - The thresholds give `'Last seen 5m ago'`, `'Last seen 3h ago'`, `'Last seen yesterday'`, `'Last seen 3d ago'` and `'Last seen 2w ago'`.
  - Registry: online → offline at t=5000 gives `lastSeen` 5000 and emits `'lastSeen'`. Going offline when it was already offline doesn't change it.
  - Store: `setLastSeen`, then `cachePeer` of the same peer, keeps lastSeen. A corrupt lastSeen → null.
  - Engine: reply `text` at now=1234 → the view includes `at: 1234`. Update existing view expectations to include `at`.
- [ ] **Step 2:** Run `npx vitest run tests/core` and confirm FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`; both should PASS.
- [ ] **Step 5:** Commit with `feat: last seen for offline teammates; answered knocks remember when`.

### Task 3: Main wiring: presence status, my-status IPC, last seen, AppState, autostart switch, window size

**Files:**
- Modify:
  - `src/main/app.ts`
  - `src/main/autostart.ts`
  - `src/core/appState.ts`
  - `src/preload/index.ts`
  - `src/renderer/main/App.tsx` (the `DeskKnockApi` type only)
- Tests: `tests/main/autostart.test.ts` (create if missing), `tests/core/appState.test.ts` (if present)

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - `AppState` gains `cast: CastEntry[]` and `autostart: { available: boolean; enabled: boolean }`.
  - `DeskKnockApi` gains:
    - `setMyStatus(s: MyStatus): void`
    - `setPaused(paused: boolean): void`
    - `setAutostart(enabled: boolean): void`
  - IPC channels `deskknock:setMyStatus`, `deskknock:setPaused` and `deskknock:setAutostart` are main-window only. Payloads are validated (`parseStatus`; booleans only).
  - In `autostart.ts`:
    - `SYSTEM_AUTOSTART = '/etc/xdg/autostart/deskknock.desktop'`
    - `autostartState(homeDir: string, systemFile = SYSTEM_AUTOSTART): { available: boolean; enabled: boolean }`
    - `setAutostart(homeDir: string, enabled: boolean): void`
    - `isOutdatedOwnEntry` excludes `Hidden=true`.
- Behaviour:
  - The presence message includes `status: settings.myStatus` (sent as stored).
  - `setMyStatus` saves settings, broadcasts presence and pushes state.
  - A 30 s interval clears an expired `settings.myStatus` (→ AVAILABLE), saves, broadcasts and pushes.
  - On `presence`, pass `status` to `registry.setPresence`.
  - `registry.on('lastSeen', (id, t) => store.setLastSeen(id, t))`.
  - Construct the registry with cached peers including lastSeen.
  - The main window is `width:1000, height:700, minWidth:680, minHeight:480`.

- [ ] **Step 1: Failing tests**
  - In `tests/main/autostart.test.ts`, use a temp home dir and a temp system file:
    - `autostartState` with no system file → `{available:false, enabled:false}`.
    - With a system file and no override → `{available:true, enabled:true}`.
    - `setAutostart(home,false)` writes the exact four-line override, and the state becomes `enabled:false`.
    - `setAutostart(home,true)` removes our override but leaves a foreign file (without `Name=DeskKnock`) in place.
    - `ensureAutostart` leaves a `Hidden=true` override untouched.
- [ ] **Step 2:** Run `npx vitest run tests/main/autostart.test.ts` and confirm FAIL.
- [ ] **Step 3:** Implement the autostart functions, the main wiring, the preload methods and the AppState fields.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit` and `npm run build`; all should PASS.
- [ ] **Step 5:** Commit with `feat: broadcast my status, persist last seen, autostart switch, bigger main window`.

### Task 4: Office floor (main window)

**Files:**
- Create:
  - `src/renderer/main/OfficeFloor.tsx` (sections, search/filter, empty states)
  - `src/renderer/main/OfficeCard.tsx` (window view, tag, bubble, info row)
  - `src/renderer/main/TopBar.tsx` (brand, me chip with status menu, search, segmented filter, relay/update pills, ⚙)
  - `src/renderer/main/KnockButton.tsx` (split Knock ▾ with the menu, moved from `PeerRow`)
  - `src/renderer/main/scene.ts` (pure helpers: `skyFor(hour:number):string`, `skylineRects(seed:string): {x:number;w:number;h:number}[]`, `pickWaver(ids:string[], lastWaveAt:number, now:number, rand:()=>number): string|null`)
  - `src/renderer/main/floor.css.ts` (exported CSS string, injected once like `CastFigure`)
- Modify:
  - `src/renderer/main/App.tsx` (uses `TopBar` + `OfficeFloor`, keeps the error banner and the settings toggle)
  - `src/renderer/main/index.html` (drop the old polish CSS that the new CSS replaces)
- Delete: `src/renderer/main/PeerRow.tsx`, `tests/renderer/PeerRow.test.tsx` (their behaviour moves to the KnockButton/OfficeCard tests)
- Tests: `tests/renderer/OfficeFloor.test.tsx`, `OfficeCard.test.tsx`, `KnockButton.test.tsx`, `tests/renderer/scene.test.ts`, `App.test.tsx` (update)

**Interfaces:**
- Consumes:
  - `CastFigure`/`CastFace` (`src/renderer/shared/CastFigure.tsx`)
  - `statusText`, `statusLabel`, `effectiveStatus`, `lastSeenText`, `STATUS_COLORS`
  - `DeskKnockApi.setMyStatus`
- `OfficeCard` props: `{ peer: PeerView; view: OutgoingView; now: number; messages: readonly KnockMessage[]; animate: boolean; waving: boolean; onKnock; onCustom; onCancel }`.
  - Its sub-line shows:
    - `Knocking… Ns` for pending views
    - `Answered just now` when `now - at < 60 s`
    - `Replied Xm ago` (or `Replied just now`) for a text reply
  - Its reply bubble shows when the view is `text` (caption = name), `coming` (`Coming!`) or `busy` (`Busy, ~5 min`).
- `pickWaver` returns null if `now - lastWaveAt < 6000`; otherwise it returns one id chosen by `rand`.

- [ ] **Step 1: Failing tests**
  - `scene.test.ts`:
    - `skyFor` returns distinct gradients for hours 8, 14, 19 and 23.
    - `skylineRects('a')` deep-equals another call with `'a'`, and differs from `'b'`.
    - `wave scheduler picks at most one per tick`: `pickWaver(['a','b'], 0, 5999, ()=>0)` is null, and `pickWaver(['a','b'], 0, 6000, ()=>0.9)` is `'b'`.
  - `OfficeCard.test.tsx`:
    - The online card renders a `[data-frame]` figure and the tag text `In a meeting · till 15:00`.
    - `offline card has no figure`: `querySelector('[data-frame]')` is null, the tag is `Last seen 2h ago`, and Knock is disabled.
    - A knocking view → the button reads `Cancel`, and clicking it calls `onCancel(peerId)`.
    - A `text` view at now-120 000 → bubble text present, sub-line `Replied 2m ago`.
    - `long name keeps full text in title`.
    - Knock ▾ menu items are `Just knock`, the messages, then `✏️ Custom…`, exactly as before (port the old PeerRow tests).
  - `OfficeFloor.test.tsx`:
    - With 2 online and 1 offline peer, the section headings are `Online · 2` and `Offline · 1`.
    - Typing `st` in `Search teammates` leaves only Stark.
    - A query with no match → `No one matches "zz"`.
    - The `Online · 2` filter hides the offline heading.
    - No peers → the no-teammates copy.
  - `TopBar.test.tsx` (inside OfficeFloor or separate): the me chip shows my name and `Available`. Choosing `In a meeting` → `1 hour` calls `setMyStatus({kind:'meeting', until: now+3_600_000})` (inject `now`).
- [ ] **Step 2:** Run `npx vitest run tests/renderer` and confirm FAIL.
- [ ] **Step 3:** Implement.
  - Follow the Office floor section of the spec and the `office-v2.html` mockup for visuals.
  - Use an IntersectionObserver for `animate` per card, and treat it as `true` when the API is missing (jsdom).
  - Honour `prefers-reduced-motion`.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit` and `npm run build`; all should PASS.
- [ ] **Step 5:** Commit with `feat: office floor main window`.

### Task 5: Settings panel

**Files:**
- Create:
  - `src/renderer/main/settings/SettingsPanel.tsx` (overlay panel, nav, draft, Save/Cancel/Esc)
  - `ProfileSection.tsx`
  - `MessagesSection.tsx` (today's editor logic, moved from `Settings.tsx` and restyled)
  - `NotificationsSection.tsx`
  - `NetworkSection.tsx`
- Delete: `src/renderer/main/Settings.tsx` (its tests move to `tests/renderer/SettingsPanel.test.tsx`)
- Modify: `src/renderer/main/App.tsx` (⚙ opens the panel)
- Tests: `tests/renderer/SettingsPanel.test.tsx` (port every existing `Settings.test.tsx` case, including the pose dropdown and message validation)

**Interfaces:**
- Consumes:
  - `AppState.cast` and `AppState.autostart`
  - `DeskKnockApi.saveSettings`, `setPaused`, `setAutostart` and `chooseCharacter`
  - `CastFace`
  - `MyStatus`
- Save does three things:
  - calls `saveSettings({...draft settings incl. myStatus})`;
  - calls `setPaused(draft.paused)` only if it changed;
  - calls `setAutostart(draft.autostart)` only if it changed and autostart is available.
- A quick-pick face click sets `draft.characterId`, and Save sends it. Main must accept `characterId` in `sanitizeSettings` only when it is in the cast. Add this to `settingsInput.ts` (Task 5 owns it) with a test.
- Choosing `See all characters →` calls `chooseCharacter()`.

- [ ] **Step 1: Failing tests**
  - The nav shows Profile, Messages, Notifications and Network. Clicking one switches the heading.
  - Profile: name input; status option `Busy` + `30 min` → Save sends `myStatus:{kind:'busy', until: now+1_800_000}`.
  - A quick-pick face click, then Save, sends `characterId:'c03'`.
  - Notifications:
    - toggling Chime off, then Save, sends `muted:true`;
    - toggling Pause on, then Save, calls `setPaused(true)`;
    - the autostart switch is absent when `autostart.available` is false.
  - `cancel sends nothing`: edit the name, toggle pause, click Cancel. No API is called and the panel closes. Esc behaves the same.
  - All ported `Settings.test.tsx` cases pass against the Messages section.
  - In `settingsInput.test.ts`: `characterId` is accepted only if it is in the cast passed in. Change the signature to `sanitizeSettings(raw, cur, castIds: readonly string[])` and update the caller in `app.ts`.
- [ ] **Step 2:** Run `npx vitest run tests/renderer/SettingsPanel.test.tsx tests/core/settingsInput.test.ts` and confirm FAIL.
- [ ] **Step 3:** Implement per the spec's Settings section and the `settings-v2.html` mockup.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit` and `npm run build`; all should PASS.
- [ ] **Step 5:** Commit with `feat: settings panel with profile, messages, notifications and network`.

### Task 6: Message box (prompt window) redesign

**Files:**
- Modify:
  - `src/core/prompt.ts` (context types and validation)
  - `src/main/prompt.ts` (window 440×360; `prompt:chip` IPC; submit with pose)
  - `src/main/overlay.ts` (reply prompt passes context and handles chips)
  - `src/main/app.ts` (custom prompt passes context, pose and saved messages)
  - `src/preload/index.ts` (`promptApi.chip(index)`; `submit(text, pose?)`)
  - `src/renderer/prompt/Prompt.tsx`
- Tests: `tests/core/prompt.test.ts`, `tests/renderer/Prompt.test.tsx`

**Interfaces:**
- `PromptOptions` gains `context?: PromptContext`:

  ```ts
  type PromptContext =
    | { mode: 'reply'; peer: { name: string; characterId: string; statusText: string };
        said: string | null; replies: string[] }
    | { mode: 'custom'; peer: { name: string; characterId: string; statusText: string };
        saved: { text: string; pose: MessagePose }[] };
  ```

  - `said` is the knock's message text; null means a plain knock.
  - `replies` are the chip labels, already including 👍 and 😂, deduped.
  - `promptOptions()` cleans every string and caps `replies` and `saved` at 8.
- `openPrompt` options gain:
  - `onChip?: (index: number) => Promise<string | null>`. The index is into `replies` or `saved`. It is validated as an integer in range in main, and it closes the window on a null result.
  - `onSubmit(text, pose?)`. Pose is validated with `isMessagePose`; anything invalid → `'idle'`.
- Reply-mode chip semantics: `classifyButton(label)` → `engine.answer`, the same as the overlay buttons.
- Custom-mode chip semantics: it sends that saved message exactly as stored, through `knockWith`.

- [ ] **Step 1: Failing tests**
  - `prompt.test.ts`:
    - `promptOptions` strips control characters from `context.said` and caps `replies` at 8.
    - An invalid `context.mode` → the context is dropped.
  - `Prompt.test.tsx`:
    - Reply mode shows the name, the `said` text, chips `Coming`, `Busy · 5 min`, `👍`, `😂` and the counter `0 / 80`. Clicking `👍` calls `onChip(2)`.
    - Custom mode shows the pose chips with `Standing` selected. Choosing `Coffee`, typing `lunch?` and pressing Enter → `onSubmit('lunch?', 'coffee')`, and the button label is `Knock`.
    - A saved-message chip click calls `onChip(i)`.
    - Without a context, it renders the old minimal layout (title, input, Send). Existing tests still pass.
    - Enter, Esc and IME behaviour are unchanged; port the existing tests.
- [ ] **Step 2:** Run `npx vitest run tests/core/prompt.test.ts tests/renderer/Prompt.test.tsx` and confirm FAIL.
- [ ] **Step 3:** Implement per the spec's Message box section and the `prompt-v2.html` mockup.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit` and `npm run build`; all should PASS.
- [ ] **Step 5:** Commit with `feat: message box shows who and what, quick chips, pose choice`.

### Task 7: Docs and package

**Files:**
- Modify: `docs/MANUAL-CHECKS.md` (new section `## Office floor`), `docs/INSTALL.md` (0.4.0 note mentions My status)

- [ ] **Step 1:** Write `## Office floor` manual checks:
  - sections and counts;
  - search and filter;
  - hover wave;
  - knocking pulse and Cancel;
  - reply bubble;
  - blinds and last seen after a teammate quits;
  - my status from the me chip shows on a teammate's card, in their tray, and expires;
  - the Settings panel's Save and Cancel;
  - the autostart switch (log out and in);
  - both message box modes;
  - 1366×768 fit;
  - idle CPU under 5% with 10+ teammates (`top`).
- [ ] **Step 2:** Run `npm test`, `npm run build` and `npm run dist`. All should PASS, and `dist/deskknock_0.4.0_amd64.deb` should exist.
- [ ] **Step 3:** Commit with `docs: office floor manual checks and 0.4.0 notes`.
