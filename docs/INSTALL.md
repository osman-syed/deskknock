# Installing DeskKnock (Ubuntu, GNOME/Wayland)

## Install

Download the `.deb`, then:

    sudo apt install ./deskknock_0.4.1_amd64.deb

DeskKnock starts right away in the tray (the installer starts it for everyone logged into a desktop) and again at every login. If it ever doesn't appear, start it by hand:

    setsid -f deskknock --hidden >/dev/null 2>&1

On the first start after a fresh install it picks a random character for you and stays in the tray; no window opens.

## Team relay

The installer contains your team's relay code, so DeskKnock connects teammates from any network: different office networks, Wi-Fi, or home. Teammates on the same network still connect directly. Share the installer only within the team: anyone with it can join your team. The relay only forwards end-to-end-encrypted messages and stores nothing.

The window's top bar shows a green `Relay on` pill (tooltip `Team relay: connected`), or a red `Relay down` pill (tooltip `Team relay unreachable — same-network teammates only`) when the relay can't be reached (same-network teammates keep working). Deploying the relay, creating the team code and rotating it: see [RELAY.md](RELAY.md).

## Everyday use

Knock from the tray icon: its menu lists your teammates with their status (Online, Busy until 14:05, ...). Each name opens a sub-menu: `Just knock`, one entry per message in your list (`Coffee? ☕`, ...), and `✏️ Custom…` to type a one-off message (up to 40 characters). While a knock is waiting, the sub-menu has only `Cancel`. The menu also has `Pause knocks`, `Open DeskKnock` and `Quit`.

In the window, `Knock` sends a plain knock and the small `▾` next to it offers the same choices. Edit your message list (and each message's reply buttons) in Settings.

The tray icon needs Ubuntu's built-in AppIndicator extension (enabled by default on Ubuntu); on other GNOME setups install the "AppIndicator and KStatusNotifierItem Support" extension.

You only need the window (tray menu → `Open DeskKnock`) to change your character (`Settings` → `Profile` → `See all characters →`) or settings.

## Firewall

Only if `ufw` is active (`sudo ufw status`):

    sudo ufw allow 47321/tcp

## Peer not showing up (discovery failed)

Discovery uses mDNS, which some office networks block. In the DeskKnock window open Settings and add the teammate under "Manual peers" (one per line, `ip` or `ip:port`; default port 47321). Find their IP with `hostname -I` on their machine.

## Update

**0.4.0: everyone upgrades together.** 0.4.0 replaces the drawn characters and photos with a ready-made cast and changes the protocol, so 0.4.0 can't knock older versions and they can't knock it. Each side shows the other as `Needs update`, and 0.3.x shows its update banner. Install 0.4.0 on every teammate's laptop at the same time. The first 0.4.0 start opens the window as usual and assigns you a random character; change it via tray menu → `Open DeskKnock` → `Settings` → `Profile` → `See all characters →`. Your messages are kept. 0.4.0 also adds the office floor window (cards for every teammate with search and an All/Online filter) and My status (Available / In a meeting / Busy / Away with an end time): set it from the chip at the top of the window or in Settings → Profile; teammates see it on your card and in their tray, and offline cards show Last seen. To add characters to the cast, see `docs/characters/PROMPTS.md`.

(History: 0.3.0 was also an everyone-upgrades-together release, because it added messages and changed the protocol.)

Install the newer `.deb` over the old one:

    sudo apt install ./deskknock_<new-version>_amd64.deb

From 0.4.1 on, the installer closes the old DeskKnock and starts the new one by itself. (Installing 0.4.1 over an older version does this too: the new installer does the restart.) If you had switched "Start at login" off and DeskKnock wasn't running, it stays off.
