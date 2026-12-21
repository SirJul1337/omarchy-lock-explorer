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

// The unlock gates: logind's Unlock ends only a lock that began with the
// setting on, the setting is only switched on while unlocked, and a line read
// after it went off counts for nothing.
function bodyAfter(from, marker) {
  const at = source.indexOf(marker, from);
  assert(at >= 0, 'missing ' + marker);
  const open = source.indexOf('{', at + marker.length - 1);
  let depth = 1, end = open + 1;
  for (; depth; end++) {
    if (source[end] === '{') depth++;
    if (source[end] === '}') depth--;
  }
  return source.slice(open + 1, end - 1);
}

const watchAt = source.indexOf('id: logindWatch');
assert(watchAt >= 0, 'missing logindWatch');
const onRead = bodyAfter(watchAt, 'onRead: function(line) {');
const flagBody = bodyAfter(0, 'function setPluginFlag(name, value) {');
const ipcAt = source.indexOf('function setFollowLogind(value: string): string {');
assert(ipcAt >= 0, 'missing IPC setFollowLogind');
const ipcBody = bodyAfter(ipcAt, 'function setFollowLogind(value: string): string {');
const beginBody = bodyAfter(0, 'function beginLock() {');
const resetBody = bodyAfter(0, 'function resetAuthenticationState() {');
const strandedBody = bodyAfter(0, 'function recoverStrandedLock() {');

const UNLOCK = '/org/freedesktop/login1/session/_32: org.freedesktop.login1.Session.Unlock ()';
const LOCK = '/org/freedesktop/login1/session/_32: org.freedesktop.login1.Session.Lock ()';

function service(extra) {
  const noop = () => {};
  const timer = { stop: noop, restart: noop, interval: 5000 };
  const s = {
    followLogind: false, followLogindOverride: -1, lockRequested: false, logindUnlockArmed: false,
    passwordPamConfigured: true, locked: false, strandedLock: false,
    unlocked: 0, locks: 0, log: [], written: [],
    shell: { updateEntryInline: noop },
    pluginEntry: () => ({}),
    writeEntry(e) { s.written.push(e) },
    logEvent(e) { s.log.push(e) },
    finishUnlock() { s.unlocked++; s.lockRequested = false; s.resetAuthenticationState() },
    rotateDesign: noop, cancelUnlockAnimation: noop, armBlankTimer: noop, armAnimationPause: noop,
    queueSessionLock: noop, clearFingerprintStatus: noop, abortFido2: noop,
    inputUnblockTimer: timer, fingerprintRetryTimer: timer, fingerprintRecheckTimer: timer, faceRetryTimer: timer,
    logindWatchRetry: timer,
    passwordPam: { active: false }, fingerprintPam: { active: false }, facePam: { active: false },
    Qt: { callLater: noop },
    ...extra,
  };
  s.root = s;
  const fn = (params, body) => vm.runInNewContext('(function(' + params + ') {' + body + '})', s).bind(s);
  s.read = fn('line', onRead);
  s.setPluginFlag = fn('name, value', flagBody);
  s.setFollowLogind = (v) => s.setPluginFlag('followLogind', v);
  s.ipcSetFollowLogind = fn('value', ipcBody);
  s.beginLock = () => { const r = fn('', beginBody)(); s.locks++; return r };
  s.resetAuthenticationState = fn('', resetBody);
  s.recoverStrandedLock = fn('', strandedBody);
  return s;
}

test('on before the lock: logind Unlock ends it', () => {
  const s = service({ followLogind: true });
  s.beginLock();
  assert.equal(s.logindUnlockArmed, true);
  s.read(UNLOCK);
  assert.equal(s.unlocked, 1);
  assert.equal(s.logindUnlockArmed, false);
});

test('on before the lock: logind Lock locks', () => {
  const s = service({ followLogind: true });
  s.read(LOCK);
  assert.equal(s.lockRequested, true);
  assert.equal(s.logindUnlockArmed, true);
});

test('turned on over IPC while locked: refused, and Unlock does nothing', () => {
  const s = service();
  s.beginLock();
  assert.equal(s.ipcSetFollowLogind('on'), 'locked');
  assert.equal(s.setFollowLogind('on'), false);
  assert.equal(s.followLogindOverride, -1);
  assert.deepEqual(s.written, []);
  s.read(UNLOCK);
  assert.equal(s.unlocked, 0);
  assert.equal(s.lockRequested, true);
});

test('turned on in the settings file while locked: Unlock does nothing', () => {
  const s = service();
  s.beginLock();
  s.followLogind = true; // configuredFollowLogind follows the file live
  s.read(UNLOCK);
  assert.equal(s.unlocked, 0);
  assert.equal(s.lockRequested, true);
  // The next lock began with it on, and follows logind.
  s.finishUnlock();
  s.beginLock();
  s.read(UNLOCK);
  assert.equal(s.unlocked, 2);
});

test('turned off while locked: allowed, and a buffered Unlock does nothing', () => {
  const s = service({ followLogind: true });
  s.beginLock();
  assert.equal(s.ipcSetFollowLogind('off'), 'ok');
  assert.equal(s.followLogindOverride, 0);
  s.followLogind = false;
  s.read(UNLOCK);
  assert.equal(s.unlocked, 0);
  assert.equal(s.lockRequested, true);
});

test('a lock recovered after a shell restart does not answer Unlock', () => {
  const s = service({ followLogind: true, strandedLock: true });
  s.recoverStrandedLock();
  assert.equal(s.lockRequested, true);
  assert.equal(s.logindUnlockArmed, false);
  s.read(UNLOCK);
  assert.equal(s.unlocked, 0);
});

test('only logind\'s own whole line counts', () => {
  const s = service({ followLogind: true });
  s.beginLock();
  s.read("/org/freedesktop/login1/session/_32: org.freedesktop.DBus.Properties.PropertiesChanged ('x', {}, ['Session.Unlock ()'])");
  s.read(UNLOCK + ' ');
  assert.equal(s.unlocked, 0);
});
