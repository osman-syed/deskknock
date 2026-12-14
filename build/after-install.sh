#!/bin/bash

if type update-alternatives >/dev/null 2>&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/${executable}' -a -e '/usr/bin/${executable}' -a "`readlink '/usr/bin/${executable}'`" != '/etc/alternatives/${executable}' ]; then
        rm -f '/usr/bin/${executable}'
    fi
    update-alternatives --install '/usr/bin/${executable}' '${executable}' '/opt/${sanitizedProductName}/${executable}' 100 || ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
else
    ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
fi

# DeskKnock: always install chrome-sandbox as a root-owned setuid helper
# (the stock template only does this when user namespaces are unavailable).
chown root:root '/opt/${sanitizedProductName}/chrome-sandbox' || true
chmod 4755 '/opt/${sanitizedProductName}/chrome-sandbox' || true

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# Install apparmor profile. (Ubuntu 24+)
# First check if the version of AppArmor running on the device supports our profile.
# This is in order to keep backwards compatibility with Ubuntu 22.04 which does not support abi/4.0.
# In that case, we just skip installing the profile since the app runs fine without it on 22.04.
#
# Those apparmor_parser flags are akin to performing a dry run of loading a profile.
# https://wiki.debian.org/AppArmor/HowToUse#Dumping_profiles
#
# Unfortunately, at the moment AppArmor doesn't have a good story for backwards compatibility.
# https://askubuntu.com/questions/1517272/writing-a-backwards-compatible-apparmor-profile
if apparmor_status --enabled > /dev/null 2>&1; then
  APPARMOR_PROFILE_SOURCE='/opt/${sanitizedProductName}/resources/apparmor-profile'
  APPARMOR_PROFILE_TARGET='/etc/apparmor.d/${executable}'
  if apparmor_parser --skip-kernel-load --debug "$APPARMOR_PROFILE_SOURCE" > /dev/null 2>&1; then
    cp -f "$APPARMOR_PROFILE_SOURCE" "$APPARMOR_PROFILE_TARGET"

    # Updating the current AppArmor profile is not possible and probably not meaningful in a chroot'ed environment.
    # Use cases are for example environments where images for clients are maintained.
    # There, AppArmor might correctly be installed, but live updating makes no sense.
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      # Extra flags taken from dh_apparmor:
      # > By using '-W -T' we ensure that any abstraction updates are also pulled in.
      # https://wiki.debian.org/AppArmor/Contribute/FirstTimeProfileImport
      apparmor_parser --replace --write-cache --skip-read-cache "$APPARMOR_PROFILE_TARGET"
    fi
  else
    echo "Skipping the installation of the AppArmor profile as this version of AppArmor does not seem to support the bundled profile"
  fi
fi

# DeskKnock: start in the tray at every login for all users. A per-user
# ~/.config/autostart/deskknock.desktop (same filename) overrides this entry.
mkdir -p /etc/xdg/autostart
cat > /etc/xdg/autostart/deskknock.desktop <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=DeskKnock
Comment=Knock on a colleague's screen
Exec=/opt/${sanitizedProductName}/${executable} --hidden
Terminal=false
X-GNOME-Autostart-enabled=true
NoDisplay=true
DESKTOP

# DeskKnock: (re)start right away for everyone logged into a desktop, so nobody has to
# log out or run commands. The new app runs as that user inside their own session
# (systemd --user carries DISPLAY/WAYLAND_DISPLAY/DBus). Never fails the install.
# Note: no braces on these shell variables (electron-builder fills in braced names).
APP='/opt/${sanitizedProductName}/${executable}'
for sid in $(loginctl list-sessions --no-legend 2>/dev/null | awk '{print $1}'); do
  stype=$(loginctl show-session "$sid" -p Type --value 2>/dev/null)
  [ "$stype" = "x11" ] || [ "$stype" = "wayland" ] || continue
  u=$(loginctl show-session "$sid" -p Name --value 2>/dev/null)
  [ -n "$u" ] || continue
  case " $done_users " in *" $u "*) continue ;; esac
  done_users="$done_users $u"

  was_running=no
  if pgrep -u "$u" -f "^$APP" >/dev/null 2>&1; then
    was_running=yes
    pkill -u "$u" -f "^$APP" || true
    for i in 1 2 3 4 5 6 7 8 9 10; do pgrep -u "$u" -f "^$APP" >/dev/null 2>&1 || break; sleep 0.5; done
    pkill -9 -u "$u" -f "^$APP" 2>/dev/null || true
  fi

  # Not running and the user switched "start at login" off: leave it off.
  if [ "$was_running" = no ]; then
    home=$(getent passwd "$u" | cut -d: -f6)
    own="$home/.config/autostart/deskknock.desktop"
    if [ -f "$own" ] && grep -Eq '^(Hidden=true|X-GNOME-Autostart-enabled=false)' "$own"; then continue; fi
  fi

  systemd-run --user --machine="$u@.host" --collect --quiet "$APP" --hidden >/dev/null 2>&1 \
    || echo "DeskKnock: could not start for $u; it will start at next login"
done
true
