const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// check-face-auth.sh decides whether the lock screen offers a face check. Run
// it with its system paths moved into a scratch directory.

const source = fs.readFileSync(path.join(__dirname, "..", "check-face-auth.sh"), "utf8");
const FACELOCK = "auth sufficient pam_facelock.so\n";
const GLANCE = "auth sufficient pam_glance.so\n";

function check({ pam, modules = [], model = false, enrollment = null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "face-auth-"));
  try {
    const put = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), text);
    };
    if (pam !== undefined) put("etc/pam.d/omarchy-lock-face", "#%PAM-1.0\n" + pam + "auth required pam_deny.so\n");
    for (const m of modules) put(`usr/lib/security/${m}`, "");
    if (model) put("var/lib/facelock/models/face.onnx", "");
    if (enrollment !== null) put("data/glance/enrollment.bin", enrollment);
    const moved = source.replace(/\/(etc\/pam\.d|usr\/lib\/security|var\/lib\/facelock)/g, (p) => dir + p);
    const run = spawnSync("bash", ["-c", moved], {
      encoding: "utf8", env: { ...process.env, XDG_DATA_HOME: path.join(dir, "data") },
    });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.trim();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const facelock = { modules: ["pam_facelock.so"], model: true };
const glance = { modules: ["pam_glance.so"], enrollment: "x" };

test("no face service, or one without a known module, is not configured", () => {
  assert.equal(check({ ...glance }), "no");
  assert.equal(check({ pam: "", ...glance }), "no");
});

test("facelock needs its module and a model", () => {
  assert.equal(check({ pam: FACELOCK, ...facelock }), "yes");
  assert.equal(check({ pam: FACELOCK, modules: ["pam_facelock.so"] }), "no");
  assert.equal(check({ pam: FACELOCK, model: true }), "no");
});

test("Glance needs its module and a non-empty enrollment", () => {
  assert.equal(check({ pam: GLANCE, ...glance }), "yes");
  assert.equal(check({ pam: GLANCE, modules: ["pam_glance.so"] }), "no");
  assert.equal(check({ pam: GLANCE, modules: ["pam_glance.so"], enrollment: "" }), "no");
  assert.equal(check({ pam: GLANCE, enrollment: "x" }), "no");
});

test("a commented-out module does not count and does not hide the other", () => {
  assert.equal(check({ pam: "#" + GLANCE, ...glance }), "no");
  assert.equal(check({ pam: "# " + FACELOCK, ...facelock }), "no");
  assert.equal(check({ pam: "#" + FACELOCK + GLANCE, ...glance }), "yes");
});

test("with both modules loaded, either one being ready is enough", () => {
  assert.equal(check({ pam: FACELOCK + GLANCE, ...glance }), "yes");
  assert.equal(check({ pam: FACELOCK + GLANCE, ...facelock }), "yes");
  assert.equal(check({ pam: FACELOCK + GLANCE }), "no");
});

// An aborted PAM round never calls back, and startFace() returns early while
// faceAuthenticating is set.
test("a reset clears the scan it aborts, so the next lock can scan again", () => {
  const service = fs.readFileSync(path.join(__dirname, "../Service.qml"), "utf8");
  const reset = service.slice(service.indexOf("function resetAuthenticationState() {"), service.indexOf("function beginLock() {"));
  assert.match(reset, /facePam\.abort\(\)[\s\S]*faceAuthenticating = false/);
});
