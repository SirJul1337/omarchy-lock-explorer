.pragma library

// Reads what the fingerprint probe printed: `no` from the probe itself when
// there is no PAM service or no fprintd-list, otherwise fprintd-list's own
// output, in the C locale. Only an enrolled finger or fprintd saying there is
// none is an answer. fprintd busy or not yet back after a resume, no reader
// found, a D-Bus error, a probe killed at its deadline: all of that is
// "unknown", and an unknown must not switch the reader off for the lock.
function classify(text) {
  var s = String(text || "").trim()
  if (/^[ \t]*-[ \t]*#[0-9]+:/m.test(s)) return "yes"
  if (s === "no") return "no"
  if (/has no fingers enrolled/i.test(s)) return "no"
  return "unknown"
}

// Seconds before the next probe after `streak` unknowns in a row: 1, 2, 4, ...
// up to 32, so a daemon that stays away is asked about ever less often.
function recheckDelay(streak) {
  var n = Math.max(1, Math.floor(Number(streak) || 1))
  return Math.min(32, Math.pow(2, Math.min(n - 1, 5)))
}
