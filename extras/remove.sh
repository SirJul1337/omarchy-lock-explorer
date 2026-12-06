#!/bin/bash
# Take the plugin off this machine, with everything it put outside its own
# directory, and switch Omarchy's own lock screen back on.
#
#   bash ~/.config/omarchy/plugins/io.github.sirjul1337.lock-explorer/extras/remove.sh
#
# `omarchy plugin remove` cannot run anything of the plugin's, and the boot
# screen lives outside the plugin directory: the addon beside every UKI on the
# ESP, the theme copy under /usr/share/plymouth/themes, the plymouth-quit
# drop-in and the Limine colors. `plymouth/apply.sh stock` is the one path
# that takes all of that back out, and it goes away with the plugin, so a boot
# screen applied before removal stayed for good (issue #96). This runs it
# first, then the opt-ins' own --remove, then removes the plugin.
#
# Before any of that it hands the lock over to Omarchy's own lock screen and
# checks that the built-in one is what answers `omarchy-shell lock`. Omarchy
# only switches its lock back on by itself when the config remembers to
# (cloneSourceRestores, which older configs lack), so the plugin is never
# deleted while it is the only thing that can lock the screen. If the handover
# does not take, the plugin's lock is switched back on, nothing is removed, and
# the script reports which lock answers after checking it, warning when none does.
#
# Your own designs (~/.config/omarchy/lock-designs, boot-designs and
# lock-videos) are left alone.
set -euo pipefail

plugin_id=io.github.sirjul1337.lock-explorer
here=$(cd "$(dirname "$0")" && pwd)
plugin_dir=$(dirname "$here")
state_dir=$HOME/.local/state/omarchy

plugin_enabled() {
  omarchy-shell shell listPlugins 2>/dev/null |
    jq -e --arg id "$1" 'any(.[]; .id == $id and .enabled == true)' >/dev/null 2>&1
}

# The built-in lock and this plugin share the `lock` IPC target. Only the
# plugin's status carries a design, so this tells which of them answers.
builtin_lock_answers() {
  local status
  status=$(omarchy-shell lock status 2>/dev/null) || return 1
  jq -e 'type == "object" and has("passwordPam") and (has("design") | not)' <<<"$status" >/dev/null 2>&1
}

builtin_lock_active() {
  plugin_enabled omarchy.lock && ! plugin_enabled "$plugin_id" && builtin_lock_answers
}

plugin_lock_answers() {
  local status
  status=$(omarchy-shell lock status 2>/dev/null) || return 1
  jq -e 'type == "object" and has("passwordPam") and has("design")' <<<"$status" >/dev/null 2>&1
}

plugin_lock_active() {
  plugin_enabled "$plugin_id" && plugin_lock_answers
}

# Wait up to 10 s for one of the checks above.
wait_for() {
  local _
  for _ in $(seq 1 20); do
    "$@" && return 0
    sleep 0.5
  done
  return 1
}

# Switch Omarchy's own lock screen on, which takes this plugin's place, and wait
# for the shell to load it.
hand_over_lock() {
  omarchy plugin enable omarchy.lock >/dev/null 2>&1 || true
  wait_for builtin_lock_active
}

# The handover did not take. Switch this plugin's lock back on and report the
# lock that actually answers, never one that is only assumed. If neither does,
# try the built-in one once more before giving up.
roll_back() {
  omarchy plugin enable "$plugin_id" >/dev/null 2>&1 || true
  if wait_for plugin_lock_active; then
    echo "Omarchy's own lock screen did not take over, so nothing was removed. This plugin's" >&2
    echo "lock screen is on again. Check that the shell runs (omarchy restart shell) and try again." >&2
    return 0
  fi
  if builtin_lock_active; then
    echo "Omarchy's own lock screen came up late; nothing was removed and it is the lock in use." >&2
    echo "Run this again to finish." >&2
    return 0
  fi
  omarchy plugin enable omarchy.lock >/dev/null 2>&1 || true
  if wait_for builtin_lock_active; then
    echo "This plugin's lock screen did not come back, so Omarchy's own lock screen is on." >&2
    echo "Nothing was removed. Run this again to finish." >&2
    return 0
  fi
  echo "WARNING: no lock screen answers right now (neither this plugin's nor Omarchy's own)." >&2
  echo "Nothing was removed. Run: omarchy restart shell, then check with: omarchy-shell lock status" >&2
  return 1
}

# Everything below runs from inside this function: removing the plugin
# removes this file, and bash reads a script as it goes.
main() {
  echo "Switching to Omarchy's own lock screen..."
  if ! hand_over_lock; then
    roll_back || true
    exit 1
  fi
  echo "Omarchy's own lock screen is on"
  # From here on the built-in lock is the one in use. If a step below fails the
  # plugin stays installed but switched off, and running this again finishes.
  trap 'echo "Stopped before the plugin was removed. Omarchy'"'"'s own lock screen is on; run this again to finish." >&2' ERR

  # The boot screen. The state file says what the explorer last applied; the
  # theme copy and the drop-in are readable from here and catch a boot screen
  # the state file no longer knows about. The addons on the ESP are not: /boot
  # is commonly root-only.
  local boot=""
  if [[ -f $state_dir/lock-explorer-boot && ! -L $state_dir/lock-explorer-boot ]]; then
    boot=$(head -c 256 -- "$state_dir/lock-explorer-boot" | head -n 1)
    boot=${boot%% *}
  fi
  if [[ -n $boot && $boot != stock ]] || [[ -e /usr/share/plymouth/themes/omarchy-boot ]] ||
     [[ -e /etc/systemd/system/plymouth-quit.service.d/omarchy-lock-explorer.conf ]]; then
    echo "Restoring the stock boot screen (asks for your password)..."
    bash "$plugin_dir/plymouth/apply.sh" stock ||
      { echo "The boot screen was not restored, so the plugin stays installed (switched off; Omarchy's own lock screen is on). Run this again to retry." >&2; exit 1; }
  else
    echo "Boot screen: already the stock one"
  fi

  # The passwordless rotation helper some earlier versions installed.
  if [[ -e /etc/systemd/system/omarchy-lock-explorer-boot.path || -e /etc/systemd/system/omarchy-lock-explorer-boot.service ||
        -e /usr/local/lib/omarchy-lock-explorer-rotate.sh ]]; then
    echo "Removing the old boot rotation helper (asks for your password)..."
    pkexec bash "$plugin_dir/plymouth/rotate-setup.sh" remove
  fi

  # Security-key unlock: the PAM service extras/setup-fido2.sh wrote, if it
  # did. It checks the file is its own before asking sudo to delete it.
  if [[ -f /etc/pam.d/omarchy-lock-fido2 ]]; then
    bash "$here/setup-fido2.sh" --remove || true
  fi

  # The launcher, the Omarchy menu entry and the bar icon.
  bash "$here/install.sh" --remove
  bash "$here/bar-icon.sh" --remove

  # What the plugin kept for itself. Not your designs.
  rm -rf -- "$state_dir/lock-explorer-boot" "$state_dir/lock-explorer-boot-preview.png" \
    "$state_dir/lock-explorer-boot-previews" "$state_dir/lock-explorer-boot-rotated" \
    "$state_dir/lock-explorer-clip-wallpapers" "$state_dir/lock-explorer-snapshots"
  echo "removed the plugin's saved previews and snapshots"

  trap - ERR
  if ! omarchy plugin remove --yes "$plugin_id"; then
    echo "omarchy plugin remove failed, so the plugin stays installed (switched off)." >&2
    echo "Omarchy's own lock screen is on. Run this again to retry." >&2
    exit 1
  fi
  # The plugin was already switched off, so removing it should not touch the
  # built-in lock. Check anyway, and switch it on again if it went.
  if ! builtin_lock_active && ! hand_over_lock; then
    echo "The plugin is removed, but Omarchy's own lock screen does not answer." >&2
    echo "Run: omarchy plugin enable omarchy.lock && omarchy restart shell" >&2
    exit 1
  fi
  echo "Done. Omarchy's own lock screen is on. The backup omarchy plugin remove keeps,"
  echo "$HOME/.config/omarchy/plugins/.$plugin_id.bak.*, can be deleted."
  exit 0
}

main "$@"
