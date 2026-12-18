const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const script = path.join(__dirname, "..", "extras", "theme-designs.sh");
const linux = process.platform === "linux";
const MARK = "// lock-explorer: from a theme, not run until chosen";

function home(files) {
  const dir = fs.mkdtempSync(path.join(os.homedir(), ".lock-theme-test-"));
  const from = path.join(dir, ".config/omarchy/themes/shire/lock-designs");
  fs.mkdirSync(from, { recursive: true, mode: 0o755 });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(from, name), text);
  return { dir, from, to: path.join(dir, ".config/omarchy/lock-designs") };
}
function run(h, ...args) {
  const r = spawnSync("bash", [script, ...args], { encoding: "utf8", env: { ...process.env, HOME: h.dir } });
  return { code: r.status, lines: r.stdout.split("\n").filter(Boolean) };
}
function check(name, files, body) {
  test(name, { skip: !linux }, () => {
    const h = home(files);
    try { body(h); } finally { fs.rmSync(h.dir, { recursive: true, force: true }); }
  });
}

check("listing a theme's lock screens copies nothing", { "Shire.qml": "a", "readme.md": "b" }, (h) => {
  assert.deepEqual(run(h, "list", "shire"), { code: 0, lines: ["Shire.qml"] });
  assert.equal(fs.existsSync(h.to), false);
});

check("add copies them once and keeps a file you already have", { "Shire.qml": "theirs", "Moria.qml": "new" }, (h) => {
  fs.mkdirSync(h.to);
  fs.writeFileSync(path.join(h.to, "Shire.qml"), "mine");
  assert.deepEqual(run(h, "add", "shire").lines, [path.join(h.to, "Moria.qml")]);
  assert.equal(fs.readFileSync(path.join(h.to, "Shire.qml"), "utf8"), "mine");
  assert.equal(fs.readFileSync(path.join(h.to, "Moria.qml"), "utf8"), MARK + "\nnew");
  assert.deepEqual(run(h, "list", "shire").lines, []);
});

check("a copy runs only once trusted, and trust stays in the lock-designs folder", { "Shire.qml": "a\nb\n" }, (h) => {
  const copy = path.join(h.to, "Shire.qml");
  run(h, "add", "shire");
  assert.equal(fs.readFileSync(copy, "utf8"), MARK + "\na\nb\n");
  assert.equal(run(h, "trust", copy).code, 0);
  assert.equal(fs.readFileSync(copy, "utf8"), "a\nb\n");
  assert.equal(run(h, "trust", copy).code, 0);
  assert.equal(fs.readFileSync(copy, "utf8"), "a\nb\n");
  const outside = path.join(h.from, "Shire.qml");
  assert.notEqual(run(h, "trust", outside).code, 0);
  assert.notEqual(run(h, "trust", h.to + "/../lock-designs/Shire.qml").code, 0);
  // Renamed by hand, or saved with CRLF: still choosable.
  const odd = path.join(h.to, "My shire.qml");
  fs.writeFileSync(odd, MARK + "\r\nItem {}\r\n");
  assert.equal(run(h, "trust", odd).code, 0);
  assert.equal(fs.readFileSync(odd, "utf8"), "Item {}\r\n");
});

check("links, odd names and huge files in a theme are left alone", { "bad name.qml": "a", "Big.qml": "x".repeat(300000) }, (h) => {
  fs.writeFileSync(path.join(h.dir, "secret"), "s");
  fs.symlinkSync(path.join(h.dir, "secret"), path.join(h.from, "Link.qml"));
  assert.deepEqual(run(h, "list", "shire").lines, []);
  assert.deepEqual(run(h, "add", "shire").lines, []);
});

check("a theme name cannot leave the themes folder", { "Shire.qml": "a" }, (h) => {
  for (const name of ["../themes/shire", "..", ""]) assert.notEqual(run(h, "add", name).code, 0);
  assert.deepEqual(run(h, "list", "other"), { code: 0, lines: [] });
});

// The rescan of ~/.config/omarchy/lock-designs: its bash, taken from Service.qml
// and run as is, must report the theme mark whatever kind of design the file is.
const root = path.join(__dirname, "..");
function scannerScript() {
  const qml = fs.readFileSync(path.join(root, "Service.qml"), "utf8");
  const m = qml.match(/id: userDesignsProc[\s\S]*?Bounded\.run\(\["bash", "-c", ("(?:[^"\\]|\\.)*")/);
  assert.ok(m, "userDesignsProc's script");
  return JSON.parse(m[1]);
}

test("the design scanner keeps the theme mark on clip and designer files", { skip: !linux }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lock-scan-"));
  const files = {
    "Plain.qml": MARK + "\nItem {}\n",
    "Clip.qml": MARK + "\nClipDesign { clipName: \"x.mp4\" }\n",
    "Bare.qml": MARK + "\nClipDesign {}\n",
    "Drawn.qml": MARK + "\n// designer:1: {}\nItem {}\n",
    "Mine.qml": "ClipDesign { clipName: \"y.mp4\" }\n",
    "Tabbed.qml": MARK + "\nClipDesign { clipName: \"a\tb\" }\n",
    "Crlf.qml": MARK + "\r\nItem {}\r\n",
  };
  for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), t);
  const r = spawnSync("bash", ["-c", scannerScript(), dir, MARK], { encoding: "utf8" });
  const rows = Object.fromEntries(r.stdout.split("\n").filter(Boolean).map((l) => {
    const p = l.split("\t"); return [path.basename(p[0]), p];
  }));
  // path, mark, kind, clip file: text from the file only ever lands last.
  for (const n of ["Plain.qml", "Clip.qml", "Bare.qml", "Drawn.qml", "Tabbed.qml", "Crlf.qml"]) {
    assert.equal(rows[n][1], "untrusted", n);
    assert.equal(rows[n].length, 4, n);
  }
  assert.equal(rows["Clip.qml"][2], "clip");
  assert.equal(rows["Clip.qml"][3], "x.mp4");
  assert.equal(rows["Tabbed.qml"][3], "ab");
  assert.equal(rows["Drawn.qml"][2], "designer");
  assert.equal(rows["Mine.qml"][1], "");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("LockHost checks a design's first line for the mark before running it", () => {
  const host = fs.readFileSync(path.join(root, "LockHost.qml"), "utf8");
  const check = host.indexOf("=== Designs.THEME_MARK");
  const create = host.indexOf("Qt.createQmlObject(");
  assert.ok(check > 0 && create > check, "the mark check comes before createQmlObject");
  assert.equal(host.split("Qt.createQmlObject(").length, 2, "one place runs a design file");
  const designs = fs.readFileSync(path.join(root, "Designs.js"), "utf8");
  assert.ok(designs.includes(`var THEME_MARK = "${MARK}"`));
  assert.ok(fs.readFileSync(script, "utf8").includes(`mark="${MARK}"`));
});

check("a theme file that maps to the id of one of yours is not copied", { "clock.qml": "theirs", "Big-Clock.qml": "x", "big_clock.qml": "y", "Moria.qml": "m" }, (h) => {
  fs.mkdirSync(h.to, { recursive: true });
  fs.writeFileSync(path.join(h.to, "Clock.qml"), "mine");
  const added = run(h, "add", "shire").lines.map((l) => path.basename(l)).sort();
  // clock.qml is my-clock like Clock.qml; big_clock is my-big-clock like the first Big-Clock.
  assert.deepEqual(added, ["Big-Clock.qml", "Moria.qml"]);
  assert.equal(fs.readFileSync(path.join(h.to, "Clock.qml"), "utf8"), "mine");
});

test("only an explicit choice lets a theme's copy run", () => {
  const svc = fs.readFileSync(path.join(root, "Service.qml"), "utf8");
  const body = svc.slice(svc.indexOf("function setDesign(id, how, chosen)"));
  assert.match(body.slice(0, 600), /if \(d\.untrusted\) \{\s*if \(chosen !== true\) return false/);
  // Callers without a user's pick never pass chosen.
  for (const call of svc.match(/[^.\w]setDesign\([^)]*\)/g)) {
    if (/function setDesign/.test(call)) continue;
    const ipc = /setDesign\(id, (undefined|"all"), true\)/.test(call);
    assert.ok(ipc || !/true\)$/.test(call), call);
  }
  assert.match(svc, /wanted\.untrusted\) return/);
  const explorer = fs.readFileSync(path.join(root, "Explorer.qml"), "utf8");
  assert.equal(explorer.match(/service\.setDesign\(id, how, true\)/g).length, 1);
  assert.match(explorer, /function openDesigner\(design\) \{\s*if \(!design \|\| !design\.path\) return[\s\S]{0,200}if \(design\.untrusted\)/);
  assert.match(fs.readFileSync(path.join(root, "Designer.qml"), "utf8"), /function adopt\(text\) \{[\s\S]{0,300}=== Designs\.THEME_MARK/);
});
