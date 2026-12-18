#!/bin/bash
# Lock screens that come with an Omarchy theme: the .qml files in the theme's
# own lock-designs folder. A design is code, so nothing here runs or loads one;
# `add` copies them next to your own designs, and only when asked to.
#
#   theme-designs.sh list THEME   names not in your lock-designs folder yet
#   theme-designs.sh add THEME    copy those, print the path of each copy
#   theme-designs.sh trust FILE   drop the mark from one copy, once it is chosen
#
# A copy starts with the mark below. The plugin never runs a marked file, in
# the lock, a preview or a thumbnail; choosing it as the lock screen (or
# deleting that line by hand) is what lets it run.
set -euo pipefail

here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=extras/safe-paths.sh
source "$here/safe-paths.sh"

action="${1:-}"
theme="${2:-}"
max_bytes=262144
max_files=24
mark="// lock-explorer: from a theme, not run until chosen"
to="$HOME/.config/omarchy/lock-designs"

if [[ $action == trust ]]; then
  file="$theme"
  name="${file##*/}"
  [[ $file == "$to/$name" && $name =~ ^[A-Za-z][A-Za-z0-9_-]*\.qml$ ]] || fail "not a design in $to"
  [[ -f $file && ! -L $file ]] || fail "not a plain file: $file"
  [[ $(head -n 1 -- "$file") == "$mark" ]] || exit 0
  tail -n +2 -- "$file" | put_file "$to" "$name"
  exit 0
fi

[[ $action == list || $action == add ]] || fail "usage: theme-designs.sh list|add THEME, or trust FILE"
[[ $theme =~ ^[A-Za-z0-9_][A-Za-z0-9._+-]*$ ]] || fail "not a theme name"

from="$HOME/.config/omarchy/themes/$theme/lock-designs"
# A theme is someone else's repository: a link in it could point anywhere.
[[ -d $from && ! -L $from ]] || exit 0

[[ $action == list ]] || safe_dir "$to"

count=0
for file in "$from"/*.qml; do
  [[ -f $file && ! -L $file ]] || continue
  name="${file##*/}"
  [[ $name =~ ^[A-Za-z][A-Za-z0-9_-]*\.qml$ ]] || continue
  (( $(stat -c %s -- "$file") <= max_bytes )) || continue
  # A file of that name is yours, edited or not, and is never replaced.
  [[ ! -e $to/$name && ! -L $to/$name ]] || continue
  count=$((count + 1))
  (( count <= max_files )) || break
  if [[ $action == list ]]; then
    echo "$name"
  else
    { printf '%s\n' "$mark"; cat -- "$file"; } | put_file "$to" "$name"
    echo "$to/$name"
  fi
done
