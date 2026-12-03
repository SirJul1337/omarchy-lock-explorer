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
# Your own designs (~/.config/omarchy/lock-designs, boot-designs and
# lock-videos) are left alone.
set -euo pipefail

plugin_id=io.github.sirjul1337.lock-explorer
here=$(cd "$(dirname "$0")" && pwd)
plugin_dir=$(dirname "$here")
state_dir=$HOME/.local/state/omarchy

# Everything below runs from inside this function: removing the plugin
# removes this file, and bash reads a script as it goes.
main() {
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
      { echo "The boot screen was not restored, so the plugin stays installed. Run this again to retry." >&2; exit 1; }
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

  omarchy plugin remove --yes "$plugin_id"
  # Omarchy can leave its own lock screen switched off after a lock plugin
  # goes; without this nothing answers `omarchy-shell lock`.
  omarchy plugin enable omarchy.lock
  echo "Done. Omarchy's own lock screen is back. The backup omarchy plugin remove keeps,"
  echo "$HOME/.config/omarchy/plugins/.$plugin_id.bak.*, can be deleted."
  exit 0
}

main "$@"
