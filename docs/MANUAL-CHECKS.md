# Manual checks (run by Osman)

## Task 1

Run `npm run dev` from `~/Projects/deskknock` (not `/tmp`; it is mounted `nosuid`). Expected: window titled DeskKnock opens. If it fails with the SUID sandbox error, run `sudo chown root:root node_modules/electron/dist/chrome-sandbox && sudo chmod 4755 node_modules/electron/dist/chrome-sandbox` once.

## Task 6

Run two instances on two machines on the office LAN (or one machine plus a second user session); each lists the other within 10 s. If not, note "mDNS blocked" and confirm that a manual IP works.

## Task 7

Add a temporary dev menu item "Test knock from self", which is removed in Task 9. Put Chrome and VS Code each in fullscreen and fire it 4 times. Expected each time: the character appears on top from a random non-top edge, the background is transparent, the chime plays, and **typing continues in the editor with no lost keystrokes** while it animates in.

(The "Test knock from self" item is under the "Dev" menu of the DeskKnock window, `npm run dev`.)

## Task 8

Lock the screen (Super+L) and knock from a second instance → the caller sees `Away`; unlock → the overlay appears. Toggle `Pause knocks` → the caller's button is disabled with `Paused`.

(Needs the Task 9 wiring; the tray icon, its menu and hide-on-close can be checked now with `npm run dev`.)

## Task 9

Manual end-to-end (two machines): knock → overlay → `Coming` → the caller sees a `Coming!` peek for 8 s and the row shows `Coming`. Repeat with `Busy · 5 min` and wait 5 min for the reminder. Quit the caller's app mid-knock → the receiver's overlay closes after about 30 s.

Reply peek arrives while an incoming knock is visible → both are visible on different edges; the knock's buttons still work.

(The Task 7 "Dev → Test knock from self" menu item is gone; the window has Electron's default menu again.)

## Task 10

Manual: change the character, and a connected teammate's list and next knock show the new look.

Carried over from Task 9:
- Launch DeskKnock twice → the second launch only focuses the first window (one tray icon).
- Start another program on port 47321 (e.g. `python3 -m http.server 47321`), then launch DeskKnock → banner says it can't use the port; no peers are dialed.

## Task 11

Step 3 (needs sudo): `sudo apt install ./dist/deskknock_*.deb`. Run `stat -c '%U %a' /opt/DeskKnock/chrome-sandbox` -> `root 4755`. Launch from the app menu -> it runs without `--no-sandbox`. Log out and back in -> it autostarts to the tray.

Step 5 (second machine): install on one teammate's machine and run Task 9 Step 5 between the two machines.

## Background-first & tray knock

1. Fresh config: quit DeskKnock, then `mv ~/.config/DeskKnock ~/.config/DeskKnock.bak`. Run `setsid -f deskknock --hidden >/dev/null 2>&1` -> no window opens, no character picker opens, the tray icon is present.
2. Random character: tray menu -> `Open DeskKnock` -> `Settings` -> `Profile` -> `See all characters →` -> the picker opens with a (random) cast member selected. Close the windows.
3. Repeat step 1 with plain `deskknock` (fresh config again) -> still no window on first run.
4. Tray menu lists teammates (online first, by name) as `Name — Online` / `Offline` / `Paused`...; offline/paused rows are greyed out. With no teammates it shows "No teammates online yet".
5. Click a teammate -> `Just knock` -> they get the knock; the row shows `Name — Knocking… · Cancel`; its sub-menu has only `Cancel`, which cancels. Knock again and have them reply -> the row updates (`Coming` / `Busy until hh:mm` / the reply in quotes) within about a second; about a minute after the answer (at once after a dismiss) the row shows the teammate's own status again.
6. Log out and back in -> DeskKnock is running in the tray with no window (started by `/etc/xdg/autostart/deskknock.desktop`; no new `~/.config/autostart/deskknock.desktop` is created).
6a. A teammate with a long name or a name containing a newline shows as one line, at most 40 characters ending in `…`, in the tray, window and overlay.
7. `sudo apt remove deskknock` -> `/etc/xdg/autostart/deskknock.desktop` is gone (`ls /etc/xdg/autostart/deskknock.desktop` fails). Restore your config with `mv ~/.config/DeskKnock.bak ~/.config/DeskKnock` if wanted.

## Relay

Build with a valid `team.json` (`npm run dist`) and install the `.deb` on at least two laptops.

1. Two laptops on different office networks (e.g. wired and Wi-Fi, or office and home) → each sees the other in the tray and window; knock each way → overlay, reply and peek work. The window's top bar shows a green `Relay on` pill (tooltip `Team relay: connected`).
2. Unplug / disable internet on one laptop (keep its LAN up) → teammates on the same network still appear and can be knocked; the top bar shows a red `Relay down` pill (tooltip `Team relay unreachable — same-network teammates only`).
3. Reconnect the internet → within about a minute the pill says `Relay on` again and the other-network teammate reappears.
4. A teammate still on 0.1.x on the same network still appears and can be knocked.
5. LAN-only build: `mv team.json team.json.bak; DESKKNOCK_LAN_ONLY=1 npm run dist; mv team.json.bak team.json` (`;`, not `&&`, so team.json comes back even if the build fails) → builds; installed, the top bar shows no relay pill and same-network teammates work.

## Messages

1. The peek bubble never takes focus: while a knock (with or without a message) is shown, keep typing in your editor; every keystroke stays in the editor. Clicking a reply button answers without moving focus away from your app.
2. Reply… opens a small window that receives typing: click `✏️ Reply…`. A centred, always-on-top window titled `Reply to <Name>` opens with the caret in its input, and typing goes there (max 80 characters). Enter or `Send` sends it, the window closes, and the caller's peek shows the text. Clicking `✏️ Reply…` again while it is open just brings it to the front.
3. Esc/Cancel closes it: press Esc, or click `Cancel` or the window's ×. The window closes, nothing is sent, and the knock stays shown with its buttons. If the caller cancels (or you answer with a bubble button) while the window is open, it closes by itself and nothing is sent.
4. Typing elsewhere while a knock arrives is never interrupted: type continuously in an editor while a teammate knocks, and while a second knock queues behind it. No keystroke is lost or lands in the overlay.
5. Send each starter message: tray menu → a teammate → each of `Hi 👋`, `Coffee? ☕`, `Bored 😴`, `Need help 🙏` (and the same from the window's `▾` menu). The teammate's overlay shows the message with that message's reply buttons; `Just knock` / the plain `Knock` button shows no message and the `Coming` / `Busy · 5 min` buttons.
6. Custom message: tray → a teammate → `✏️ Custom…` (and window `▾` → `✏️ Custom…`). A window titled `Knock <Name>` opens with the caret in an input (placeholder `Type a message`, max 40 characters). Type `lunch at 1?`, Enter → the window closes and the teammate sees `lunch at 1?` with `Coming` / `Busy · 5 min`. Esc / Cancel / × closes it and sends nothing. Only one such window is open at a time and it is never replaced: with a half-typed `✏️ Custom…` (or `✏️ Reply…`) open, choosing `✏️ Custom…` for anyone or clicking `✏️ Reply…` just brings the open window to the front with its text intact.
7. Each reply type reaches the caller: `Coming` → `Coming!` peek and row `Coming`; `Busy · 5 min` → row `Busy until hh:mm`; a message's own reply (e.g. `Yes ☕`) and a typed `✏️ Reply…` → the caller's peek shows the text and the row shows it in quotes; dismissing → the row shows the teammate's status (no `Seen`). After about a minute every answer gives way to the teammate's status again.
8. Busy reminder re-shows the message: knock with `Coffee? ☕`, the teammate answers `Busy · 5 min`; after 5 minutes their overlay comes back showing `Coffee? ☕` and its buttons again.
9. Custom-message errors keep the window open: open `✏️ Custom…` for a teammate, then have them quit DeskKnock (or pause knocks) and wait until their row shows `Offline` (`Paused`). Send → the window stays open with your text and shows `<Name> is offline` (`<Name> has paused knocks`). With a knock to them still waiting, Send shows `You're already knocking <Name>`. Right after they answer `Busy · 5 min`, Send shows `<Name> just answered — try again in a moment` for 30 s; after `Coming`, a typed reply or a dismiss you can knock again at once. A teammate still on 0.2.x shows `Needs update` and their tray row and `Knock` / `▾` are disabled.
10. Longest message fits: send a 40-character message with three 24-character reply labels (plus `👍`, `😂` and `✏️ Reply…`). The bubble shows the whole message and all buttons without clipping or overflow.
11. Quick replies and messaging back: a knock's bubble has no `Hi! Look here 👋` line and offers `👍` and `😂` next to its reply buttons; clicking one sends it as a reply (the caller's peek and row show it). The caller's reply peek reads `<Name> replied` above the answer and has `✏️ Reply…`, which opens `Knock <Name>` to send a custom message back without opening the tray.

## Cast overlay size (0.4.0)

The overlay window is now **540×400** (was 400×300); the cast figure is 240×240 and the 250 px bubble sits beside it (`OVERLAY_SIZE` in `src/main/overlay.ts`, layout in `src/renderer/overlay/Overlay.tsx`). Knock yourself from a second instance until each edge has come up (bottom-left, bottom-right, left, right), with a plain knock and with the longest message (check 10 above): the whole figure and bubble are visible, the bubble never covers the face, the background stays transparent and typing in your editor is never interrupted.

## Characters

1. Peek at all 4 edges (bottom-left, bottom-right, left, right): the figure is never clipped (apart from its waist cut below the screen edge) and the bubble never overlaps the face.
2. Animations: with a `Hi 👋` knock the figure waves (two frames alternating); an idle figure blinks every few seconds; `Coffee? ☕`, `Bored 😴` and `Need help 🙏` show the coffee, yawn and help poses.
3. Reply peek: answer `Coming` and the caller's peek shows the thumbs-up pose; answer `Busy · 5 min` and it shows the one-sec pose.
4. Tray and peer list show each teammate's character face.
5. Picker: tray menu → `Open DeskKnock` → `Settings` → `Profile` → `See all characters →`, pick another and save; a teammate sees the new character within a few seconds.
6. Pose dropdown: in `Settings` → `Messages` each message has a pose dropdown (`Standing`, `Wave`, `Coffee`, `Yawn`, `Need help`, `Thumbs up`, `One sec`); change one, Save, and the teammate's peek uses that pose.
7. Upgrade 0.3.x → 0.4.0 over the old install and start it with plain `deskknock`: the window opens, messages are kept and a character is assigned automatically.
8. Mixed versions: with one laptop still on 0.3.x, each side shows the other as `Needs update` (not `Offline`), and 0.3.x shows its update banner.
9. Bottom peek: the waist cut never shows above the screen edge, including during the rise bounce.

## Office floor

Run with two or more instances (ideally 10+ teammates for check 12).

1. Sections and counts: the main window shows office cards grouped into sections (online first, offline below), each section header with the right count. A teammate going online/offline moves their card and updates both counts.
2. Search and filter: typing in the search box narrows the cards by name as you type; clearing it restores all. The `All` / `Online` filter hides offline cards when `Online` is selected, and the section counts match what is shown.
3. Hover wave: hovering an online teammate's card makes their character wave for about 2 s, then it stops on its own (hover again to repeat). Offline cards and reduced-motion settings don't wave.
4. Knocking pulse and Cancel: click `Knock` on a card -> the card pulses and shows `Cancel`. Clicking `Cancel` stops the pulse and the card shows `Knock` again; a cancel message goes to the teammate, whose overlay for that knock closes (or the knock leaves their queue if it was waiting) and nothing is sent back.
5. Reply bubble: have the teammate answer (`Coming`, `Busy · 5 min`, a typed reply) -> a reply bubble appears on the card with the answer. It does not fade: it stays until you knock that teammate again, and is cleared if they go offline. The line under the name says `Answered just now` (or `Replied Xm ago` for a typed reply).
6. Blinds and last seen: quit DeskKnock on a teammate's machine -> within about 30 s their card closes its blinds and its tag shows `Last seen just now`, later `Last seen Xm ago`, `Xh ago`, `yesterday`, `Xd ago`, `Xw ago`; a teammate never seen shows `Offline`. Restart it -> blinds open and Last seen disappears. Quit your own app while a teammate is online, wait a few minutes, start it again before they come back -> their card shows `Last seen` from when you quit (also after suspend/resume), not an older time.
7. My status: click the me chip in the top bar and choose `In a meeting` (then `Busy`, `Away`) with an end time. Expected: the teammate's card for you and your entry in their tray menu show `In a meeting · till hh:mm` (`Busy · till hh:mm`, `Away · till hh:mm`; without an end time just the name), and within about 30 s of the end time your status returns to `Available` everywhere (also if your app was closed when it ran out). `Available` clears it at once. A status never blocks a knock: they can still knock you while it is set. The same choice works from Settings -> Profile.
8. Settings Save and Cancel: open Settings (Profile / Messages / Notifications / Network). Change fields (including `Pause knocks` and, on the `.deb`, `Start with my computer`) and click `Cancel`, then repeat and press Esc -> each time nothing is saved, pause and autostart stay as they were, and reopening shows the old values. Change it and click `Save` -> it persists after restarting the app and teammates see profile changes.
9. Autostart switch (.deb install only): `Start with my computer` appears in Settings only on the installed `.deb` (not in `npm run dev`). Turn it off, Save, log out and in -> DeskKnock does not start; turn it on, Save, log out and in -> it starts in the tray.
10. Message box, reply mode: knock a teammate, then from their overlay/peek click `✏️ Reply…` -> the box shows who and what you are replying to, quick chips send a one-click reply, and typing a text plus Enter sends it.
11. Message box, custom mode: card `▾` -> `✏️ Custom…` -> the box shows who it goes to, pose chips choose the character's pose for that knock, and a saved-message chip sends that message straight away (its own text, replies and pose; it does not fill the input). Typing a text and pressing Enter / Send -> the teammate sees the text with the chosen pose. With 10 saved messages all 10 chips are shown (the box scrolls). Esc / Cancel sends nothing.
12. Fit and CPU: at 1366×768 the window shows header, search/filter and cards without clipping or a horizontal scrollbar, and the settings panel's buttons stay visible. With 10+ teammates online and the window open and idle for a minute, `top -p $(pgrep -d, -f deskknock)` shows total CPU under 5%.
13. Empty states and precedence: search for a name nobody has -> `No one matches "<query>"`. With no teammates at all (fresh config, alone on the network) -> `No teammates yet. They appear here when DeskKnock runs on the same network.` A teammate's card tag shows `Offline` (never seen) or `Last seen …` when offline, `Needs update` on an older version and `Paused` when they paused knocks; these win over their status and any answer, and `Knock` is disabled for them.
14. Top bar fit: at the default 1000 px width and at the 680 px minimum, with the relay pill (`Relay on` / `Relay down`) and the `Update available` pill showing, the ⚙ Settings button is always visible and nothing scrolls sideways; hovering a pill shows its full text. Below about 860 px the `DeskKnock` word hides (the logo stays) and the search box narrows.
15. Emoji and 100 characters, two 0.5.0 machines: in the custom message box type a 100-character message that includes emojis (counter shows 100 / 100, a multi-part emoji such as 👍🏽 or 👨‍💻 counts as 1); send it -> the teammate sees all of it in the bubble without covering the character's face. Do the same with a typed reply. The emoji row and ➕ grid work in the message box, the reply box and Settings -> Messages (😊 beside a message; Esc closes only the popover, not Settings).
16. Old teammate (0.4.1): the message box for them shows `<Name> needs DeskKnock 0.5 for longer messages.` and stops at 40 characters (reply at 80); a longer text is never sent.
17. Saved message over 40 characters: for the 0.4.1 peer it is disabled in the tray and ▾ menus with ` (needs update)` after the label; for 0.5.0 peers it works normally.
