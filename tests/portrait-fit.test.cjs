const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// Designs whose big text (clock, greeting, logo, status bar) is laid out in a
// line across the screen. Sized from the height alone, that line runs off the
// right edge of a portrait monitor (1080x1920), so they size from the shorter
// of the height and three quarters of the width instead: identical on 4:3 and
// wider screens (16:10 and 3:2 laptops included), smaller on tall ones.
// Marquee fills the width with its clock, so it takes a 16:9 share.
const root = path.join(__dirname, "..");
const FIT = "Math.min(lock.height, lock.width * 3 / 4)";
const FIT_ROOT = "Math.min(height, width * 3 / 4)";
const FIT_PARENT = "Math.min(parent.height, parent.width * 9 / 16)";

// file -> the lines (by a substring) that must use the fitted size.
const SIZES = {
  "Etch.qml": [`pixelSize: Math.max(24, Math.round(${FIT} / 18))`],
  "Spotlight.qml": [`pixelSize: Math.max(14, Math.round(${FIT} / 30))`],
  "Vhs.qml": [`osdSize: Math.max(22, Math.round(${FIT} / 26))`, `pixelSize: Math.max(14, Math.round(${FIT} / 34))`],
  "Bounce.qml": [`pixelSize: Math.max(16, Math.round(${FIT} / 30))`],
  "Fireworks.qml": [`pixelSize: Math.max(14, Math.round(${FIT} / 40))`],
  "Horizon.qml": [`pixelSize: Math.max(14, Math.round(${FIT} / 40))`],
  "Orbit.qml": [`pixelSize: Math.max(14, Math.round(${FIT} / 36))`],
  "Screensaver.qml": [`pixelSize: Math.max(12, Math.round(${FIT} / 62))`],
  "Marquee.qml": [`font.pixelSize: Math.round(${FIT_PARENT} * 0.62)`],
  "Core.qml": [`pixelSize: Math.max(8, Math.round(${FIT} * 0.66 /`, `font.pixelSize: Math.round(${FIT} * 0.034)`],
  "Login.qml": [`fs: Math.max(16, Math.round(${FIT_ROOT} / 40))`, `pixelSize: Math.max(8, Math.round(${FIT} * 0.42 /`],
  "Panel.qml": [`block: Math.max(12, Math.round(${FIT_ROOT} / 54))`, `pixelSize: Math.max(8, Math.round(${FIT} * 0.44 /`],
  "Statusline.qml": [`fs: Math.max(15, Math.round(${FIT_ROOT} / 44))`, `pixelSize: Math.max(8, Math.round(${FIT} * 0.4 /`],
  "Keycode.qml": [`cell: Math.max(22, Math.round(${FIT_ROOT} / 28))`, `pixelSize: Math.max(8, Math.round(${FIT} * 0.36 /`],
};

const read = (file) => fs.readFileSync(path.join(root, "designs", file), "utf8");

for (const [file, lines] of Object.entries(SIZES)) {
  test(`${file} sizes its big text to fit a portrait screen`, () => {
    const src = read(file);
    for (const line of lines) assert.ok(src.includes(line), `${file} lost: ${line}`);
    // No text size or text-row metric may go back to the bare height.
    const bare = src.split(/\r?\n/).filter((l) =>
      /(pixelSize|letterSpacing|\bfs:|\bcell:|\bblock:|osdSize:)/.test(l)
      && /(^|[^.\w])(lock\.|parent\.)?height\s*[/*]/.test(l.replace(/Math\.min\([^)]*\)/g, "")));
    assert.deepEqual(bare, [], `${file} sizes text from the height alone`);
  });
}

test("the fitted size matches the old one on 4:3 and wider, and shrinks on portrait", () => {
  const fit = (w, h) => Math.min(h, w * 3 / 4);
  for (const [w, h] of [[1024, 768], [2256, 1504], [1920, 1200], [2880, 1800], [1920, 1080], [2560, 1440], [3840, 2160], [3440, 1440], [5120, 1440]])
    for (const n of [18, 26, 30, 34, 36, 40, 44, 54, 62])
      assert.equal(Math.round(fit(w, h) / n), Math.round(h / n), `${w}x${h} / ${n}`);
  assert.ok(fit(1080, 1920) < 1920 / 2);
  // Marquee's 16:9 share, which it needs to keep its clock inside the width.
  assert.equal(Math.min(1080, 1920 * 9 / 16), 1080);
  // Etch's "12:34 pm  sat 5 dec" (19 cells, ~0.6 em each) fits 1080 wide.
  assert.ok(19 * 0.6 * Math.round(fit(1080, 1920) / 18) < 1080 * 0.93);
});
