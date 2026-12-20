// From OMX-LockScreen-LFS (https://github.com/linuxfruitsaladai/OMX-LockScreen-LFS)
// Copyright (c) 2026 LinuxFruitSalad-HAZK. MIT licensed; see OMX-LockScreen-LFS.LICENSE.
.pragma library

// Ported from https://omarchy.org/ (HeroPixelField + wordmark-bitmap + theme tokens)
// and extended with OMX-Base's 10M-color OKLab/OKLCH multi-stop engine (5..240 stops,
// 12 color harmonies, and custom 7x11 pixel wordmark support).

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

// Bold 7x11 geometric pixel font matching the OMARCHY wordmark aesthetic.
var PIXEL_FONT_H = 11;
var PIXEL_FONT = {
  "A": [
    "0111110",
    "1111111",
    "1100011",
    "1100011",
    "1111111",
    "1111111",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011"
  ],
  "B": [
    "1111110",
    "1111111",
    "1100011",
    "1100011",
    "1111110",
    "1111110",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "1111110"
  ],
  "C": [
    "0111110",
    "1111111",
    "1100011",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100011",
    "1111111",
    "0111110"
  ],
  "D": [
    "1111100",
    "1111110",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1111110",
    "1111100"
  ],
  "E": [
    "1111111",
    "1111111",
    "1100000",
    "1100000",
    "1111110",
    "1111110",
    "1100000",
    "1100000",
    "1100000",
    "1111111",
    "1111111"
  ],
  "F": [
    "1111111",
    "1111111",
    "1100000",
    "1100000",
    "1111110",
    "1111110",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000"
  ],
  "G": [
    "0111110",
    "1111111",
    "1100011",
    "1100000",
    "1100000",
    "1101111",
    "1101111",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "H": [
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "1111111",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011"
  ],
  "I": [
    "0111110",
    "0111110",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0111110",
    "0111110"
  ],
  "J": [
    "0011111",
    "0011111",
    "0000011",
    "0000011",
    "0000011",
    "0000011",
    "0000011",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "K": [
    "1100011",
    "1100011",
    "1100110",
    "1101100",
    "1111000",
    "1111000",
    "1101100",
    "1100110",
    "1100011",
    "1100011",
    "1100011"
  ],
  "L": [
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1111111",
    "1111111"
  ],
  "M": [
    "1100011",
    "1110111",
    "1111111",
    "1111111",
    "1101011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011"
  ],
  "N": [
    "1100011",
    "1110011",
    "1111011",
    "1111111",
    "1101111",
    "1100111",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011"
  ],
  "O": [
    "0111110",
    "1111111",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "P": [
    "1111110",
    "1111111",
    "1100011",
    "1100011",
    "1111111",
    "1111110",
    "1100000",
    "1100000",
    "1100000",
    "1100000",
    "1100000"
  ],
  "Q": [
    "0111110",
    "1111111",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1101011",
    "1100111",
    "1111111",
    "0111101"
  ],
  "R": [
    "1111110",
    "1111111",
    "1100011",
    "1100011",
    "1111110",
    "1111110",
    "1100110",
    "1100011",
    "1100011",
    "1100011",
    "1100011"
  ],
  "S": [
    "0111110",
    "1111111",
    "1100011",
    "1100000",
    "1111110",
    "0111111",
    "0000011",
    "0000011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "T": [
    "1111111",
    "1111111",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100"
  ],
  "U": [
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "V": [
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "0110110",
    "0111110",
    "0011100",
    "0011100"
  ],
  "W": [
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1101011",
    "1111111",
    "1111111",
    "1110111",
    "1100011",
    "1100011"
  ],
  "X": [
    "1100011",
    "1100011",
    "0110110",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0110110",
    "1100011",
    "1100011",
    "1100011"
  ],
  "Y": [
    "1100011",
    "1100011",
    "1100011",
    "0110110",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100"
  ],
  "Z": [
    "1111111",
    "1111111",
    "0000111",
    "0001110",
    "0011100",
    "0011100",
    "0111000",
    "1110000",
    "1100000",
    "1111111",
    "1111111"
  ],
  "0": [
    "0111110",
    "1111111",
    "1100011",
    "1100111",
    "1101011",
    "1110011",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "1": [
    "0011100",
    "0111100",
    "1111100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "1111111",
    "1111111"
  ],
  "2": [
    "0111110",
    "1111111",
    "1100011",
    "0000011",
    "0001110",
    "0111100",
    "1110000",
    "1100000",
    "1100000",
    "1111111",
    "1111111"
  ],
  "3": [
    "0111110",
    "1111111",
    "1100011",
    "0000011",
    "0011110",
    "0011110",
    "0000011",
    "0000011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "4": [
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "1111111",
    "0000011",
    "0000011",
    "0000011",
    "0000011",
    "0000011"
  ],
  "5": [
    "1111111",
    "1111111",
    "1100000",
    "1100000",
    "1111110",
    "0111111",
    "0000011",
    "0000011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "6": [
    "0111110",
    "1111111",
    "1100011",
    "1100000",
    "1111110",
    "1111111",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "7": [
    "1111111",
    "1111111",
    "0000011",
    "0000110",
    "0001100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100",
    "0011100"
  ],
  "8": [
    "0111110",
    "1111111",
    "1100011",
    "1100011",
    "0111110",
    "0111110",
    "1100011",
    "1100011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "9": [
    "0111110",
    "1111111",
    "1100011",
    "1100011",
    "1111111",
    "0111111",
    "0000011",
    "0000011",
    "1100011",
    "1111111",
    "0111110"
  ],
  "-": [
    "00000",
    "00000",
    "00000",
    "00000",
    "11111",
    "11111",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000"
  ],
  "_": [
    "000000",
    "000000",
    "000000",
    "000000",
    "000000",
    "000000",
    "000000",
    "000000",
    "000000",
    "111111",
    "111111"
  ],
  ".": [
    "00",
    "00",
    "00",
    "00",
    "00",
    "00",
    "00",
    "00",
    "00",
    "11",
    "11"
  ],
  ":": [
    "00",
    "00",
    "11",
    "11",
    "00",
    "00",
    "00",
    "11",
    "11",
    "00",
    "00"
  ],
  "/": [
    "000011",
    "000011",
    "000110",
    "000110",
    "001100",
    "001100",
    "011000",
    "011000",
    "110000",
    "110000",
    "110000"
  ],
  "+": [
    "00000",
    "00000",
    "00100",
    "00100",
    "11111",
    "00100",
    "00100",
    "00000",
    "00000",
    "00000",
    "00000"
  ],
  "!": [
    "11",
    "11",
    "11",
    "11",
    "11",
    "11",
    "11",
    "00",
    "00",
    "11",
    "11"
  ],
  "?": [
    "011110",
    "111111",
    "110011",
    "000110",
    "001100",
    "001100",
    "001100",
    "000000",
    "000000",
    "001100",
    "001100"
  ],
  "*": [
    "00100",
    "10101",
    "01110",
    "11111",
    "01110",
    "10101",
    "00100",
    "00000",
    "00000",
    "00000",
    "00000"
  ],
  "#": [
    "01010",
    "01010",
    "11111",
    "01010",
    "01010",
    "11111",
    "01010",
    "01010",
    "00000",
    "00000",
    "00000"
  ],
  " ": [
    "000",
    "000",
    "000",
    "000",
    "000",
    "000",
    "000",
    "000",
    "000",
    "000",
    "000"
  ]
};

var WORDMARK_WIDTH_RATIO = 0.88;
var WORDMARK_WIDTH_MARGIN = 48;
var WORDMARK_MAX_WIDTH = 896;

var QUIET_RADIUS = 150;
var QUIET_POWER = 3;

var INTRO_DURATION_SEC = 0.65;
var ETCH_DURATION_SEC = 1.25;
var ETCH_SETTLE_SEC = 0.22;
var ETCH_MODES = ["laseretch", "beams", "decrypt", "middleout", "sweep"];
var SHIMMER_PERIOD_SEC = 5.5;
var FRAME_INTERVAL_IDLE_MS = 34;   // ~30 FPS ambient
var FRAME_INTERVAL_ACTIVE_MS = 25; // ~40 FPS during pointer/etch/ripple interaction

var SIN_LUT_SIZE = 256;

var HARMONY_MODES = [
  "classic",
  "dualtone",
  "mixture",
  "prism",
  "neon",
  "subtle",
  "complementary",
  "split",
  "triadic",
  "tetradic",
  "analogous",
  "spectrum",
  "quirky"
];
var COLOR_COUNT_MIN = 1;
var COLOR_COUNT_MAX = 5;

// Exact field color palettes from https://omarchy.org/ per stock theme slug (+ omx-base).
var THEME_PALETTES = {
  "omx-base":         { bg: "#000000", dim: "#222e52", mid: "#4963a5", lit: "#7aa2f7", hover: "#a2bdfc", crest: "#d6e2ff" },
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

function clampColorCount(count) {
  var n = Math.round(Number(count));
  if (!isFinite(n) || n < COLOR_COUNT_MIN) return COLOR_COUNT_MIN;
  if (n > COLOR_COUNT_MAX) return COLOR_COUNT_MAX;
  return n;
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

function isValidHex(hex) {
  var s = String(hex || "").trim();
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s);
}

function rgbToHex(rgb) {
  function hex2(n) {
    var v = clamp(Math.round(n), 0, 255).toString(16);
    return v.length < 2 ? "0" + v : v;
  }
  return "#" + hex2(rgb[0]) + hex2(rgb[1]) + hex2(rgb[2]);
}

function normalizeHex(hex, fallback) {
  if (!isValidHex(hex)) return fallback || "#000000";
  return rgbToHex(parseHexRgb(hex));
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

// ---- Perceptual OKLab / OKLCH Color Engine (10M+ continuous colors) ----

function srgbToLinear(c) {
  var x = clamp(c, 0, 255) / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

function linearToSrgb(x) {
  var v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;
  return clamp(Math.round(v * 255), 0, 255);
}

function cbrtVal(x) {
  return x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3);
}

function rgbToOklab(rgb) {
  var r = srgbToLinear(rgb[0]);
  var g = srgbToLinear(rgb[1]);
  var b = srgbToLinear(rgb[2]);
  var l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  var m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  var s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  var l_ = cbrtVal(l);
  var m_ = cbrtVal(m);
  var s_ = cbrtVal(s);
  return {
    L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  };
}

function oklabToLinearRgb(L, a, b) {
  var l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  var m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  var s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  var l = l_ * l_ * l_;
  var m = m_ * m_ * m_;
  var s = s_ * s_ * s_;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ];
}

function linearInGamut(lin) {
  return lin[0] >= -0.0005 && lin[0] <= 1.0005
    && lin[1] >= -0.0005 && lin[1] <= 1.0005
    && lin[2] >= -0.0005 && lin[2] <= 1.0005;
}

function oklabToRgb(L, a, b) {
  if (L <= 0) return [0, 0, 0];
  if (L >= 1) return [255, 255, 255];
  var lin = oklabToLinearRgb(L, a, b);
  if (!linearInGamut(lin)) {
    var lo = 0;
    var hi = 1;
    for (var i = 0; i < 7; i++) {
      var mid = (lo + hi) * 0.5;
      var testLin = oklabToLinearRgb(L, a * mid, b * mid);
      if (linearInGamut(testLin)) lo = mid;
      else hi = mid;
    }
    lin = oklabToLinearRgb(L, a * lo, b * lo);
  }
  return [linearToSrgb(lin[0]), linearToSrgb(lin[1]), linearToSrgb(lin[2])];
}

function oklabToOklch(lab) {
  var C = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
  var h = C < 0.0001 ? 0 : ((Math.atan2(lab.b, lab.a) * 180 / Math.PI) + 360) % 360;
  return { L: lab.L, C: C, h: h };
}

function oklchToOklab(L, C, hDeg) {
  var rad = (((Number(hDeg) || 0) % 360) + 360) % 360 * (Math.PI / 180);
  var cSafe = Math.max(0, Number(C) || 0);
  return {
    L: clamp(Number(L) || 0, 0, 1),
    a: cSafe * Math.cos(rad),
    b: cSafe * Math.sin(rad)
  };
}

function rgbToOklch(rgb) {
  return oklabToOklch(rgbToOklab(rgb));
}

function oklchToRgb(L, C, hDeg) {
  var lab = oklchToOklab(L, C, hDeg);
  return oklabToRgb(lab.L, lab.a, lab.b);
}

function oklchToHex(L, C, hDeg) {
  return rgbToHex(oklchToRgb(L, C, hDeg));
}

function mixOklab(rgbA, rgbB, t) {
  var k = clamp(t, 0, 1);
  if (k <= 0) return [rgbA[0], rgbA[1], rgbA[2]];
  if (k >= 1) return [rgbB[0], rgbB[1], rgbB[2]];
  var a = rgbToOklab(rgbA);
  var b = rgbToOklab(rgbB);
  return oklabToRgb(
    a.L + (b.L - a.L) * k,
    a.a + (b.a - a.a) * k,
    a.b + (b.b - a.b) * k
  );
}

function mixOklch(rgbA, rgbB, t) {
  var k = clamp(t, 0, 1);
  if (k <= 0) return [rgbA[0], rgbA[1], rgbA[2]];
  if (k >= 1) return [rgbB[0], rgbB[1], rgbB[2]];
  var a = rgbToOklch(rgbA);
  var b = rgbToOklch(rgbB);
  var L = a.L + (b.L - a.L) * k;
  var C = a.C + (b.C - a.C) * k;
  var h;
  if (a.C < 0.002) h = b.h;
  else if (b.C < 0.002) h = a.h;
  else {
    var dh = ((b.h - a.h + 540) % 360) - 180;
    h = (a.h + dh * k + 360) % 360;
  }
  return oklchToRgb(L, C, h);
}

function rgbToHsl(rgb) {
  var r = rgb[0] / 255;
  var g = rgb[1] / 255;
  var b = rgb[2] / 255;
  var max = Math.max(r, g, b);
  var min = Math.min(r, g, b);
  var h = 0;
  var s = 0;
  var l = (max + min) / 2;
  if (max !== min) {
    var d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

function hslToRgb(h, s, l) {
  var hn = (((Number(h) || 0) % 360) + 360) % 360 / 360;
  var sn = clamp(Number(s) || 0, 0, 100) / 100;
  var ln = clamp(Number(l) || 0, 0, 100) / 100;
  if (sn === 0) {
    var v = Math.round(ln * 255);
    return [v, v, v];
  }
  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  var q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  var p = 2 * ln - q;
  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255)
  ];
}

function hslToHex(h, s, l) {
  return rgbToHex(hslToRgb(h, s, l));
}

var HARMONY_STRATEGIES = {
  classic:       { dimT: 0.28, midT: 0.62, hoverT: 0.32, crestT: 0.62, useSec: false, hueOffsets: null,                sweepDeg: 0,   chromaFloor: 0.08, multiHueMix: false },
  neon:          { dimT: 0.36, midT: 0.74, hoverT: 0.34, crestT: 0.68, useSec: false, hueOffsets: null,                sweepDeg: 0,   chromaFloor: 0.16, multiHueMix: false },
  subtle:        { dimT: 0.18, midT: 0.44, hoverT: 0.22, crestT: 0.48, useSec: false, hueOffsets: null,                sweepDeg: 0,   chromaFloor: 0.04, multiHueMix: false },
  dualtone:      { dimT: 0.48, midT: 1.00, hoverT: 0.28, crestT: 0.62, useSec: true,  hueOffsets: null,                sweepDeg: 0,   chromaFloor: 0.11, multiHueMix: true  },
  complementary: { dimT: 0.45, midT: 0.50, hoverT: 0.28, crestT: 0.58, useSec: true,  hueOffsets: [180, 180, 0, 15],   sweepDeg: 0,   chromaFloor: 0.13, multiHueMix: true  },
  split:         { dimT: 0.44, midT: 0.50, hoverT: 0.26, crestT: 0.56, useSec: true,  hueOffsets: [150, 210, 0, 24],   sweepDeg: 0,   chromaFloor: 0.13, multiHueMix: true  },
  triadic:       { dimT: 0.46, midT: 0.50, hoverT: 0.25, crestT: 0.56, useSec: true,  hueOffsets: [120, 240, 0, 35],   sweepDeg: 0,   chromaFloor: 0.14, multiHueMix: true  },
  tetradic:      { dimT: 0.46, midT: 0.50, hoverT: 0.25, crestT: 0.55, useSec: true,  hueOffsets: [90, 180, 270, 0],   sweepDeg: 0,   chromaFloor: 0.14, multiHueMix: true  },
  analogous:     { dimT: 0.42, midT: 0.55, hoverT: 0.26, crestT: 0.58, useSec: true,  hueOffsets: [-35, 0, 35, 65],    sweepDeg: 0,   chromaFloor: 0.12, multiHueMix: true  },
  mixture:       { dimT: 0.46, midT: 0.50, hoverT: 0.25, crestT: 0.55, useSec: true,  hueOffsets: [110, 210, 0, 45],   sweepDeg: 0,   chromaFloor: 0.14, multiHueMix: true  },
  prism:         { dimT: 0.45, midT: 0.50, hoverT: 0.25, crestT: 0.55, useSec: true,  hueOffsets: null,                sweepDeg: 240, chromaFloor: 0.15, multiHueMix: true  },
  spectrum:      { dimT: 0.45, midT: 0.50, hoverT: 0.25, crestT: 0.55, useSec: true,  hueOffsets: null,                sweepDeg: 360, chromaFloor: 0.16, multiHueMix: true  },
  quirky:        { dimT: 0.46, midT: 0.50, hoverT: 0.26, crestT: 0.55, useSec: true,  hueOffsets: [137, 263, 0, 58],   sweepDeg: 0,   chromaFloor: 0.15, multiHueMix: true  }
};

function isMultiStopHarmony(harmony) {
  return harmony === "mixture"
    || harmony === "prism"
    || harmony === "spectrum"
    || harmony === "complementary"
    || harmony === "split"
    || harmony === "triadic"
    || harmony === "tetradic"
    || harmony === "analogous"
    || harmony === "quirky";
}

function _interpolateWaypoints(waypoints, count, useOklch) {
  var stops = [];
  var segCount = waypoints.length - 1;
  var mixFn = useOklch ? mixOklch : mixOklab;
  for (var i = 0; i < count; i++) {
    var u = count > 1 ? i / (count - 1) : 1;
    var scaled = u * segCount;
    var seg = Math.min(segCount - 1, Math.floor(scaled));
    var frac = scaled - seg;
    stops.push(rgbToHex(mixFn(waypoints[seg], waypoints[seg + 1], frac)));
  }
  return stops;
}

function _buildStrategyWaypoints(accentRgb, secRgb, strategy, lightBg) {
  var accLch = rgbToOklch(accentRgb);
  var secLch = rgbToOklch(secRgb);
  var baseHue = accLch.C >= 0.008 ? accLch.h : (secLch.C >= 0.008 ? secLch.h : 230);
  var offsets = strategy.hueOffsets;
  var crestTarget = lightBg ? [22, 24, 32] : [255, 255, 255];
  var baseL = lightBg ? clamp(accLch.L, 0.36, 0.58) : clamp(accLch.L, 0.56, 0.78);
  var baseC = clamp(Math.max(strategy.chromaFloor, accLch.C), 0.09, 0.28);
  var waypoints = [];
  var useCustomSec = Math.abs(((secLch.h - baseHue + 540) % 360) - 180) > 20 && secLch.C > 0.04;

  for (var i = 0; i < offsets.length; i++) {
    var off = offsets[i];
    if (i === 0 && useCustomSec) {
      waypoints.push(secRgb);
    } else if (off === 0) {
      waypoints.push(accentRgb);
    } else {
      var h = ((baseHue + off) % 360 + 360) % 360;
      var lShift = lightBg ? (0.08 - i * 0.04) : (-0.08 + i * 0.055);
      var l = clamp(baseL + lShift, lightBg ? 0.24 : 0.44, lightBg ? 0.68 : 0.86);
      waypoints.push(oklchToRgb(l, baseC, h));
    }
  }
  waypoints.push(mixOklab(waypoints[waypoints.length - 1], crestTarget, 0.48));
  return waypoints;
}

function buildMultiStops(anchors, bgRgb, accentRgb, secRgb, harmony, count, lightBg, customAnchors) {
  var N = clampColorCount(count);
  var mode = HARMONY_STRATEGIES[harmony] ? harmony : "classic";
  var strategy = HARMONY_STRATEGIES[mode];

  if (N === 1) {
    return [rgbToHex(accentRgb)];
  }

  if (Array.isArray(customAnchors) && customAnchors.length >= 3) {
    var customRgb = [];
    for (var ci = 0; ci < customAnchors.length; ci++) {
      customRgb.push(parseHexRgb(normalizeHex(customAnchors[ci], "#7aa2f7")));
    }
    return _interpolateWaypoints(customRgb, N, true);
  }

  var accLch = rgbToOklch(accentRgb);
  var secLch = rgbToOklch(secRgb);
  var baseHue = accLch.C >= 0.008 ? accLch.h : (secLch.C >= 0.008 ? secLch.h : 230);

  if (strategy.sweepDeg > 0) {
    var pStops = [];
    for (var i = 0; i < N; i++) {
      var u = mode === "spectrum" ? (i / N) : (i / (N - 1));
      var hue = (baseHue + u * strategy.sweepDeg) % 360;
      var waveL = 0.04 * Math.sin(u * Math.PI * 2);
      var light = lightBg
        ? clamp(0.64 - u * 0.30 + waveL, 0.22, 0.72)
        : clamp(0.52 + u * 0.30 + waveL, 0.42, 0.88);
      var chroma = clamp(Math.max(strategy.chromaFloor, accLch.C), 0.12, 0.29);
      pStops.push(oklchToHex(light, chroma, hue));
    }
    return pStops;
  }

  if (N === 2) {
    if (mode === "dualtone") {
      return [rgbToHex(secRgb), rgbToHex(accentRgb)];
    }
    if (strategy.hueOffsets) {
      var w2 = _buildStrategyWaypoints(accentRgb, secRgb, strategy, lightBg);
      return [rgbToHex(w2[0]), rgbToHex(accentRgb)];
    }
    return [
      rgbToHex(mixOklab(anchors[0], anchors[1], 0.5)),
      rgbToHex(mixOklab(anchors[2], anchors[3], 0.5))
    ];
  }

  if (strategy.hueOffsets) {
    var waypoints = _buildStrategyWaypoints(accentRgb, secRgb, strategy, lightBg);
    return _interpolateWaypoints(waypoints, N, true);
  }

  if (N === 5 && !strategy.multiHueMix) {
    return [
      rgbToHex(anchors[0]),
      rgbToHex(anchors[1]),
      rgbToHex(anchors[2]),
      rgbToHex(anchors[3]),
      rgbToHex(anchors[4])
    ];
  }

  return _interpolateWaypoints(anchors, N, strategy.multiHueMix);
}

function generatePaletteFromColors(bgHex, accentHex, secondaryHex, harmonyMode, colorCount, customAnchors) {
  var mode = HARMONY_MODES.indexOf(harmonyMode) !== -1 ? harmonyMode : "classic";
  var strategy = HARMONY_STRATEGIES[mode] || HARMONY_STRATEGIES.classic;
  var count = clampColorCount(colorCount);
  var bgRgb = parseHexRgb(normalizeHex(bgHex, "#000000"));
  var litRgb = parseHexRgb(normalizeHex(accentHex, "#7aa2f7"));
  var secRgb = parseHexRgb(normalizeHex(secondaryHex, accentHex || "#0db9d7"));
  var lightBg = relativeLuminance(bgRgb) > 0.5;
  var crestTarget = lightBg ? [22, 24, 32] : [255, 255, 255];

  var litLch = rgbToOklch(litRgb);
  var baseHue = litLch.C >= 0.008 ? litLch.h : 230;
  if (mode === "neon") {
    litRgb = oklchToRgb(clamp(litLch.L, 0.62, 0.82), clamp(Math.max(litLch.C, 0.20), 0.16, 0.30), baseHue);
  }

  var dimRgb, midRgb, hoverRgb, crestRgb;
  if (strategy.useSec) {
    dimRgb = mode === "dualtone" ? mixOklab(bgRgb, secRgb, strategy.dimT) : secRgb;
    midRgb = strategy.midT >= 1 ? secRgb : mixOklch(secRgb, litRgb, strategy.midT);
  } else {
    dimRgb = mixOklab(bgRgb, litRgb, strategy.dimT);
    midRgb = mixOklab(bgRgb, litRgb, strategy.midT);
  }
  hoverRgb = mixOklab(litRgb, crestTarget, strategy.hoverT);
  crestRgb = mixOklab(litRgb, crestTarget, strategy.crestT);

  var anchors = [dimRgb, midRgb, litRgb, hoverRgb, crestRgb];
  var stops = buildMultiStops(anchors, bgRgb, litRgb, secRgb, mode, count, lightBg, customAnchors);
  var sLast = stops.length - 1;

  return {
    bg: rgbToHex(bgRgb),
    dim: stops[0],
    mid: stops[Math.floor(sLast * 0.25)],
    lit: stops[Math.floor(sLast * 0.5)],
    hover: stops[Math.floor(sLast * 0.75)],
    crest: stops[sLast],
    bgHex: rgbToHex(bgRgb),
    accentHex: rgbToHex(litRgb),
    secondaryHex: rgbToHex(secRgb),
    harmony: mode,
    colorCount: count,
    customAnchors: Array.isArray(customAnchors) ? customAnchors.slice(0, 6) : null,
    stops: stops
  };
}

function buildPaletteObject(spec, errorColor) {
  var bg = parseHexRgb(spec.bg || spec.bgHex || "#000000");
  var bgHexNorm = rgbToHex(bg);
  var count = clampColorCount(spec.colorCount || (Array.isArray(spec.stops) ? spec.stops.length : 5));
  var harmony = HARMONY_MODES.indexOf(spec.harmony) !== -1 ? spec.harmony : "classic";
  var stopsHex = null;

  if (Array.isArray(spec.stops) && spec.stops.length >= 1) {
    stopsHex = [];
    for (var si = 0; si < spec.stops.length && si < COLOR_COUNT_MAX; si++) {
      stopsHex.push(normalizeHex(spec.stops[si], "#7aa2f7"));
    }
    count = stopsHex.length;
  } else if (spec.bg && spec.dim && spec.mid && spec.lit && spec.hover && spec.crest && count === 5 && harmony === "classic") {
    stopsHex = [
      normalizeHex(spec.dim, "#222e52"),
      normalizeHex(spec.mid, "#4963a5"),
      normalizeHex(spec.lit, "#7aa2f7"),
      normalizeHex(spec.hover, "#a2bdfc"),
      normalizeHex(spec.crest, "#d6e2ff")
    ];
  } else {
    var gen = generatePaletteFromColors(
      spec.bgHex || bgHexNorm,
      spec.accentHex || spec.lit || "#7aa2f7",
      spec.secondaryHex || spec.mid || spec.accentHex || "#0db9d7",
      harmony,
      count,
      spec.customAnchors || null
    );
    stopsHex = gen.stops;
  }

  var err = colorObjToRgb(errorColor || "#f7768e");
  var cssList = [rgbCss(bg)];
  for (var i = 0; i < stopsHex.length; i++) {
    cssList.push(rgbCss(parseHexRgb(stopsHex[i])));
  }
  cssList.push(rgbCss(err));

  var last = Math.max(0, stopsHex.length - 1);
  var s0 = stopsHex[0] || "#7aa2f7";
  var summaryHexes = [
    bgHexNorm,
    s0,
    stopsHex[Math.floor(last * 0.25)] || s0,
    stopsHex[Math.floor(last * 0.5)] || s0,
    stopsHex[Math.floor(last * 0.75)] || s0,
    stopsHex[last] || s0
  ];

  return {
    bg: bg,
    bgCss: rgbCss(bg),
    css: cssList,
    hexes: summaryHexes,
    stops: stopsHex,
    colorCount: stopsHex.length,
    errorRole: stopsHex.length + 1,
    spec: {
      bg: summaryHexes[0],
      dim: summaryHexes[1],
      mid: summaryHexes[2],
      lit: summaryHexes[3],
      hover: summaryHexes[4],
      crest: summaryHexes[5],
      bgHex: normalizeHex(spec.bgHex || summaryHexes[0], summaryHexes[0]),
      accentHex: normalizeHex(spec.accentHex || summaryHexes[3], summaryHexes[3]),
      secondaryHex: normalizeHex(spec.secondaryHex || summaryHexes[2], summaryHexes[2]),
      harmony: harmony,
      colorCount: stopsHex.length,
      customAnchors: Array.isArray(spec.customAnchors) ? spec.customAnchors.slice(0, 6) : null,
      stops: stopsHex
    }
  };
}

function normalizeThemeSlug(themeSlug) {
  var slug = String(themeSlug || "").trim().toLowerCase();
  if (!slug) return "";
  slug = slug.replace(/[()]/g, "").replace(/[_\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  var aliases = {
    "tokyo-night": "tokyo-night",
    "tokyonight": "tokyo-night",
    "catppuccin-latte": "catppuccin-latte",
    "catppuccin": "catppuccin",
    "rose-pine": "rose-pine",
    "rosepine": "rose-pine",
    "matte-black": "matte-black",
    "matteblack": "matte-black",
    "osaka-jade": "osaka-jade",
    "osakajade": "osaka-jade",
    "flexoki-light": "flexoki-light",
    "flexokilight": "flexoki-light",
    "retro-82": "retro-82",
    "retro82": "retro-82",
    "vanta-black": "vantablack",
    "vanta": "vantablack"
  };
  return aliases[slug] || slug;
}

function paletteSpecFromThemePreset(themeSlug, bgColor, accentColor, fgColor, secondaryColor) {
  var slug = normalizeThemeSlug(themeSlug);
  var preset = THEME_PALETTES[slug] || (slug === "" ? THEME_PALETTES["omx-base"] : null);
  if (preset) {
    return {
      bg: preset.bg,
      dim: preset.dim,
      mid: preset.mid,
      lit: preset.lit,
      hover: preset.hover,
      crest: preset.crest,
      bgHex: preset.bg,
      accentHex: preset.lit,
      secondaryHex: preset.mid,
      harmony: "classic",
      colorCount: 5
    };
  }
  // Fallback for unknown/custom themes: derive from current theme colors.
  var baseBg = colorObjToRgb(bgColor);
  var lit = colorObjToRgb(accentColor);
  var fg = colorObjToRgb(fgColor);
  var sec = secondaryColor ? colorObjToRgb(secondaryColor) : mixRgb(lit, fg, 0.5);
  var bgLum = relativeLuminance(baseBg);
  var lightBg = bgLum > 0.5;
  var deepTarget = lightBg ? [228, 228, 228] : [6, 6, 10];
  var bg = mixRgb(baseBg, deepTarget, 0.35);
  var crestTarget = lightBg ? [24, 24, 30] : [255, 255, 255];
  var dim = mixRgb(bg, sec, 0.42);
  var mid = mixRgb(sec, lit, 0.45);
  var hover = mixRgb(lit, crestTarget, lightBg ? 0.22 : 0.32);
  var crest = mixRgb(mixRgb(lit, fg, 0.25), crestTarget, lightBg ? 0.45 : 0.58);
  return {
    bg: rgbToHex(bg),
    dim: rgbToHex(dim),
    mid: rgbToHex(mid),
    lit: rgbToHex(lit),
    hover: rgbToHex(hover),
    crest: rgbToHex(crest),
    bgHex: rgbToHex(bg),
    accentHex: rgbToHex(lit),
    secondaryHex: rgbToHex(sec),
    harmony: "classic",
    colorCount: 5
  };
}

function paletteSignature(palette) {
  if (!palette || !palette.spec) return "";
  var spec = palette.spec;
  return [
    palette.bgCss || "",
    (palette.stops || []).join(","),
    spec.harmony || "",
    spec.colorCount || "",
    spec.accentHex || "",
    spec.secondaryHex || "",
    spec.bgHex || ""
  ].join("|");
}

function resolvePalette(themeName, bgColor, accentColor, fgColor, errorColor, overrideSpec, secondaryColor) {
  if (overrideSpec && typeof overrideSpec === "object" && (overrideSpec.lit || overrideSpec.accentHex || Array.isArray(overrideSpec.stops))) {
    return buildPaletteObject(overrideSpec, errorColor);
  }
  var spec = paletteSpecFromThemePreset(themeName, bgColor, accentColor, fgColor, secondaryColor);
  return buildPaletteObject(spec, errorColor);
}

function safeWordmarkText(text) {
  var s = String(text || "").toUpperCase().replace(/[^A-Z0-9\-_.:/+!?*# ]+/g, "").replace(/\s+/g, " ").trim();
  if (s.length > 24) s = s.slice(0, 24).trim();
  return s || "OMARCHY";
}

function safePlainText(text, maxLen) {
  var limit = maxLen || 64;
  var s = String(text || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>]/g, "")
    .trim();
  if (s.length > limit) s = s.slice(0, limit);
  return s;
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

function sampleValueNoise(grid, x, y) {
  var ix = Math.floor(x);
  var iy = Math.floor(y);
  var fx = x - ix;
  var fy = y - iy;
  var cx0 = ix & 127;
  var cy0 = iy & 127;
  var cx1 = (cx0 + 1) & 127;
  var cy1 = (cy0 + 1) & 127;
  var sx = fx * fx * (3 - 2 * fx);
  var sy = fy * fy * (3 - 2 * fy);
  var r0 = cy0 << 7;
  var r1 = cy1 << 7;
  var v00 = grid[r0 + cx0];
  var v10 = grid[r0 + cx1];
  var v01 = grid[r1 + cx0];
  var v11 = grid[r1 + cx1];
  return (v00 + (v10 - v00) * sx) * (1 - sy) + (v01 + (v11 - v01) * sx) * sy;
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
  return buildWordmarkData("OMARCHY", hashNoise).pixels;
}

function buildWordmarkData(rawText, hashNoise) {
  var text = safeWordmarkText(rawText);
  if (text === "OMARCHY") {
    var defMask = buildWordmarkMask();
    var defRoles = buildWordmarkRowRoles();
    var defPixels = [];
    for (var r = 0; r < WORDMARK_HEIGHT; r++) {
      var rowStr = WORDMARK_ROWS[r];
      var role = defRoles[r];
      for (var c = 0; c < WORDMARK_WIDTH; c++) {
        if (rowStr.charAt(c) === "1") {
          var hv = hashNoise ? hashNoise[(r * 97 + c * 31) & 4095] : 0.5;
          defPixels.push({
            col: c,
            row: r,
            role: role,
            rowNorm: 1 - r / Math.max(1, WORDMARK_HEIGHT - 1),
            colNorm: c / Math.max(1, WORDMARK_WIDTH - 1),
            hash: hv
          });
        }
      }
    }
    return {
      text: "OMARCHY",
      width: WORDMARK_WIDTH,
      height: WORDMARK_HEIGHT,
      mask: defMask,
      pixels: defPixels
    };
  }

  var glyphs = [];
  var totalW = 0;
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    var g = PIXEL_FONT[ch] || PIXEL_FONT[" "];
    if (i > 0) totalW += 2;
    glyphs.push({ glyph: g, x: totalW, w: g[0].length });
    totalW += g[0].length;
  }
  var wmW = Math.max(1, totalW);
  var wmH = PIXEL_FONT_H;
  var mask = new Uint8Array(wmW * wmH);
  var pixels = [];

  for (var gi = 0; gi < glyphs.length; gi++) {
    var item = glyphs[gi];
    var gRows = item.glyph;
    var gx = item.x;
    for (var gr = 0; gr < wmH; gr++) {
      var gRow = gRows[gr];
      var rNorm = 1 - gr / Math.max(1, wmH - 1);
      var baseRole = gr < 2 ? 5 : (gr < 4 ? 4 : (gr < 7 ? 3 : (gr < 9 ? 2 : 1)));
      for (var gc = 0; gc < item.w; gc++) {
        if (gRow.charAt(gc) === "1") {
          var col = gx + gc;
          mask[gr * wmW + col] = 1;
          var hVal = hashNoise ? hashNoise[(gr * 97 + col * 31) & 4095] : 0.5;
          pixels.push({
            col: col,
            row: gr,
            role: baseRole,
            rowNorm: rNorm,
            colNorm: col / Math.max(1, wmW - 1),
            hash: hVal
          });
        }
      }
    }
  }

  return {
    text: text,
    width: wmW,
    height: wmH,
    mask: mask,
    pixels: pixels
  };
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
