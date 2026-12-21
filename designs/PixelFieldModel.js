// From OMX-LockScreen-LFS (https://github.com/linuxfruitsaladai/OMX-LockScreen-LFS)
// Copyright (c) 2026 LinuxFruitSalad-HAZK. MIT licensed; see OMX-LockScreen-LFS.LICENSE.
.pragma library

// Ported from https://omarchy.org/ (HeroPixelField + wordmark-bitmap + theme tokens).

var BAYER_8X8 = [
  0, 32, 8, 40, 2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37,
  63, 31, 55, 23, 61, 29, 53, 21
];

var VALUE_SIZE = 128;
var VALUE_SEED = 10407530;
var HASH_SEED = 663316;

var NOISE_SCALE = 9;
var ORB_REACH_CELLS = 12;
var ORB_BASE_STRENGTH = 0.7;
var ORB_SECOND_STRENGTH = 0.45;
var ORB_RIPPLE_STRENGTH = 0.4;
var ORB_WAIT_MIN = 1.0;
var ORB_WAIT_MAX = 2.0;
var ORB_COOLDOWN_MIN = 2.0;
var ORB_COOLDOWN_MAX = 3.0;
var ORB_CHARGE_MIN = 0.0;
var ORB_CHARGE_MAX = 0.2;

var RIPPLE_SIZE = 15;
var RIPPLE_RING = [
  "111111111111111",
  "100000010000001",
  "101111110001101",
  "101000000000101",
  "101000000000101",
  "101000000000101",
  "101000000000101",
  "111000000000101",
  "101000000000101",
  "101000000000101",
  "101000000000101",
  "101000000000101",
  "101111111111101",
  "100000010000001",
  "111111110111111"
];

var RIPPLE_CHARGE_DURATION = 1.1;
var RIPPLE_FROM_BASE = 0.45;
var RIPPLE_FROM_CHARGE = 1.6;

var WORDMARK_WIDTH = 81;
var WORDMARK_HEIGHT = 19;
var WORDMARK_ROWS = [
  "000000000000000001110000000000000000000000000000000000000000000000000000000000000",
  "001111100000011111111111000000111111100001111111000011111110000100010000001000100",
  "011111110000111111111111100001111111100011111111000111111110001100011000011000110",
  "111000111001110001110001110011100011100111000111001110001110011100011100111000111",
  "111000111001110001110001110011100011100111000111001110001110011100011100111000111",
  "111000111001110001110001110011100011100111000111001110001100011100011100111000111",
  "111000111001110001110001110011100011100111000111001110001000011100011100111000111",
  "111000111001110001110001110011100011100111000111001110000000011100011100111000111",
  "111000111001110001110001110111111111101111111110001110000000111111111110111111111",
  "111000111001110001110001110111111111101111111100001110000001111111111100111111111",
  "111000111001110001110001110011100011100111000000001110000000011100011100000000111",
  "111000111001110001110001110011100011101111111111001110001000011100011100011000111",
  "111000111001110001110001110011100011101111111111001110001100011100011100111000111",
  "111000111001110001110001110011100011100111000111001110001110011100011100111000111",
  "111000111001110001110001110011100011100111000111001110001110011100011100111000111",
  "011111110000110001110001100011100011000111000111001111111100011100011000011111110",
  "001111100000010001110001000011100010000111000111001111111000011100010000001111100",
  "000000000000000000000000000000000000000111000110000000000000000000000000000000000",
  "000000000000000000000000000000000000000111000100000000000000000000000000000000000"
];

var WORDMARK_PALETTE_ROWS = [
  "crest", "crest", "crest", "crest", "crest",
  "hover", "hover",
  "lit", "lit", "lit", "lit",
  "mid", "mid", "mid",
  "dim", "dim", "dim", "dim", "dim"
];


var WORDMARK_WIDTH_RATIO = 0.88;
var WORDMARK_WIDTH_MARGIN = 48;
var WORDMARK_MAX_WIDTH = 896;

// The field is one cell per canvas pixel and every cell is worked out in
// JavaScript each frame, so its cost grows with the cell count. On a large
// screen the cells grow instead, keeping the count about where 1080p has it.
var MAX_FIELD_CELLS = 18000;

var QUIET_RADIUS = 150;
var QUIET_POWER = 3;

var INTRO_DURATION_SEC = 0.65;
var ETCH_DURATION_SEC = 1.25;
var ETCH_SETTLE_SEC = 0.22;
var ETCH_MODES = ["laseretch", "beams", "decrypt", "middleout", "sweep"];
// The wordmark etches itself again now and then while nobody touches the lock.
var AUTO_ETCH_MS = 60000;
var SHIMMER_PERIOD_SEC = 5.5;
// Left alone the field drifts slowly, so a low frame rate reads the same;
// typing, clicks, a wrong password and the etch get the smooth one.
var FRAME_INTERVAL_IDLE_MS = 90;   // ~11 FPS ambient
var FRAME_INTERVAL_ACTIVE_MS = 33; // ~30 FPS while something is happening
var POINTER_ACTIVE_MS = 1200;      // how long a pointer move counts as activity

var SIN_LUT_SIZE = 256;

// Field colors from https://omarchy.org/ per stock theme; any other theme
// derives them from its own colors.
var THEME_PALETTES = {
  "tokyo-night":      { bg: "#0e0e14", dim: "#39482e", mid: "#678549", lit: "#9ece6a", hover: "#bbdd97", crest: "#daecc6" },
  "white":            { bg: "#e8e8e8", dim: "#c3c3c3", mid: "#9c9c9c", lit: "#6e6e6e", hover: "#565656", crest: "#3c3c3c" },
  "catppuccin":       { bg: "#101019", dim: "#34415c", mid: "#5b76a4", lit: "#89b4fa", hover: "#accafc", crest: "#d2e2fd" },
  "gruvbox":          { bg: "#161616", dim: "#354440", mid: "#56746d", lit: "#7daea3", hover: "#a4c6bf", crest: "#cee0dc" },
  "matte-black":      { bg: "#090909", dim: "#4b310a", mid: "#925b0b", lit: "#e68e0d", hover: "#eeb056", crest: "#f6d4a3" },
  "rose-pine":        { bg: "#e1dbd5", dim: "#b7c6c5", mid: "#8bafb4", lit: "#56949f", hover: "#43737c", crest: "#2f5157" },
  "catppuccin-latte": { bg: "#d7d8dc", dim: "#a0b6e4", mid: "#6491ec", lit: "#1e66f5", hover: "#1750bf", crest: "#103887" },
  "ethereal":         { bg: "#030610", dim: "#282b4c", mid: "#4f538d", lit: "#7d82d9", hover: "#a4a8e4", crest: "#ced0f1" },
  "everforest":       { bg: "#181d20", dim: "#374c4c", mid: "#587f7b", lit: "#7fbbb3", hover: "#a5cfca", crest: "#cee5e2" },
  "flexoki-light":    { bg: "#e5e2d8", dim: "#aabac9", mid: "#6b90b9", lit: "#205ea6", hover: "#194981", crest: "#12345b" },
  "hackerman":        { bg: "#06060c", dim: "#2b5037", mid: "#539e65", lit: "#82fb9c", hover: "#a8fcba", crest: "#d0fdd9" },
  "kanagawa":         { bg: "#111116", dim: "#4e4c47", mid: "#8f8c7c", lit: "#dcd7ba", hover: "#e6e3cf", crest: "#f2f0e5" },
  "last-horizon":     { bg: "#060606", dim: "#3a322f", mid: "#72605c", lit: "#b59790", hover: "#cbb6b1", crest: "#e3d7d5" },
  "lumon":            { bg: "#0b1216", dim: "#314956", mid: "#5a839a", lit: "#8bc9eb", hover: "#aed9f1", crest: "#d3eaf7" },
  "lupine":           { bg: "#dedede", dim: "#aab9e2", mid: "#7392e6", lit: "#3264eb", hover: "#274eb7", crest: "#1c3781" },
  "miasma":           { bg: "#121212", dim: "#313423", mid: "#515735", lit: "#78824b", hover: "#a0a881", crest: "#ccd0bb" },
  "nord":             { bg: "#191c23", dim: "#384452", mid: "#596e85", lit: "#81a1c1", hover: "#a7bdd4", crest: "#cfdbe7" },
  "osaka-jade":       { bg: "#090f0d", dim: "#1e372c", mid: "#35614d", lit: "#509475", hover: "#84b49e", crest: "#bcd6cb" },
  "retro-82":         { bg: "#020c17", dim: "#4c3b2f", mid: "#9c6d49", lit: "#faa968", hover: "#fcc395", crest: "#fddec6" },
  "ristretto":        { bg: "#181414", dim: "#5a3830", mid: "#a05f4d", lit: "#f38d70", hover: "#f7af9b", crest: "#fad4c9" },
  "solitude":         { bg: "#080a0b", dim: "#2a2e30", mid: "#4e5457", lit: "#798186", hover: "#a1a7aa", crest: "#cccfd1" },
  "vantablack":       { bg: "#070707", dim: "#2f2f2f", mid: "#5a5a5a", lit: "#8d8d8d", hover: "#afafaf", crest: "#d4d4d4" }
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function parseHexRgb(hex) {
  var s = String(hex || "").trim();
  if (s.charAt(0) === "#") s = s.slice(1);
  if (s.length === 3) {
    s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return [0, 0, 0];
  var v = parseInt(s, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function colorObjToRgb(c) {
  if (!c) return [0, 0, 0];
  if (typeof c === "string") return parseHexRgb(c);
  return [
    clamp(Math.round(c.r * 255), 0, 255),
    clamp(Math.round(c.g * 255), 0, 255),
    clamp(Math.round(c.b * 255), 0, 255)
  ];
}

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

function rgbCss(rgb) {
  return "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")";
}

function relativeLuminance(rgb) {
  return (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 255000;
}

function normalizeThemeSlug(themeSlug) {
  var slug = String(themeSlug || "").trim().toLowerCase();
  if (!slug) return "";
  slug = slug.replace(/[()]/g, "").replace(/[_\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  var aliases = {
    "tokyonight": "tokyo-night",
    "rosepine": "rose-pine",
    "matteblack": "matte-black",
    "osakajade": "osaka-jade",
    "flexokilight": "flexoki-light",
    "retro82": "retro-82",
    "vanta-black": "vantablack",
    "vanta": "vantablack"
  };
  return aliases[slug] || slug;
}

// [bg, dim, mid, lit, hover, crest] as [r, g, b].
function themeStops(themeName, bgColor, accentColor, fgColor) {
  var preset = THEME_PALETTES[normalizeThemeSlug(themeName)];
  if (preset) {
    return [preset.bg, preset.dim, preset.mid, preset.lit, preset.hover, preset.crest].map(parseHexRgb);
  }
  var baseBg = colorObjToRgb(bgColor);
  var lit = colorObjToRgb(accentColor);
  var fg = colorObjToRgb(fgColor);
  var sec = mixRgb(lit, fg, 0.5);
  var lightBg = relativeLuminance(baseBg) > 0.5;
  var bg = mixRgb(baseBg, lightBg ? [228, 228, 228] : [6, 6, 10], 0.35);
  var crestTarget = lightBg ? [24, 24, 30] : [255, 255, 255];
  return [
    bg,
    mixRgb(bg, sec, 0.42),
    mixRgb(sec, lit, 0.45),
    lit,
    mixRgb(lit, crestTarget, lightBg ? 0.22 : 0.32),
    mixRgb(mixRgb(lit, fg, 0.25), crestTarget, lightBg ? 0.45 : 0.58)
  ];
}

// css: [bg, dim, mid, lit, hover, crest, error] as CSS colors, indexed by role.
function resolvePalette(themeName, bgColor, accentColor, fgColor, errorColor) {
  var stops = themeStops(themeName, bgColor, accentColor, fgColor);
  var css = stops.map(rgbCss);
  css.push(rgbCss(colorObjToRgb(errorColor || "#f7768e")));
  return { bgCss: css[0], css: css, errorRole: 6 };
}

function buildSinLut() {
  var lut = new Float32Array(SIN_LUT_SIZE);
  for (var i = 0; i < SIN_LUT_SIZE; i++) {
    lut[i] = 0.5 + 0.5 * Math.sin((i / SIN_LUT_SIZE) * Math.PI * 2);
  }
  return lut;
}

function buildValueNoise(seed) {
  var size = VALUE_SIZE;
  var n = seed >>> 0;
  function rand() {
    n = (n * 1664525 + 1013904223) >>> 0;
    return n / 4294967296;
  }

  var arr = new Float32Array(size * size);
  for (var i = 0; i < arr.length; i++) arr[i] = rand();

  for (var pass = 0; pass < 2; pass++) {
    var next = new Float32Array(size * size);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var sum = 0;
        for (var dy = -1; dy <= 1; dy++) {
          var ny = (y + dy + size) % size;
          var rowOffset = ny * size;
          for (var dx = -1; dx <= 1; dx++) {
            var nx = (x + dx + size) % size;
            sum += arr[rowOffset + nx];
          }
        }
        next[y * size + x] = sum / 9;
      }
    }
    arr = next;
  }

  var minVal = Infinity;
  var maxVal = -Infinity;
  for (var k = 0; k < arr.length; k++) {
    if (arr[k] < minVal) minVal = arr[k];
    if (arr[k] > maxVal) maxVal = arr[k];
  }
  var span = maxVal - minVal || 1;
  for (var m = 0; m < arr.length; m++) {
    arr[m] = (arr[m] - minVal) / span;
  }
  return arr;
}

function buildHashNoise(seed) {
  var n = seed >>> 0;
  var arr = new Float32Array(4096);
  for (var i = 0; i < arr.length; i++) {
    n = (n * 1664525 + 1013904223) >>> 0;
    arr[i] = n / 4294967296;
  }
  return arr;
}

function buildWordmarkMask() {
  var mask = new Uint8Array(WORDMARK_WIDTH * WORDMARK_HEIGHT);
  for (var r = 0; r < WORDMARK_HEIGHT; r++) {
    var row = WORDMARK_ROWS[r];
    for (var c = 0; c < WORDMARK_WIDTH; c++) {
      mask[r * WORDMARK_WIDTH + c] = row.charAt(c) === "1" ? 1 : 0;
    }
  }
  return mask;
}

function buildWordmarkRowRoles() {
  var map = { bg: 0, dim: 1, mid: 2, lit: 3, hover: 4, crest: 5 };
  var roles = new Uint8Array(WORDMARK_HEIGHT);
  for (var r = 0; r < WORDMARK_HEIGHT; r++) {
    var idx = Math.floor((r / WORDMARK_HEIGHT) * WORDMARK_PALETTE_ROWS.length);
    roles[r] = map[WORDMARK_PALETTE_ROWS[idx]] || 3;
  }
  return roles;
}

// Flat packed list of lit wordmark cells for fast etch & glow.
function buildWordmarkPixels(hashNoise) {
  var roles = buildWordmarkRowRoles();
  var pixels = [];
  for (var r = 0; r < WORDMARK_HEIGHT; r++) {
    var rowStr = WORDMARK_ROWS[r];
    for (var c = 0; c < WORDMARK_WIDTH; c++) {
      if (rowStr.charAt(c) === "1") {
        pixels.push({
          col: c,
          row: r,
          role: roles[r],
          hash: hashNoise ? hashNoise[(r * 97 + c * 31) & 4095] : 0.5
        });
      }
    }
  }
  return pixels;
}

function buildRippleBitmap() {
  var mask = new Uint8Array(RIPPLE_SIZE * RIPPLE_SIZE);
  for (var r = 0; r < RIPPLE_SIZE; r++) {
    var row = RIPPLE_RING[r];
    for (var c = 0; c < RIPPLE_SIZE; c++) {
      mask[r * RIPPLE_SIZE + c] = row.charAt(c) === "1" ? 1 : 0;
    }
  }
  return mask;
}

function randInRange(minVal, maxVal) {
  return minVal + Math.random() * (maxVal - minVal);
}
