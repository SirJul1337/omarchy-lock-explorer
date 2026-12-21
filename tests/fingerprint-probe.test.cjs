const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// The fingerprint probe ran once per lock and took anything but an enrolled
// finger as a firm no. Locked by closing the lid, it ran into the suspend:
// fprintd went away under it, the answer was "no", and fingerprint stayed off
// for the whole lock (#107). Only fprintd's own answer counts now; anything
// else leaves the reader as it was and is asked again, and a resume asks too.

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const P = {};
vm.runInNewContext(read("FingerprintProbe.js").replace(/^\.pragma library\s*/, "")
  + "\nthis.classify = classify; this.recheckDelay = recheckDelay;", P);

const body = (src, name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} not found`);
  let depth = 0, end = src.indexOf("{", at);
  for (; end < src.length; end++) {
    if (src[end] === "{") depth++;
    else if (src[end] === "}" && --depth === 0) break;
  }
  return src.slice(at, end);
};

const block = (src, id) => {
  const at = src.indexOf(`id: ${id}`);
  assert.ok(at >= 0, `${id} not found`);
  const next = src.indexOf("Process {", at);
  return src.slice(at, next === -1 ? src.length : next);
};

test("an enrolled finger is a yes", () => {
  assert.equal(P.classify(
    "Using device /net/reactivated/Fprint/Device/0\n"
    + "Fingerprints for user alice on Goodix MOC Fingerprint Sensor (press):\n"
    + " - #0: right-index-finger\n"
    + " - #1: left-index-finger\n"), "yes");
  assert.equal(P.classify("- #0: right-index-finger"), "yes");
});

test("fprintd saying there are none is a no", () => {
  assert.equal(P.classify("no"), "no");
  assert.equal(P.classify("no\n"), "no");
  assert.equal(P.classify(
    "Using device /net/reactivated/Fprint/Device/0\n"
    + "User alice has no fingers enrolled for Goodix MOC Fingerprint Sensor.\n"), "no");
});

test("anything else is unknown", () => {
  for (const text of [
    "",
    "   \n",
    undefined,
    null,
    "failed to claim device: GDBus.Error:net.reactivated.Fprint.Error.Internal: OperationInProgress",
    "No devices available",
    "Impossible to query devices: GDBus.Error:org.freedesktop.DBus.Error.ServiceUnknown: The name net.reactivated.Fprint was not provided by any .service files",
    "Using device /net/reactivated/Fprint/Device/0\n",
    "nope",
    "no fingers",
  ]) assert.equal(P.classify(text), "unknown", JSON.stringify(text));
});

test("rechecks back off from a second to half a minute", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 20].map(P.recheckDelay), [1, 2, 4, 8, 16, 32, 32, 32]);
  assert.equal(P.recheckDelay(0), 1);
});

test("the probe stays bounded and prints fprintd-list's own answer", () => {
  const svc = read("Service.qml");
  const proc = block(svc, "fingerprintCheckProc");
  assert.match(proc, /command: Bounded\.run\(\["bash", "-c", "[^\n]*"\], \{ deadline: 20, cap: 65536 \}\)/);
  assert.match(proc, /LC_ALL=C fprintd-list \\"\$USER\\" 2>&1; else echo no; fi/);
  assert.doesNotMatch(proc, /grep -qi finger/);
  assert.match(proc, /root\.applyFingerprintProbe\(fingerprintCheckStdout\.text\)/);
  assert.doesNotMatch(proc, /fingerprintConfigured =/);
});

test("an unknown answer leaves the reader as it was and asks again", () => {
  const apply = body(read("Service.qml"), "applyFingerprintProbe");
  const unknown = (apply.match(/if \(answer === "unknown"\) \{[\s\S]*?\n\s*return\s*\}/) || [""])[0];
  assert.match(unknown, /if \(fingerprintConfigured \|\| !lockRequested\) return/);
  assert.match(unknown, /fingerprintRecheckTimer\.restart\(\)/);
  assert.doesNotMatch(unknown, /fingerprintConfigured =/);
  assert.doesNotMatch(unknown, /abort\(\)/);
  assert.match(apply, /fingerprintRecheckTimer\.stop\(\)\s*fingerprintConfigured = answer === "yes"/);
  assert.match(apply, /if \(lockRequested && fingerprintConfigured\) startFingerprint\(\)/);
});

test("a resume probes again and a probe from before it does not stand", () => {
  const svc = read("Service.qml");
  assert.match(body(svc, "wakeFromResume"), /if \(!fingerprintConfigured\) reprobeFingerprint\(\)/);
  assert.match(body(svc, "reprobeFingerprint"),
    /if \(fingerprintCheckProc\.running\) fingerprintProbeQueued = true\s*else fingerprintCheckProc\.running = true/);
  assert.match(block(svc, "fingerprintCheckProc"),
    /if \(root\.fingerprintProbeQueued\) \{\s*root\.fingerprintProbeQueued = false\s*Qt\.callLater\(function\(\) \{ fingerprintCheckProc\.running = true \}\)\s*return/);
});

test("the recheck ends with the lock", () => {
  const svc = read("Service.qml");
  assert.match(body(svc, "resetAuthenticationState"), /fingerprintRecheckTimer\.stop\(\)\s*fingerprintProbeStreak = 0/);
  const timer = svc.slice(svc.indexOf("id: fingerprintRecheckTimer"), svc.indexOf("id: fingerprintRecheckTimer") + 200);
  assert.match(timer, /onTriggered: if \(root\.lockRequested\) root\.refreshFingerprintStatus\(\)/);
  // Both ways a lock ends go through resetAuthenticationState.
  assert.match(body(svc, "finishUnlock"), /lockRequested = false[\s\S]*?resetAuthenticationState\(\)/);
  assert.match(svc, /root\.lockRequested = false[\s\S]{0,200}?root\.resetAuthenticationState\(\)/);
});
