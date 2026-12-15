#!/bin/bash
# Check whether face auth is configured for the omarchy-lock-face PAM service.
# Two backends are recognised, by the module the service loads:
#   - facelock (pam_facelock.so): its CLI "facelock list" requires root, but
#     face auth via PAM uses the daemon directly, so the prerequisites are
#     checked instead.
#   - Glance (pam_glance.so): the module asks the user's glanced daemon, which
#     keeps its encrypted enrollment in the user's data directory.
# One that is ready is enough: the service may name both.

FACE_PAM="/etc/pam.d/omarchy-lock-face"
MODULE_DIR="/usr/lib/security"
FACELOCK_MODELS="/var/lib/facelock/models"

# The service loads the module on a line that is not commented out, and the
# module is installed.
loads() {
  grep -q "^[^#]*$1" "$FACE_PAM" 2>/dev/null && [[ -f "$MODULE_DIR/$1" ]]
}

# facelock: at least one model enrolled (.onnx files)
facelock_ready() {
  loads pam_facelock.so && compgen -G "$FACELOCK_MODELS/*.onnx" > /dev/null 2>&1
}

# Glance: an enrollment store for this user
glance_ready() {
  local home data
  loads pam_glance.so || return 1
  home=$(getent passwd "$(id -u)" | cut -d: -f6)
  data=${XDG_DATA_HOME:-$home/.local/share}
  [[ -s "$data/glance/enrollment.bin" ]]
}

if facelock_ready || glance_ready; then
  echo yes
else
  echo no
fi
