const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Checks for community designs (COMMUNITY in Designs.js, see COMMUNITY.md).
// They do not replace reading the code: they catch what a reviewer should
// not have to, and they make anything that reaches outside the lock screen
// something the reviewer signs off on by name in the entry's `reviewed` list.

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "Designs.js"), "utf8").replace(/^\.pragma library\s*/, "");
const D = {};
vm.runInNewContext(source + "\nthis.DESIGNS = DESIGNS; this.COMMUNITY = COMMUNITY; this.HIDDEN = HIDDEN;"
  + " this.CATEGORIES = CATEGORIES; this.community = community; this.stylings = stylings;"
  + " this.animations = animations; this.seasonal = seasonal; this.COMMUNITY_GUIDE = COMMUNITY_GUIDE; this.navFor = navFor;", D);

// What a design can do beyond drawing the lock screen, and how to spot it.
// A community design that does one of these lists its key in `reviewed`,
// which the maintainer adds once they have read that part of the code.
const CAPABILITIES = {
  process: { what: "runs a program", pattern: /\bProcess\s*\{|\bexecDetached\b|Quickshell\.exec/ },
  network: { what: "talks to the network", pattern: /\bXMLHttpRequest\b|\bWebSocket\b|\bSocket\s*\{|https?:\/\/(?!github\.com\/SirJul1337)/ },
  files: { what: "reads or writes files", pattern: /\bFileView\s*\{|\bCappedFile\s*\{|\bFolderListModel\b/ },
  browser: { what: "opens links or other apps", pattern: /\bopenUrlExternally\b/ },
  shaders: { what: "ships a compiled shader", pattern: /\bShaderEffect\s*\{|\.qsb\b/ },
  video: { what: "plays video or audio", pattern: /\bMediaPlayer\s*\{|\bVideo\s*\{|\bVideoOutput\s*\{|\bSoundEffect\s*\{/ },
};

// Strip comments so a design can explain what it does without tripping a check.
function code(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
}

function capabilities(text) {
  const body = code(text);
  return Object.keys(CAPABILITIES).filter((k) => CAPABILITIES[k].pattern.test(body));
}

function rootType(text) {
  for (const line of code(text).split("\n")) {
    const t = line.trim();
    if (t === "" || t.startsWith("import ") || t.startsWith("pragma ")) continue;
    const m = t.match(/^([A-Z][A-Za-z0-9_]*)\s*\{/);
    return m ? m[1] : null;
  }
  return null;
}

// Everything wrong with one entry, as readable lines. Empty when it is fine.
function problems(entry, opts) {
  const out = [];
  const categories = new Set(D.CATEGORIES.map((c) => c.id));
  const label = entry && entry.id ? entry.id : JSON.stringify(entry);
  const say = (m) => out.push(`${label}: ${m}`);

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(entry.id || ""))) say("id is lowercase letters, digits and dashes");
  if (String(entry.id || "").startsWith("my-")) say("ids starting with my- belong to the user's own designs");
  if (!/^[A-Z][A-Za-z0-9]*\.qml$/.test(String(entry.file || ""))) say("file is a PascalCase .qml name in designs/, like WordClock.qml");
  if (!entry.name || String(entry.name).length > 24) say("name is set and at most 24 characters");
  if (!entry.description || String(entry.description).length > 100) say("description is set and at most 100 characters");
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(entry.author || ""))) say("author is a GitHub login, without the @");
  // 0 until the pull request is open and has a number.
  if (!(Number.isInteger(entry.pr) && entry.pr >= 0)) say("pr is the number of the pull request that adds it (0 until it has one)");
  const tags = entry.tags || [];
  if (tags.indexOf("community") === -1) say('tags include "community"');
  for (const t of tags) if (!categories.has(t) || t === "custom") say(`"${t}" is not a category in Designs.js`);
  if (entry.boot) say("community designs cannot carry a boot screen yet");

  const file = path.join(opts.designsDir, String(entry.file || ""));
  if (!fs.existsSync(file)) { say(`designs/${entry.file} is missing`); return out; }
  const text = fs.readFileSync(file, "utf8");

  const base = rootType(text);
  if (!base || !fs.existsSync(path.join(opts.designsDir, base + ".qml")))
    say(`the file's root is ${base || "nothing"}; build on DesignBase (or another design in designs/)`);
  if (text.length > 60000) say("the file is over 60 KB; split it or trim it");

  const preview = path.join(opts.mediaDir, `${entry.id}.jpg`);
  if (!fs.existsSync(preview)) say(`media/designs/${entry.id}.jpg (the README thumbnail) is missing`);
  else if (fs.statSync(preview).size > 200 * 1024) say(`media/designs/${entry.id}.jpg is over 200 KB`);

  const reviewed = entry.reviewed || [];
  for (const k of reviewed) if (!(k in CAPABILITIES)) say(`"${k}" in reviewed is not one of ${Object.keys(CAPABILITIES).join(", ")}`);
  for (const k of capabilities(text))
    if (reviewed.indexOf(k) === -1) say(`it ${CAPABILITIES[k].what}; a maintainer adds "${k}" to reviewed after reading that part`);
  return out;
}

const real = { designsDir: path.join(root, "designs"), mediaDir: path.join(root, "media/designs") };

test("every community design passes the checks", () => {
  // Arrays from the vm context have their own prototype; copy them over.
  const all = Array.from(D.COMMUNITY).flatMap((e) => problems(e, real));
  assert.deepEqual(all, [], "\n" + all.join("\n") + "\nSee COMMUNITY.md.");
});

test("community designs are in the catalog once, under Community only", () => {
  const ids = Array.from(D.DESIGNS.concat(D.HIDDEN), (d) => d.id);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], "ids are unique");
  const files = Array.from(D.DESIGNS, (d) => d.file);
  assert.deepEqual(files.filter((f, i) => files.indexOf(f) !== i), [], "files are unique");
  for (const e of D.COMMUNITY) {
    assert.ok(D.DESIGNS.indexOf(e) !== -1, `${e.id} is in DESIGNS`);
    assert.ok(D.community().indexOf(e) !== -1, `${e.id} is under Community`);
    for (const nav of [D.stylings(), D.animations(), D.seasonal()])
      assert.equal(nav.indexOf(e), -1, `${e.id} is only under Community`);
  }
  // Only community entries carry the tag; built-ins stay where they are.
  for (const d of D.DESIGNS)
    if (D.COMMUNITY.indexOf(d) === -1) assert.equal((d.tags || []).indexOf("community"), -1, `${d.id} is not a community design`);
  assert.match(D.COMMUNITY_GUIDE, /^https:\/\/github\.com\/.+\/COMMUNITY\.md$/);
  assert.ok(fs.existsSync(path.join(root, "COMMUNITY.md")));
});

// Opening the side panel on the design in use goes to the tab that lists it.
test("every design opens under the nav that lists it", () => {
  const navs = { styling: D.stylings(), animation: D.animations(), seasonal: D.seasonal(), community: D.community() };
  for (const d of D.DESIGNS) assert.ok(navs[D.navFor(d)].indexOf(d) !== -1, `${d.id} is listed under ${D.navFor(d)}`);
  assert.equal(D.navFor(null), "styling");
});

// The checker itself, on a made-up submission in a scratch directory.
test("the checks catch what they should", () => {
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "community-"));
  const designsDir = path.join(tmp, "designs"), mediaDir = path.join(tmp, "media");
  fs.mkdirSync(designsDir); fs.mkdirSync(mediaDir);
  fs.writeFileSync(path.join(designsDir, "DesignBase.qml"), "Item {}\n");
  const write = (body) => fs.writeFileSync(path.join(designsDir, "Sample.qml"), "import QtQuick\n\nDesignBase {\n  id: lock\n" + body + "\n}\n");
  fs.writeFileSync(path.join(mediaDir, "sample.jpg"), "jpg");
  const opts = { designsDir, mediaDir };
  const ok = { id: "sample", file: "Sample.qml", name: "Sample", description: "A sample", tags: ["community", "clock"], author: "someone", pr: 1 };

  write("  // A Process { } in a comment is fine, and so is http://example.com here");
  assert.deepEqual(problems(ok, opts), []);

  write("  Process { command: [\"curl\", \"https://example.com\"] }");
  const found = problems(ok, opts).join("\n");
  assert.match(found, /runs a program/);
  assert.match(found, /talks to the network/);
  assert.deepEqual(problems(Object.assign({}, ok, { reviewed: ["process", "network"] }), opts), []);

  write("");
  assert.match(problems(Object.assign({}, ok, { author: "@someone" }), opts).join(), /GitHub login/);
  assert.match(problems(Object.assign({}, ok, { tags: ["clock"] }), opts).join(), /"community"/);
  assert.match(problems(Object.assign({}, ok, { tags: ["community", "sparkly"] }), opts).join(), /not a category/);
  assert.deepEqual(problems(Object.assign({}, ok, { pr: 0 }), opts), []);
  assert.match(problems(Object.assign({}, ok, { pr: "12" }), opts).join(), /pull request/);
  assert.match(problems(Object.assign({}, ok, { id: "my-sample" }), opts).join(), /user's own/);
  fs.rmSync(path.join(mediaDir, "sample.jpg"));
  assert.match(problems(ok, opts).join(), /thumbnail/);
  fs.rmSync(tmp, { recursive: true });
});
