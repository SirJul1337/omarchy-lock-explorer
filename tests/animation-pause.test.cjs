const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// A lock kept lit (Never, a long blank delay, the HDMI workaround) used to
// leave an animated design drawing for as long as the lock lasted. After
// animationPause without a key or pointer move the design holds still, and
// the next one starts it again. Only decoration stops: screenAwake still means
// the panel is lit, and the field and sign-in carry on.

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const svc = read("Service.qml");

// The text from `at` through the brace that closes the first one after it.
const upToClose = (src, at) => {
  let depth = 0, end = src.indexOf("{", at);
  for (; end < src.length; end++) {
    if (src[end] === "{") depth++;
    else if (src[end] === "}" && --depth === 0) break;
  }
  return src.slice(at, end + 1);
};
const block = (src, at) => upToClose(src, src.indexOf("{", at));
const body = (src, name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} not found`);
  return upToClose(src, at);
};

// Runs a function from Service.qml against a stand-in for its root.
const run = (name, scope, ...args) => {
  const ctx = vm.createContext(scope);
  vm.runInContext(body(svc, name) + `\nthis.__fn = ${name};`, ctx);
  return ctx.__fn(...args);
};

const limits = { defaultAnimationPause: 300000, minAnimationPause: 10000, maxAnimationPause: 86400000 };

test("the limits are the documented ones", () => {
  assert.match(svc, /readonly property int defaultAnimationPause: 300000/);
  assert.match(svc, /readonly property int minAnimationPause: 10000/);
  assert.match(svc, /readonly property int maxAnimationPause: 86400000/);
});

test("the saved value is read, clamped, and 0 means never", () => {
  const at = svc.indexOf("readonly property int configuredAnimationPause:");
  assert.ok(at >= 0);
  const expr = block(svc, at);
  const configured = (entry) => {
    const scope = { ...limits, pluginId: "lock-explorer", Math, Number, String, Array, isFinite,
      root: { settingsConfig: { plugins: entry ? [Object.assign({ id: "lock-explorer" }, entry)] : [] } } };
    return vm.runInNewContext(`(function() ${expr})()`, scope);
  };
  assert.equal(configured(null), 300000);
  assert.equal(configured({}), 300000);
  assert.equal(configured({ animationPauseMs: 60000 }), 60000);
  assert.equal(configured({ animationPauseMs: 0 }), 0);
  assert.equal(configured({ animationPauseMs: -5 }), 0);
  assert.equal(configured({ animationPauseMs: 50 }), 10000);
  assert.equal(configured({ animationPauseMs: 1e12 }), 86400000);
  assert.equal(configured({ animationPauseMs: "nonsense" }), 300000);
});

test("setAnimationPause takes milliseconds or never, and saves only a change", () => {
  const set = (value, entry = {}) => {
    const log = [];
    const scope = { ...limits, animationPauseOverride: -1, Math, Number, String, isFinite,
      shell: { updateEntryInline() {} }, pluginEntry: () => entry,
      writeEntry: (e) => log.push(JSON.stringify(e)), logEvent: () => {} };
    const ok = run("setAnimationPause", scope, value);
    return { ok, override: scope.animationPauseOverride, saved: log.pop() };
  };
  assert.deepEqual(set("900000"), { ok: true, override: 900000, saved: '{"animationPauseMs":900000}' });
  assert.deepEqual(set(60000), { ok: true, override: 60000, saved: '{"animationPauseMs":60000}' });
  assert.deepEqual(set("never"), { ok: true, override: 0, saved: '{"animationPauseMs":0}' });
  assert.deepEqual(set("Off"), { ok: true, override: 0, saved: '{"animationPauseMs":0}' });
  assert.deepEqual(set("0"), { ok: true, override: 0, saved: '{"animationPauseMs":0}' });
  assert.deepEqual(set("300000", { animationPauseMs: 60000 }), { ok: true, override: 300000, saved: "{}" });
  for (const bad of ["", "soon", "-1", "5000", "86400001", undefined])
    assert.equal(set(bad).ok, false, String(bad));
});

test("the setting is reachable over IPC, from the explorer and in status", () => {
  const ipc = svc.slice(svc.indexOf("IpcHandler {"));
  assert.match(ipc, /function setAnimationPause\(value: string\): string \{\s*return root\.setAnimationPause\(value\) \? "ok" : "invalid-value"/);
  assert.match(ipc, /animationPauseMs: root\.animationPause,\s*animationsPaused: root\.animationsPaused,/);
  const facade = svc.slice(svc.indexOf("id: explorerApiComponent"), svc.indexOf("function publishExplorerApi"));
  assert.match(facade, /readonly property int animationPause: root\.animationPause/);
  assert.match(facade, /function setAnimationPause\(ms\) \{ return root\.setAnimationPause\(ms\) \}/);
  const ui = read("Explorer.qml");
  assert.match(ui, /label: root\.tr\("Pause animations after"\)/);
  assert.match(ui, /onPicked: function\(id\) \{ root\.setAnimationPause\(id\) \}/);
});

test("the countdown runs only on a lit, locked screen and any activity clears the pause", () => {
  const arm = (state) => {
    const calls = [];
    const scope = Object.assign({ animationsPaused: true, animationPause: 300000, logEvent: () => {}, Date,
      animationPauseTimer: { armedAt: 0, restart: () => calls.push("restart"), stop: () => calls.push("stop") } }, state);
    run("armAnimationPause", scope);
    return { paused: scope.animationsPaused, calls };
  };
  assert.deepEqual(arm({ lockRequested: true, screenBlanked: false }), { paused: false, calls: ["restart"] });
  assert.deepEqual(arm({ lockRequested: false, screenBlanked: false }), { paused: false, calls: ["stop"] });
  assert.deepEqual(arm({ lockRequested: true, screenBlanked: true }), { paused: false, calls: ["stop"] });
  assert.deepEqual(arm({ lockRequested: true, screenBlanked: false, animationPause: 0 }), { paused: false, calls: ["stop"] });

  // Every key, click and pointer move lands in runWake; so does the unlock,
  // after lockRequested has gone false.
  assert.match(body(svc, "runWake"), /armAnimationPause\(\)\s*\}$/);
  assert.match(body(svc, "beginLock"), /armBlankTimer\(\)\s*armAnimationPause\(\)/);
  assert.match(body(svc, "runBlank"), /if \(screenBlanked\) armAnimationPause\(\)/);
  assert.match(body(svc, "finishUnlock"), /lockRequested = false[\s\S]*?runWake\(\)/);
  assert.match(svc, /onAnimationPauseChanged: armAnimationPause\(\)/);

  // The wake grace belongs to a blank: a pause never blocks the field.
  assert.doesNotMatch(body(svc, "armAnimationPause"), /inputBlocked/);
  const timer = svc.slice(svc.indexOf("id: animationPauseTimer"), svc.indexOf("id: sessionLockStabilizeTimer"));
  assert.match(timer, /if \(root\.lockRequested && !root\.screenBlanked && root\.animationPause > 0\) \{\s*root\.animationsPaused = true/);
  assert.doesNotMatch(timer, /inputBlocked|screenAwake|runBlank/);
});

test("designs read the pause through animating, and only the lock surface sets it", () => {
  assert.match(read("designs/DesignBase.qml"),
    /property bool animationsPaused: false\s*readonly property bool animating: screenAwake && visible && !animationsPaused/);
  const host = read("LockHost.qml");
  assert.match(host, /property bool animationsPaused: false/);
  assert.match(host, /if \(it\.animationsPaused !== undefined\) it\.animationsPaused = Qt\.binding\(function\(\) \{ return host\.animationsPaused \}\)/);
  assert.match(svc, /screenAwake: !root\.screenBlanked\s*animationsPaused: root\.animationsPaused/);
  assert.equal((svc.match(/animationsPaused: root\.animationsPaused$/gm) || []).length, 1);
  for (const f of ["Explorer.qml", "SidePanel.qml", "Editor.qml"])
    assert.doesNotMatch(read(f), /animationsPaused/, f);
});

test("decorative loops that ignored the panel follow animating", () => {
  const aurora = read("designs/Aurora.qml");
  assert.equal((aurora.match(/loops: Animation\.Infinite\s*paused: !lock\.animating/g) || []).length, 6);
  const vhs = read("designs/Vhs.qml");
  assert.doesNotMatch(vhs, /running: lock\.visible/);
});

test("the row is translated in every language", () => {
  const S = {};
  vm.runInNewContext(read("designs/Strings.js").replace(/^\.pragma library\s*/, "")
    + "\nthis.TEXT = TEXT; this.makeLookup = makeLookup; this.trWith = trWith;", S);
  const U = { Base: S };
  vm.runInNewContext(read("ExplorerStrings.js").replace(/^\.pragma library\s*/, "").replace(/^\.import .*$/m, "")
    + "\nthis.TEXT = TEXT;", U);
  const lines = ["Pause animations after", "The design keeps moving for as long as the lock screen is lit.",
    "After %1 without a key or mouse move, the design holds still until the next one."];
  const langs = Object.keys(U.TEXT);
  assert.equal(langs.length, 11);
  for (const l of langs) for (const k of lines) assert.ok(U.TEXT[l][k], `${l}: ${k}`);
});
