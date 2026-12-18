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
