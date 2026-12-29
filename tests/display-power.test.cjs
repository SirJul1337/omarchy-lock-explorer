const assert = require("node:assert/strict");
const { test } = require("node:test");
const { keepDisplaysOn } = require("../DisplayPower.js");
const id = "io.github.sirjul1337.lock-explorer";
const enabled = {plugins: [{id, keepDisplaysOnWithHdmi: true}]};
const hdmi = [{name: "eDP-1"}, {name: "HDMI-A-1"}];
const cases = [
  ["missing config preserves blanking", null, id, hdmi, false],
  ["missing option preserves blanking", {plugins: [{id}]}, id, hdmi, false],
  ["false preserves blanking", {plugins: [{id, keepDisplaysOnWithHdmi: false}]}, id, hdmi, false],
  ["string true does not enable option", {plugins: [{id, keepDisplaysOnWithHdmi: "true"}]}, id, hdmi, false],
  ["another plugin cannot enable option", enabled, "another.lock", hdmi, false],
  ["missing screen list", enabled, id, null, false],
  ["empty screen list", enabled, id, [], false],
  ["internal display alone blanks", enabled, id, [{name: "eDP-1"}], false],
  ["DisplayPort alone blanks", enabled, id, [{name: "DP-1"}], false],
  ["HDMI with internal display stays lit", enabled, id, hdmi, true],
  ["HDMI alone stays lit", enabled, id, [{name: "HDMI-A-2"}], true],
  ["placeholder screens do not inhibit blanking", enabled, id, [null, {name: ""}], false],
];
for (const [name, config, plugin, screens, expected] of cases) {
  test(name, () => assert.equal(keepDisplaysOn(config, plugin, screens), expected));
}
test("disconnect restores policy and reconnect suppresses it again", () => {
  assert.equal(keepDisplaysOn(enabled, id, hdmi), true);
  assert.equal(keepDisplaysOn(enabled, id, [{name: "eDP-1"}]), false);
  assert.equal(keepDisplaysOn(enabled, id, hdmi), true);
});

// After a wake the lock reads `hyprctl monitors -j` and logs any output still
// powered off, so a black panel can be told apart from a lock that never woke
// it (#87).
const { darkOutputs } = require("../DisplayPower.js");
const monitors = (list) => JSON.stringify(list);
const darkCases = [
  ["every output lit", monitors([{name: "eDP-1", dpmsStatus: true}, {name: "HDMI-A-1", dpmsStatus: true}]), []],
  ["internal panel left dark", monitors([{name: "eDP-1", dpmsStatus: false}, {name: "HDMI-A-1", dpmsStatus: true}]), ["eDP-1"]],
  ["both dark", monitors([{name: "eDP-1", dpmsStatus: false}, {name: "HDMI-A-1", dpmsStatus: false}]), ["eDP-1", "HDMI-A-1"]],
  ["a disabled output is not dark", monitors([{name: "eDP-1", disabled: true, dpmsStatus: false}]), []],
  ["missing status is not dark", monitors([{name: "eDP-1"}]), []],
  ["odd names are dropped", monitors([{name: "eDP-1\nfake", dpmsStatus: false}, {name: "", dpmsStatus: false}]), []],
  ["not JSON", "hyprctl: error", []],
  ["not a list", monitors({name: "eDP-1", dpmsStatus: false}), []],
  ["empty", "", []],
];
for (const [name, text, expected] of darkCases) {
  test(`dark outputs: ${name}`, () => assert.deepEqual(darkOutputs(text), expected));
}

test("the wake checks for outputs it left dark", () => {
  const fs = require("node:fs");
  const svc = fs.readFileSync(require("node:path").join(__dirname, "..", "Service.qml"), "utf8");
  assert.match(svc, /id: wakeProcess[\s\S]{0,300}?onExited: \{\s*wakeCheckTimer\.restart\(\)/);
  assert.match(svc, /id: wakeCheckProc\s*command: Bounded\.run\(\["hyprctl", "monitors", "-j"\], \{ deadline: \d+, cap: \d+ \}\)/);
  assert.match(svc, /DisplayPower\.darkOutputs\(wakeCheckOut\.text\)/);
  assert.match(svc, /darkAfterWake: root\.darkAfterWake/);
});

test("suppressed display blanking uses a pure-black soft curtain instead of leaving the lock lit", () => {
  const fs = require("node:fs");
  const svc = fs.readFileSync(require("node:path").join(__dirname, "..", "Service.qml"), "utf8");
  assert.match(svc, /property bool softBlanked: false/);
  assert.match(svc, /screenBlanked = !displayBlankingSuppressed\s*softBlanked = displayBlankingSuppressed/);
  assert.match(svc, /id: softBlankCurtain[\s\S]{0,250}?color: "#000000"[\s\S]{0,600}?cursorShape: Qt\.BlankCursor/);
  assert.match(svc, /softBlanked: root\.softBlanked/);
  // Dark-panel guards treat the soft-blank curtain like a blanked screen so
  // camera, fingerprint, and FIDO2 rounds do not keep firing behind it.
  assert.match(svc, /function startFace\(\)[\s\S]{0,300}?if \(screenBlanked \|\| softBlanked\) return/);
  assert.match(svc, /function startFingerprint\(\)[\s\S]{0,350}?if \(\(screenBlanked \|\| softBlanked\) && !fingerprintInDark\) return/);
  assert.match(svc, /function startFido2\(\)[\s\S]{0,350}?if \(screenBlanked \|\| softBlanked\) return/);
  assert.match(svc, /keyInsert && root\.lockRequested && \(root\.screenBlanked \|\| root\.softBlanked\)/);
});
