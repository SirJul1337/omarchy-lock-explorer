const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// The compiled shaders (.qsb) are built from their .frag sources by
// designs/shaders/build.sh with one pinned Qt version, and CI checks that the
// committed files are exactly what that build gives (.github/workflows/
// shaders.yml). These checks keep every shipped shader inside that build.

const root = path.join(__dirname, "..");
const designs = path.join(root, "designs");
const shaderDir = path.join(designs, "shaders");
const script = fs.readFileSync(path.join(shaderDir, "build.sh"), "utf8").replace(/\r\n/g, "\n");
const workflow = fs.readFileSync(path.join(root, ".github", "workflows", "shaders.yml"), "utf8");
const readme = fs.readFileSync(path.join(shaderDir, "README.md"), "utf8");

// Sources listed in shaders() in build.sh, relative to designs/shaders.
function listed() {
  const m = script.match(/^shaders\(\) \{\n\s*cat <<'EOF'\n([\s\S]*?)\nEOF\n/m);
  assert.ok(m, "build.sh has a shaders() list");
  return m[1].split("\n").filter((l) => l.trim()).map((l) => l.trim().split(/\s+/)[0]);
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const rel = (p) => path.relative(shaderDir, p).split(path.sep).join("/");

test("build.sh lists each shader once, and each listed source exists", () => {
  const list = listed();
  assert.ok(list.length > 0);
  assert.equal(new Set(list).size, list.length, "a shader is listed twice");
  for (const src of list) {
    assert.match(src, /^[a-z0-9-]+\.frag$/, `${src}: a .frag name in designs/shaders`);
    assert.ok(fs.existsSync(path.join(shaderDir, src)), `${src} is listed but missing`);
  }
});

test("every .qsb and .frag under designs/ is built by build.sh", () => {
  const list = new Set(listed());
  const files = walk(designs);
  for (const f of files.filter((p) => p.endsWith(".qsb"))) {
    const src = f.slice(0, -".qsb".length);
    assert.ok(fs.existsSync(src), `${rel(f)} has no source ${rel(src)} next to it`);
    assert.ok(list.has(rel(src)), `${rel(f)} is not built by designs/shaders/build.sh`);
  }
  for (const f of files.filter((p) => /\.(frag|vert)$/.test(p))) {
    assert.ok(list.has(rel(f)), `${rel(f)} has no line in shaders() in designs/shaders/build.sh`);
  }
});

test("every shader a design loads is a built .qsb", () => {
  const list = new Set(listed());
  const qml = walk(designs).filter((p) => p.endsWith(".qml"));
  let seen = 0;
  for (const file of qml) {
    const text = fs.readFileSync(file, "utf8");
    for (const line of text.split("\n")) {
      if (!/\b(fragmentShader|vertexShader)\s*:/.test(line)) continue;
      const m = line.match(/\b(?:fragmentShader|vertexShader)\s*:\s*(?:Qt\.resolvedUrl\()?"([^"]+)"\)?\s*$/);
      const where = `${path.relative(root, file)}: ${line.trim()}`;
      assert.ok(m, `${where}: a shader is a plain "shaders/<name>.qsb" string or Qt.resolvedUrl of one`);
      const target = path.resolve(path.dirname(file), m[1]);
      assert.ok(target.endsWith(".qsb"), `${where}: points at a .qsb`);
      assert.ok(fs.existsSync(target), `${where}: ${m[1]} does not exist`);
      assert.ok(list.has(rel(target).replace(/\.qsb$/, "")), `${where}: ${m[1]} is not built by build.sh`);
      seen++;
    }
  }
  assert.ok(seen > 0, "found the designs that load shaders");
});

test("the Qt version is pinned once, in build.sh, and the workflow and docs use it", () => {
  const pins = script.match(/^QT_VERSION=.*$/gm) || [];
  assert.equal(pins.length, 1, "build.sh sets QT_VERSION once");
  const m = pins[0].match(/^QT_VERSION=(\d+\.\d+\.\d+)$/);
  assert.ok(m, "QT_VERSION is a plain x.y.z version");
  const version = m[1];
  // Each version written out in build.sh (usage comments) is the pinned one.
  for (const v of script.match(/\b6\.\d+\.\d+\b/g)) assert.equal(v, version, "build.sh mentions another Qt version");
  // The workflow takes it from the script, never its own copy.
  assert.match(workflow, /bash designs\/shaders\/build\.sh version/);
  assert.doesNotMatch(workflow, /\b6\.\d+\.\d+\b/, "shaders.yml hard-codes a Qt version; read it from build.sh");
  assert.match(workflow, /build\.sh check/);
  for (const v of readme.match(/\b6\.\d+\.\d+\b/g) || []) assert.equal(v, version, "README.md names another Qt version");
  assert.ok(readme.includes(version), "README.md names the pinned Qt version");
  // aqtinstall is pinned too, to the same version in the script and workflow.
  const aqtScript = script.match(/aqtinstall==(\d+\.\d+\.\d+)/);
  const aqtWorkflow = workflow.match(/AQT_VERSION: (\d+\.\d+\.\d+)/);
  assert.ok(aqtScript && aqtWorkflow, "aqtinstall is pinned in build.sh and shaders.yml");
  assert.equal(aqtScript[1], aqtWorkflow[1]);
});
