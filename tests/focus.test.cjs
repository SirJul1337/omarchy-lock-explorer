const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// The lock claims the password field's focus back whenever its window becomes
// active (issue #85: after a resume the keyboard was ignored until a click).
// The same LockHost draws every preview in the explorer, the side panel and the
// editor, so a preview that takes input would pull the keyboard away from them
// each time their window is activated.

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("the lock reclaims the field when its window becomes active", () => {
  const host = read("LockHost.qml");
  assert.match(host, /readonly property bool windowActive: Window\.active/);
  assert.match(host, /onWindowActiveChanged: if \(windowActive && inputEnabled\) Qt\.callLater\(forcePasswordFocus\)/);
  assert.match(host, /onAuthenticatingPasswordChanged: if \(!authenticatingPassword && inputEnabled && windowActive\) Qt\.callLater\(forcePasswordFocus\)/);
  assert.match(host, /onLoaded:\s*\{\s*host\.attach\(item\)\s*if \(host\.inputEnabled && host\.windowActive\) Qt\.callLater\(host\.forcePasswordFocus\)/);
});

test("DesignBase only reclaims focus on the active lock window and after auth completes", () => {
  const base = read("designs/DesignBase.qml");
  assert.match(base, /readonly property bool windowActive: Window\.active/);
  assert.match(base, /onAuthenticatingPasswordChanged: if \(!authenticatingPassword && inputEnabled && windowActive\) Qt\.callLater\(forcePasswordFocus\)/);
  assert.match(base, /if \(base\.inputEnabled && base\.windowActive && base\.inputItem && base\.inputItem\.enabled && !base\.inputItem\.activeFocus\)/);
});

test("showsInput guards against removed/dangling screen objects", () => {
  const svc = read("Service.qml");
  assert.match(svc, /function showsInput\(screen\)\s*\{[\s\S]*?if \(screens\.indexOf\(screen\) === -1\) return false/);
});

test("every preview LockHost leaves the keyboard alone", () => {
  const offenders = [];
  for (const file of ["Explorer.qml", "SidePanel.qml", "Editor.qml"]) {
    const src = read(file);
    let at = 0;
    while ((at = src.indexOf("LockHost {", at)) >= 0) {
      // The LockHost's own lines, up to its closing brace at the same depth.
      let depth = 0, end = at;
      for (; end < src.length; end++) {
        if (src[end] === "{") depth++;
        else if (src[end] === "}" && --depth === 0) break;
      }
      const body = src.slice(at, end);
      const line = src.slice(0, at).split("\n").length;
      if (!/^\s*inputEnabled:\s*false\s*$/m.test(body)) offenders.push(`${file}:${line}`);
      at = end;
    }
  }
  assert.deepEqual(offenders, [], "a preview LockHost needs inputEnabled: false");
});
