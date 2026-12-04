#!/bin/bash
# Check whether face auth is configured for the omarchy-lock-face PAM service.
# Two backends are recognised, by the module the service loads:
#   - facelock (pam_facelock.so): its CLI "facelock list" requires root, but
#     face auth via PAM uses the daemon directly, so the prerequisites are
#     checked instead.
#   - Glance (pam_glance.so): the module asks the user's glanced daemon, which
#     keeps its encrypted enrollment in the user's data directory.

FACE_PAM="/etc/pam.d/omarchy-lock-face"

# 1. PAM config must exist
if [[ ! -f "$FACE_PAM" ]]; then
  echo no
  exit 0
fi

# 2. facelock: module present and at least one model enrolled (.onnx files)
if grep -q "pam_facelock.so" "$FACE_PAM" 2>/dev/null; then
  if [[ -f /usr/lib/security/pam_facelock.so ]] \
    && [[ -d /var/lib/facelock/models ]] \
    && compgen -G "/var/lib/facelock/models/*.onnx" > /dev/null 2>&1; then
    echo yes
  else
    echo no
  fi
  exit 0
fi

# 3. Glance: module present and an enrollment store for this user
if grep -q "pam_glance.so" "$FACE_PAM" 2>/dev/null; then
  home=$(getent passwd "$(id -u)" | cut -d: -f6)
  data=${XDG_DATA_HOME:-$home/.local/share}
  if [[ -f /usr/lib/security/pam_glance.so ]] && [[ -s "$data/glance/enrollment.bin" ]]; then
    echo yes
  else
    echo no
  fi
  exit 0
fi

echo no
