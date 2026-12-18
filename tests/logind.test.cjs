// followLogind: LockedHint follows the lock, a hint this plugin never set is
// left alone, turning the setting off clears one it did set, and a change
// that lands while busctl runs goes out after it. syncLogindHint is lifted out
// of Service.qml and run against a stub root, like the other suites.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../Service.qml'), 'utf8');
const at = source.indexOf('function syncLogindHint()');
assert(at >= 0, 'missing syncLogindHint');
const open = source.indexOf('{', at);
let depth = 1, end = open + 1;
for (; depth; end++) {
  if (source[end] === '{') depth++;
  if (source[end] === '}') depth--;
}
const body = source.slice(open + 1, end - 1);

function root(extra) {
  const c = {
    followLogind: true, lockRequested: false, logindHintSent: -1, sent: [],
    logindHint: { running: false },
    get logindLocked() { return c.followLogind && c.lockRequested },
    ...extra,
  };
  c.logindHint = {
    _running: false,
    get running() { return this._running },
    set running(v) { this._running = v; if (v) c.sent.push(c.logindHintSent) },
  };
  c.sync = vm.runInNewContext('(function() {' + body + '})', c).bind(c);
  return c;
}

test('lock and unlock set and clear the hint', () => {
  const c = root();
  c.lockRequested = true; c.sync();
  c.logindHint._running = false;
  c.lockRequested = false; c.sync();
  assert.deepEqual(c.sent, [1, 0]);
});

test('off and never set: the hint is not touched', () => {
  const c = root({ followLogind: false });
  c.lockRequested = true; c.sync();
  assert.deepEqual(c.sent, []);
});

test('turning it off while locked clears the hint it set', () => {
  const c = root({ lockRequested: true });
  c.sync(); c.logindHint._running = false;
  c.followLogind = false; c.sync();
  assert.deepEqual(c.sent, [1, 0]);
});

test('a change during a running call waits for it', () => {
  const c = root();
  c.lockRequested = true; c.sync();
  c.lockRequested = false; c.sync();
  assert.deepEqual(c.sent, [1]);
  c.logindHint._running = false; c.sync(); // onExited
  assert.deepEqual(c.sent, [1, 0]);
});
