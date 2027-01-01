// Omarchy 4.7's polkit gate (AuthServiceStore) waits on currentlyLocked(),
// strandedLock and strandedLockResolved, and the lock must not wait for a screen.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const source = fs.readFileSync(path.join(__dirname, '../Service.qml'), 'utf8');

function bodyAt(from, marker) {
  const at = source.indexOf(marker, from);
  assert(at >= 0, 'missing ' + marker);
  const open = source.indexOf('{', at);
  let depth = 1, end = open + 1;
  for (; depth; end++) {
    if (source[end] === '{') depth++;
    if (source[end] === '}') depth--;
  }
  return source.slice(open + 1, end - 1);
}

function fn(params, body, ctx) {
  return vm.runInNewContext('(function(' + params + ') {' + body + '})', ctx).bind(ctx);
}

function checker(extra) {
  const order = [];
  const c = { locked: false, lockRequested: false, order, recovered: 0, retried: 0,
    strandedDeferTimer: { restart() {} }, logEvent() {}, lastEvent: '',
    recoverStrandedLock() { c.recovered++; }, ...extra };
  let stranded = false, resolved = false;
  Object.defineProperty(c, 'strandedLock', { get: () => stranded, set(v) { stranded = v; order.push('strandedLock'); } });
  Object.defineProperty(c, 'strandedLockResolved', { get: () => resolved, set(v) { resolved = v; order.push('resolved'); } });
  c.root = c;
  const at = source.indexOf('id: strandedLockCheckProc');
  c.exited = fn('exitCode', bodyAt(at, 'onExited: function(exitCode)'), c);
  return c;
}

test('only exit 0 and 1 answer the stranded-lock check', () => {
  for (const code of [2, 124, 137, 255]) {
    const c = checker();
    c.exited(code);
    assert.equal(c.strandedLockResolved, false, 'exit ' + code);
    assert.equal(c.recovered, 0);
  }
  const no = checker(); no.exited(1);
  assert.equal(no.strandedLockResolved, true);
  assert.equal(no.strandedLock, false);
  const yes = checker(); yes.exited(0);
  assert.equal(yes.strandedLockResolved, true);
  assert.equal(yes.strandedLock, true);
});

test('strandedLock is published before strandedLockResolved', () => {
  const c = checker();
  c.exited(0);
  assert.deepEqual(c.order, ['strandedLock', 'resolved']);
});

test('an authenticated unlock settles startup discovery', () => {
  const c = { locked: true, lockRequested: true, unlocking: false, clipUnlocking: false,
    unlockAuthorized: false, designHasClip: false, multimediaAvailable: false, unlockAnimated: false, awayReport: false, pendingAwayReport: null, motionReduced: true,
    sessionLockStabilizeTimer: { stop() {} }, pendingSessionLockTimer: { stop() {} },
    idleBlankTimer: { stop() {} }, sessionLock: { locked: true, secure: true },
    strandedLock: true, strandedLockResolved: false,
    resetAuthenticationState() {}, runWake() {}, releaseLock() { c.released = true; }, logEvent() {} };
  c.root = c;
  fn('', bodyAt(source.indexOf('function finishUnlock('), 'function finishUnlock('), c)();
  assert.equal(c.strandedLock, false);
  assert.equal(c.strandedLockResolved, true);
  assert.equal(c.released, true);
});

test('the lock is taken with no real screen', () => {
  const c = { lockRequested: true, pendingSessionLock: true, lastEvent: '', logEvent() {},
    sessionLock: { locked: false }, Quickshell: { screens: [] },
    sessionLockStabilizeTimer: { running: false },
    pendingSessionLockTimer: { running: false, stop() {}, start() {} },
    hasRealScreen() { return false; } };
  c.root = c;
  fn('', bodyAt(source.indexOf('function requestSessionLock('), 'function requestSessionLock('), c)();
  assert.equal(c.sessionLock.locked, true);
  assert.equal(c.pendingSessionLock, false);
});

test('the lock still waits for the settle timer', () => {
  const c = { lockRequested: true, sessionLock: { locked: false },
    sessionLockStabilizeTimer: { running: true },
    pendingSessionLockTimer: { running: false, stop() {}, start() {} } };
  fn('', bodyAt(source.indexOf('function requestSessionLock('), 'function requestSessionLock('), c)();
  assert.equal(c.sessionLock.locked, false);
});
