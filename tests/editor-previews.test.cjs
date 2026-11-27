// The boot-design editor's two preview Images exist before any design is
// open. With bootEditing still "", a source built from it names a file that
// can never exist, and Qt logs "Cannot open" for each one (issue #95). Both
// sources stay empty until a design is open.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const explorer = fs.readFileSync(path.join(__dirname, '..', 'Explorer.qml'), 'utf8').replace(/\r\n/g, '\n');

function sourceOf(id) {
  const at = explorer.indexOf('id: ' + id + '\n');
  assert(at >= 0, 'missing ' + id);
  const block = explorer.slice(at, explorer.indexOf('\n                        }', at));
  const line = block.split('\n').find((l) => /^\s*source:/.test(l));
  assert(line, id + ' has no source');
  return line.trim();
}

for (const id of ['editorLockPreview', 'editorBootPreview']) {
  test(id + ' asks for no file while no design is open', () => {
    assert.match(sourceOf(id), /^source: root\.bootEditing\.length === 0 \? "" : /);
  });
}
