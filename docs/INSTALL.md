# Installing DeskKnock (Ubuntu, GNOME/Wayland)

## Install

Download the `.deb`, then:

    sudo apt install ./deskknock_0.2.0_amd64.deb

DeskKnock runs in the background and starts automatically at your next login. To start it now without logging out, run once:

    setsid -f deskknock --hidden >/dev/null 2>&1

On first start it picks a random character for you and stays in the tray; no window opens.

## Team relay

The installer contains your team's relay code, so DeskKnock connects teammates from any network: different office networks, Wi-Fi, or home. Teammates on the same network still connect directly. Share the installer only within the team: anyone with it can join your team. The relay only forwards end-to-end-encrypted messages and stores nothing.

The window header shows `Team relay: connected`, or `Team relay unreachable — same-network teammates only` when the relay can't be reached (same-network teammates keep working). Deploying the relay, creating the team code and rotating it: see [RELAY.md](RELAY.md).

## Everyday use

Knock from the tray icon: its menu lists your teammates with their status (Online, Busy until 14:05, ...). Click a name to knock; while the knock is waiting, click it again to cancel. The menu also has `Pause knocks`, `Open DeskKnock` and `Quit`.

The tray icon needs Ubuntu's built-in AppIndicator extension (enabled by default on Ubuntu); on other GNOME setups install the "AppIndicator and KStatusNotifierItem Support" extension.

You only need the window (tray menu → `Open DeskKnock`) to change your character (Settings → Edit my character) or settings.

## Firewall

Only if `ufw` is active (`sudo ufw status`):

    sudo ufw allow 47321/tcp

## Peer not showing up (discovery failed)

Discovery uses mDNS, which some office networks block. In the DeskKnock window open Settings and add the teammate under "Manual peers" (one per line, `ip` or `ip:port`; default port 47321). Find their IP with `hostname -I` on their machine.

## Update

Install the newer `.deb` over the old one:

    sudo apt install ./deskknock_<new-version>_amd64.deb

Then quit DeskKnock from the tray menu and start it again.
