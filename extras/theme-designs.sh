#!/bin/bash
# Lock screens that come with an Omarchy theme: the .qml files in the theme's
# own lock-designs folder. A design is code, so nothing here runs or loads one;
# `add` copies them next to your own designs, and only when asked to.
#
#   theme-designs.sh list THEME   names not in your lock-designs folder yet
#   theme-designs.sh add THEME    copy those, print the path of each copy
set -euo pipefail

here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=extras/safe-paths.sh
source "$here/safe-paths.sh"

action="${1:-}"
theme="${2:-}"
max_bytes=262144
max_files=24

[[ $action == list || $action == add ]] || fail "usage: theme-designs.sh list|add THEME"
[[ $theme =~ ^[A-Za-z0-9_][A-Za-z0-9._+-]*$ ]] || fail "not a theme name"

from="$HOME/.config/omarchy/themes/$theme/lock-designs"
to="$HOME/.config/omarchy/lock-designs"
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
    put_file "$to" "$name" < "$file"
    echo "$to/$name"
  fi
done
