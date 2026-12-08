/**
 * Complete CSS Color Level 4/5 Parser, Alpha Compositor, Box-Shadow Extractor,
 * and WCAG Contrast Bridge powered by @tabula-ui/tokens/contrast-engine.
 *
 * Zero silent drops: any unresolved computed color (var(...), currentcolor,
 * unknown color space, malformed syntax) returns null from parseCssColor()
 * and throws UnresolvedColorError from requireCssColor().
 */

import { contrastRatio, over } from "@tabula-ui/tokens/contrast-engine";

export class UnresolvedColorError extends Error {
  /**
   * @param {string} raw
   * @param {string} [context]
   */
  constructor(raw, context = "") {
    const suffix = context ? ` (${context})` : "";
    super(`Unresolved CSS color: ${JSON.stringify(raw)}${suffix}`);
    this.name = "UnresolvedColorError";
    this.raw = raw;
    this.context = context;
  }
}

/** @type {Record<string, string>} */
const NAMED_COLORS = {
  aliceblue: "#f0f8ff",
  antiquewhite: "#faebd7",
  aqua: "#00ffff",
  aquamarine: "#7fffd4",
  azure: "#f0ffff",
  beige: "#f5f5dc",
  bisque: "#ffe4c4",
  black: "#000000",
  blanchedalmond: "#ffebcd",
  blue: "#0000ff",
  blueviolet: "#8a2be2",
  brown: "#a52a2a",
  burlywood: "#deb887",
  cadetblue: "#5f9ea0",
  chartreuse: "#7fff00",
  chocolate: "#d2691e",
  coral: "#ff7f50",
  cornflowerblue: "#6495ed",
  cornsilk: "#fff8dc",
  crimson: "#dc143c",
  cyan: "#00ffff",
  darkblue: "#00008b",
  darkcyan: "#008b8b",
  darkgoldenrod: "#b8860b",
  darkgray: "#a9a9a9",
  darkgreen: "#006400",
  darkgrey: "#a9a9a9",
  darkkhaki: "#bdb76b",
  darkmagenta: "#8b008b",
  darkolivegreen: "#556b2f",
  darkorange: "#ff8c00",
  darkorchid: "#9932cc",
  darkred: "#8b0000",
  darksalmon: "#e9967a",
  darkseagreen: "#8fbc8f",
  darkslateblue: "#483d8b",
  darkslategray: "#2f4f4f",
  darkslategrey: "#2f4f4f",
  darkturquoise: "#00ced1",
  darkviolet: "#9400d3",
  deeppink: "#ff1493",
  deepskyblue: "#00bfff",
  dimgray: "#696969",
  dimgrey: "#696969",
  dodgerblue: "#1e90ff",
  firebrick: "#b22222",
  floralwhite: "#fffaf0",
  forestgreen: "#228b22",
  fuchsia: "#ff00ff",
  gainsboro: "#dcdcdc",
  ghostwhite: "#f8f8ff",
  gold: "#ffd700",
  goldenrod: "#daa520",
  gray: "#808080",
  green: "#008000",
  greenyellow: "#adff2f",
  grey: "#808080",
  honeydew: "#f0fff0",
  hotpink: "#ff69b4",
  indianred: "#cd5c5c",
  indigo: "#4b0082",
  ivory: "#fffff0",
  khaki: "#f0e68c",
  lavender: "#e6e6fa",
  lavenderblush: "#fff0f5",
  lawngreen: "#7cfc00",
  lemonchiffon: "#fffacd",
  lightblue: "#add8e6",
  lightcoral: "#f08080",
  lightcyan: "#e0ffff",
  lightgoldenrodyellow: "#fafad2",
  lightgray: "#d3d3d3",
  lightgreen: "#90ee90",
  lightgrey: "#d3d3d3",
  lightpink: "#ffb6c1",
  lightsalmon: "#ffa07a",
  lightseagreen: "#20b2aa",
  lightskyblue: "#87cefa",
  lightslategray: "#778899",
  lightslategrey: "#778899",
  lightsteelblue: "#b0c4de",
  lightyellow: "#ffffe0",
  lime: "#00ff00",
  limegreen: "#32cd32",
  linen: "#faf0e6",
  magenta: "#ff00ff",
  maroon: "#800000",
  mediumaquamarine: "#66cdaa",
  mediumblue: "#0000cd",
  mediumorchid: "#ba55d3",
  mediumpurple: "#9370db",
  mediumseagreen: "#3cb371",
  mediumslateblue: "#7b68ee",
  mediumspringgreen: "#00fa9a",
  mediumturquoise: "#48d1cc",
  mediumvioletred: "#c71585",
  midnightblue: "#191970",
  mintcream: "#f5fffa",
  mistyrose: "#ffe4e1",
  moccasin: "#ffe4b5",
  navajowhite: "#ffdead",
  navy: "#000080",
  oldlace: "#fdf5e6",
  olive: "#808000",
  olivedrab: "#6b8e23",
  orange: "#ffa500",
  orangered: "#ff4500",
  orchid: "#da70d6",
  palegoldenrod: "#eee8aa",
  palegreen: "#98fb98",
  paleturquoise: "#afeeee",
  palevioletred: "#db7093",
  papayawhip: "#ffefd5",
  peachpuff: "#ffdab9",
  peru: "#cd853f",
  pink: "#ffc0cb",
  plum: "#dda0dd",
  powderblue: "#b0e0e6",
  purple: "#800080",
  rebeccapurple: "#663399",
  red: "#ff0000",
  rosybrown: "#bc8f8f",
  royalblue: "#4169e1",
  saddlebrown: "#8b4513",
  salmon: "#fa8072",
  sandybrown: "#f4a460",
  seagreen: "#2e8b57",
  seashell: "#fff5ee",
  sienna: "#a0522d",
  silver: "#c0c0c0",
  skyblue: "#87ceeb",
  slateblue: "#6a5acd",
  slategray: "#708090",
  slategrey: "#708090",
  snow: "#fffafa",
  springgreen: "#00ff7f",
  steelblue: "#4682b4",
  tan: "#d2b48c",
  teal: "#008080",
  thistle: "#d8bfd8",
  tomato: "#ff6347",
  turquoise: "#40e0d0",
  violet: "#ee82ee",
  wheat: "#f5deb3",
  white: "#ffffff",
  whitesmoke: "#f5f5f5",
  yellow: "#ffff00",
  yellowgreen: "#9acd32",
};

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function clamp255(x) {
  return Math.max(0, Math.min(255, Math.round(x)));
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c) {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function byteHex(n) {
  return clamp255(n).toString(16).padStart(2, "0").toLowerCase();
}

function makeColor(r01, g01, b01, a01, raw) {
  const r = clamp255(clamp01(r01) * 255);
  const g = clamp255(clamp01(g01) * 255);
  const b = clamp255(clamp01(b01) * 255);
  const a = clamp01(Number.isFinite(a01) ? a01 : 1);
  const aByte = clamp255(a * 255);
  const hex = `#${byteHex(r)}${byteHex(g)}${byteHex(b)}`;
  const hex8 = `${hex}${byteHex(aByte)}`;
  return { r, g, b, a, r01: clamp01(r01), g01: clamp01(g01), b01: clamp01(b01), hex, hex8, raw };
}

function parseNumberOrPercent(token, percentScale = 1) {
  const t = token.trim().toLowerCase();
  if (t === "none") return 0;
  if (t.endsWith("%")) {
    const num = Number(t.slice(0, -1));
    if (!Number.isFinite(num)) return null;
    return (num / 100) * percentScale;
  }
  const num = Number(t);
  return Number.isFinite(num) ? num : null;
}

function parseAlpha(token) {
  if (token == null) return 1;
  const val = parseNumberOrPercent(token, 1);
  if (val === null) return null;
  return clamp01(val);
}

function parseAngleDeg(token) {
  const t = token.trim().toLowerCase();
  if (t === "none") return 0;
  if (t.endsWith("deg")) {
    const n = Number(t.slice(0, -3));
    return Number.isFinite(n) ? n : null;
  }
  if (t.endsWith("rad")) {
    const n = Number(t.slice(0, -3));
    return Number.isFinite(n) ? (n * 180) / Math.PI : null;
  }
  if (t.endsWith("grad")) {
    const n = Number(t.slice(0, -4));
    return Number.isFinite(n) ? n * 0.9 : null;
  }
  if (t.endsWith("turn")) {
    const n = Number(t.slice(0, -4));
    return Number.isFinite(n) ? n * 360 : null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Split a string by delimiter at parenthesis depth 0.
 * @param {string} str
 * @param {string} delim
 * @returns {string[]}
 */
export function splitTopLevel(str, delim = ",") {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth < 0) return [];
    } else if (depth === 0 && ch === delim) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (depth !== 0) return [];
  parts.push(str.slice(start).trim());
  return parts;
}

/**
 * Tokenize whitespace-separated chunks while keeping parenthesized expressions intact.
 * @param {string} str
 * @returns {string[]}
 */
function tokenizeTopLevelWhitespace(str) {
  const tokens = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") {
      depth++;
      cur += ch;
    } else if (ch === ")") {
      depth--;
      if (depth < 0) return [];
      cur += ch;
    } else if (depth === 0 && /\s/.test(ch)) {
      if (cur.length > 0) {
        tokens.push(cur);
        cur = "";
      }
    } else {
      cur += ch;
    }
  }
  if (depth !== 0) return [];
  if (cur.length > 0) tokens.push(cur);
  return tokens;
}

function oklabToLinearSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [lr, lg, lb];
}

function linearSrgbToOklab(lr, lg, lb) {
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const b = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  return [L, a, b];
}

function hslToSrgb(hDeg, s01, l01) {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const c = (1 - Math.abs(2 * l01 - 1)) * s01;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l01 - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 1) [r1, g1, b1] = [c, x, 0];
  else if (h < 2) [r1, g1, b1] = [x, c, 0];
  else if (h < 3) [r1, g1, b1] = [0, c, x];
  else if (h < 4) [r1, g1, b1] = [0, x, c];
  else if (h < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [r1 + m, g1 + m, b1 + m];
}

function interpolateHue(h1, h2, t, method = "shorter") {
  let a = ((h1 % 360) + 360) % 360;
  let b = ((h2 % 360) + 360) % 360;
  const diff = b - a;
  if (method === "shorter") {
    if (diff > 180) a += 360;
    else if (diff < -180) b += 360;
  } else if (method === "longer") {
    if (diff > 0 && diff < 180) a += 360;
    else if (diff > -180 && diff <= 0) b += 360;
  } else if (method === "increasing") {
    if (b < a) b += 360;
  } else if (method === "decreasing") {
    if (a < b) a += 360;
  }
  return (((a * (1 - t) + b * t) % 360) + 360) % 360;
}

function parseHexLiteral(str, raw) {
  const h = str.slice(1);
  if (h.length === 3 && /^[0-9a-f]{3}$/i.test(h)) {
    return makeColor(
      parseInt(h[0] + h[0], 16) / 255,
      parseInt(h[1] + h[1], 16) / 255,
      parseInt(h[2] + h[2], 16) / 255,
      1,
      raw
    );
  }
  if (h.length === 4 && /^[0-9a-f]{4}$/i.test(h)) {
    return makeColor(
      parseInt(h[0] + h[0], 16) / 255,
      parseInt(h[1] + h[1], 16) / 255,
      parseInt(h[2] + h[2], 16) / 255,
      parseInt(h[3] + h[3], 16) / 255,
      raw
    );
  }
  if (h.length === 6 && /^[0-9a-f]{6}$/i.test(h)) {
    return makeColor(
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
      1,
      raw
    );
  }
  if (h.length === 8 && /^[0-9a-f]{8}$/i.test(h)) {
    return makeColor(
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
      parseInt(h.slice(6, 8), 16) / 255,
      raw
    );
  }
  return null;
}

function parseRgbFunc(inner, raw) {
  let channels;
  let alphaToken = null;
  if (inner.includes(",")) {
    const parts = splitTopLevel(inner, ",");
    if (parts.length !== 3 && parts.length !== 4) return null;
    channels = parts.slice(0, 3);
    alphaToken = parts[3] ?? null;
  } else {
    const slashParts = splitTopLevel(inner, "/");
    if (slashParts.length > 2) return null;
    channels = slashParts[0].trim().split(/\s+/).filter(Boolean);
    if (channels.length !== 3) return null;
    alphaToken = slashParts[1]?.trim() ?? null;
  }
  const r = parseNumberOrPercent(channels[0], 255);
  const g = parseNumberOrPercent(channels[1], 255);
  const b = parseNumberOrPercent(channels[2], 255);
  const a = parseAlpha(alphaToken);
  if (r === null || g === null || b === null || a === null) return null;
  return makeColor(r / 255, g / 255, b / 255, a, raw);
}

function parseHslFunc(inner, raw) {
  let channels;
  let alphaToken = null;
  if (inner.includes(",")) {
    const parts = splitTopLevel(inner, ",");
    if (parts.length !== 3 && parts.length !== 4) return null;
    channels = parts.slice(0, 3);
    alphaToken = parts[3] ?? null;
  } else {
    const slashParts = splitTopLevel(inner, "/");
    if (slashParts.length > 2) return null;
    channels = slashParts[0].trim().split(/\s+/).filter(Boolean);
    if (channels.length !== 3) return null;
    alphaToken = slashParts[1]?.trim() ?? null;
  }
  const h = parseAngleDeg(channels[0]);
  const s = parseNumberOrPercent(channels[1], 100);
  const l = parseNumberOrPercent(channels[2], 100);
  const a = parseAlpha(alphaToken);
  if (h === null || s === null || l === null || a === null) return null;
  const [r01, g01, b01] = hslToSrgb(h, clamp01(s / 100), clamp01(l / 100));
  return makeColor(r01, g01, b01, a, raw);
}

function parseColorFunc(inner, raw) {
  const slashParts = splitTopLevel(inner, "/");
  if (slashParts.length > 2) return null;
  const tokens = slashParts[0].trim().split(/\s+/).filter(Boolean);
  if (tokens.length !== 4) return null;
  const space = tokens[0].toLowerCase();
  const c1 = parseNumberOrPercent(tokens[1], 1);
  const c2 = parseNumberOrPercent(tokens[2], 1);
  const c3 = parseNumberOrPercent(tokens[3], 1);
  const a = parseAlpha(slashParts[1]?.trim() ?? null);
  if (c1 === null || c2 === null || c3 === null || a === null) return null;

  if (space === "srgb") {
    return makeColor(c1, c2, c3, a, raw);
  }
  if (space === "srgb-linear") {
    return makeColor(linearToSrgb(c1), linearToSrgb(c2), linearToSrgb(c3), a, raw);
  }
  if (space === "display-p3") {
    const pr = srgbToLinear(c1);
    const pg = srgbToLinear(c2);
    const pb = srgbToLinear(c3);
    const lr = 1.2249401762805588 * pr - 0.2249401762805588 * pg;
    const lg = -0.0420569547096885 * pr + 1.0420569547096885 * pg;
    const lb = -0.0196375545903344 * pr - 0.0786360455506324 * pg + 1.0982736001409668 * pb;
    return makeColor(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), a, raw);
  }
  return null;
}

function parseOklabFunc(inner, raw) {
  const slashParts = splitTopLevel(inner, "/");
  if (slashParts.length > 2) return null;
  const tokens = slashParts[0].trim().split(/\s+/).filter(Boolean);
  if (tokens.length !== 3) return null;
  const L = parseNumberOrPercent(tokens[0], 1);
  const aCh = parseNumberOrPercent(tokens[1], 0.4);
  const bCh = parseNumberOrPercent(tokens[2], 0.4);
  const alpha = parseAlpha(slashParts[1]?.trim() ?? null);
  if (L === null || aCh === null || bCh === null || alpha === null) return null;
  const [lr, lg, lb] = oklabToLinearSrgb(L, aCh, bCh);
  return makeColor(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), alpha, raw);
}

function parseOklchFunc(inner, raw) {
  const slashParts = splitTopLevel(inner, "/");
  if (slashParts.length > 2) return null;
  const tokens = slashParts[0].trim().split(/\s+/).filter(Boolean);
  if (tokens.length !== 3) return null;
  const L = parseNumberOrPercent(tokens[0], 1);
  const C = parseNumberOrPercent(tokens[1], 0.4);
  const H = parseAngleDeg(tokens[2]);
  const alpha = parseAlpha(slashParts[1]?.trim() ?? null);
  if (L === null || C === null || H === null || alpha === null) return null;
  const rad = (H * Math.PI) / 180;
  const [lr, lg, lb] = oklabToLinearSrgb(L, C * Math.cos(rad), C * Math.sin(rad));
  return makeColor(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), alpha, raw);
}

function parseColorMixArg(argStr, depth) {
  const tokens = tokenizeTopLevelWhitespace(argStr.trim());
  if (tokens.length === 0 || tokens.length > 2) return null;
  let colorToken = null;
  let pctToken = null;
  if (tokens.length === 1) {
    colorToken = tokens[0];
  } else if (tokens[0].endsWith("%")) {
    pctToken = tokens[0];
    colorToken = tokens[1];
  } else if (tokens[1].endsWith("%")) {
    colorToken = tokens[0];
    pctToken = tokens[1];
  } else {
    return null;
  }
  const color = parseCssColorInternal(colorToken, depth + 1);
  if (!color) return null;
  let pct = null;
  if (pctToken !== null) {
    const n = Number(pctToken.slice(0, -1));
    if (!Number.isFinite(n) || n < 0 || n > 100) return null;
    pct = n;
  }
  return { color, pct };
}

function parseColorMixFunc(inner, raw, depth) {
  if (depth > 12) return null;
  const args = splitTopLevel(inner, ",");
  if (args.length !== 3) return null;

  const modeTokens = args[0].trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (modeTokens[0] !== "in" || modeTokens.length < 2) return null;
  const space = modeTokens[1];
  let hueMethod = "shorter";
  if (modeTokens.length >= 4 && modeTokens[3] === "hue") {
    hueMethod = modeTokens[2];
  }

  const left = parseColorMixArg(args[1], depth);
  const right = parseColorMixArg(args[2], depth);
  if (!left || !right) return null;

  let p1 = left.pct;
  let p2 = right.pct;
  if (p1 === null && p2 === null) {
    p1 = 50;
    p2 = 50;
  } else if (p1 === null) {
    p1 = 100 - p2;
  } else if (p2 === null) {
    p2 = 100 - p1;
  }
  const sum = p1 + p2;
  if (sum <= 0) return null;

  const alphaMultiplier = sum < 100 ? sum / 100 : 1;
  const w1 = p1 / sum;
  const w2 = p2 / sum;

  const c1 = left.color;
  const c2 = right.color;
  const interpAlpha = c1.a * w1 + c2.a * w2;
  const finalAlpha = clamp01(interpAlpha * alphaMultiplier);

  if (interpAlpha === 0) {
    return makeColor(0, 0, 0, 0, raw);
  }

  const mixChannel = (v1, v2) => (v1 * c1.a * w1 + v2 * c2.a * w2) / interpAlpha;

  if (space === "srgb") {
    return makeColor(
      mixChannel(c1.r01, c2.r01),
      mixChannel(c1.g01, c2.g01),
      mixChannel(c1.b01, c2.b01),
      finalAlpha,
      raw
    );
  }

  if (space === "srgb-linear") {
    const lr = mixChannel(srgbToLinear(c1.r01), srgbToLinear(c2.r01));
    const lg = mixChannel(srgbToLinear(c1.g01), srgbToLinear(c2.g01));
    const lb = mixChannel(srgbToLinear(c1.b01), srgbToLinear(c2.b01));
    return makeColor(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), finalAlpha, raw);
  }

  if (space === "oklab") {
    const [L1, a1, b1] = linearSrgbToOklab(srgbToLinear(c1.r01), srgbToLinear(c1.g01), srgbToLinear(c1.b01));
    const [L2, a2, b2] = linearSrgbToOklab(srgbToLinear(c2.r01), srgbToLinear(c2.g01), srgbToLinear(c2.b01));
    const [lr, lg, lb] = oklabToLinearSrgb(mixChannel(L1, L2), mixChannel(a1, a2), mixChannel(b1, b2));
    return makeColor(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), finalAlpha, raw);
  }

  if (space === "oklch") {
    const [L1, a1, b1] = linearSrgbToOklab(srgbToLinear(c1.r01), srgbToLinear(c1.g01), srgbToLinear(c1.b01));
    const [L2, a2, b2] = linearSrgbToOklab(srgbToLinear(c2.r01), srgbToLinear(c2.g01), srgbToLinear(c2.b01));
    const C1 = Math.hypot(a1, b1);
    const C2 = Math.hypot(a2, b2);
    const H1 = (Math.atan2(b1, a1) * 180) / Math.PI;
    const H2 = (Math.atan2(b2, a2) * 180) / Math.PI;
    const L = mixChannel(L1, L2);
    const C = mixChannel(C1, C2);
    const H = C1 < 1e-6 ? H2 : C2 < 1e-6 ? H1 : interpolateHue(H1, H2, w2, hueMethod);
    const rad = (H * Math.PI) / 180;
    const [lr, lg, lb] = oklabToLinearSrgb(L, C * Math.cos(rad), C * Math.sin(rad));
    return makeColor(linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), finalAlpha, raw);
  }

  return null;
}

function parseCssColorInternal(raw, depth = 0) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;
  const lower = s.toLowerCase();

  if (lower === "transparent") {
    return makeColor(0, 0, 0, 0, raw);
  }
  if (Object.hasOwn(NAMED_COLORS, lower)) {
    return parseHexLiteral(NAMED_COLORS[lower], raw);
  }
  if (s.startsWith("#")) {
    return parseHexLiteral(s, raw);
  }

  const openIdx = s.indexOf("(");
  if (openIdx === -1 || !s.endsWith(")")) {
    return null;
  }
  const fnName = s.slice(0, openIdx).trim().toLowerCase();
  const inner = s.slice(openIdx + 1, -1).trim();

  if (fnName === "rgb" || fnName === "rgba") return parseRgbFunc(inner, raw);
  if (fnName === "hsl" || fnName === "hsla") return parseHslFunc(inner, raw);
  if (fnName === "color") return parseColorFunc(inner, raw);
  if (fnName === "oklab") return parseOklabFunc(inner, raw);
  if (fnName === "oklch") return parseOklchFunc(inner, raw);
  if (fnName === "color-mix") return parseColorMixFunc(inner, raw, depth);

  return null;
}

/**
 * Parse any CSS Color 4/5 expression into sRGB bytes & hex.
 * Returns null if unresolved or unsupported (never silently guesses).
 * @param {string} raw
 */
export function parseCssColor(raw) {
  return parseCssColorInternal(raw, 0);
}

/**
 * Strictly parse a computed CSS color; throws UnresolvedColorError on failure.
 * @param {string} raw
 * @param {string} [context]
 */
export function requireCssColor(raw, context = "") {
  const parsed = parseCssColor(raw);
  if (!parsed) {
    throw new UnresolvedColorError(String(raw), context);
  }
  return parsed;
}

/**
 * Composite a parsed color (or CSS color string) over an opaque ground color.
 * Uses @tabula-ui/tokens/contrast-engine's `over()` so Web/DOM and Token checks agree byte-for-byte.
 * @param {ReturnType<typeof parseCssColor> | string} topInput
 * @param {ReturnType<typeof parseCssColor> | string} groundInput
 */
export function compositeOver(topInput, groundInput) {
  const top = typeof topInput === "string" ? requireCssColor(topInput, "compositeOver.top") : topInput;
  const ground = typeof groundInput === "string" ? requireCssColor(groundInput, "compositeOver.ground") : groundInput;
  if (!top) throw new UnresolvedColorError(String(topInput), "compositeOver.top");
  if (!ground) throw new UnresolvedColorError(String(groundInput), "compositeOver.ground");
  const blendedHex = over(top.hex8, ground.hex);
  return parseCssColor(blendedHex);
}

function sourceOverRgba(top, bottom) {
  const ta = clamp01(top.a);
  const ba = clamp01(bottom.a);
  const outA = ta + ba * (1 - ta);
  if (outA <= 1e-9) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: (top.r * ta + bottom.r * ba * (1 - ta)) / outA,
    g: (top.g * ta + bottom.g * ba * (1 - ta)) / outA,
    b: (top.b * ta + bottom.b * ba * (1 - ta)) / outA,
    a: outA,
  };
}

function flattenGroupLayers(layers, innerRgba, fallbackCanvas = "#ffffff") {
  const canvas = requireCssColor(fallbackCanvas, "fallbackCanvas");
  let acc = innerRgba;
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    const parsed = requireCssColor(layer.color, `layer[${i}]`);
    const groupOpacity = clamp01(
      typeof layer.opacity === "number" && Number.isFinite(layer.opacity) ? layer.opacity : 1
    );
    const layerBg = { r: parsed.r01, g: parsed.g01, b: parsed.b01, a: parsed.a };
    const inside = sourceOverRgba(acc, layerBg);
    acc = { r: inside.r, g: inside.g, b: inside.b, a: clamp01(inside.a * groupOpacity) };
  }
  const finalRgba = sourceOverRgba(acc, { r: canvas.r01, g: canvas.g01, b: canvas.b01, a: 1 });
  return makeColor(finalRgba.r, finalRgba.g, finalRgba.b, 1, fallbackCanvas);
}

/**
 * Composite a stack of CSS background layers (outermost -> innermost) over a fallback opaque page canvas,
 * honoring true CSS isolation-group `opacity` flattening for each ancestor/element layer.
 * @param {Array<{ color: string, opacity?: number }>} layers
 * @param {string} [fallbackCanvas="#ffffff"]
 */
export function compositeLayerStack(layers, fallbackCanvas = "#ffffff") {
  return flattenGroupLayers(layers, { r: 0, g: 0, b: 0, a: 0 }, fallbackCanvas);
}

/**
 * Composite BOTH foreground and background through the same CSS isolation-group opacity stack
 * (outermost -> innermost) over an opaque fallback canvas.
 *
 * Unlike naive per-layer alpha multiplication, this faithfully models CSS group flattening:
 * e.g. `#000` canvas + parent `{ background: #1e1e1e; opacity: 0.5 }` + child `{ color: #f0f0f0 }`
 * renders `bg = #0f0f0f` and `fg = #787878` (`4.34:1`, FAIL), rather than compositing
 * dimmed fg over dimmed bg (`4.89:1`, false PASS).
 *
 * @param {ReturnType<typeof parseCssColor> | string} fgInput
 * @param {Array<{ color: string, opacity?: number }>} bgLayers
 * @param {string} [fallbackCanvas="#ffffff"]
 * @param {number} [fgSelfOpacity=1]
 */
export function compositeForegroundAndBackground(
  fgInput,
  bgLayers = [],
  fallbackCanvas = "#ffffff",
  fgSelfOpacity = 1
) {
  const fgParsed =
    typeof fgInput === "string" ? requireCssColor(fgInput, "compositeForegroundAndBackground.fg") : fgInput;
  if (!fgParsed) {
    throw new UnresolvedColorError(String(fgInput), "compositeForegroundAndBackground.fg");
  }
  const selfOp = clamp01(Number.isFinite(fgSelfOpacity) ? fgSelfOpacity : 1);
  const bg = flattenGroupLayers(bgLayers, { r: 0, g: 0, b: 0, a: 0 }, fallbackCanvas);
  const fg = flattenGroupLayers(
    bgLayers,
    { r: fgParsed.r01, g: fgParsed.g01, b: fgParsed.b01, a: clamp01(fgParsed.a * selfOp) },
    fallbackCanvas
  );
  return { fg, bg };
}

/**
 * Compute WCAG 2.x contrast ratio using @tabula-ui/tokens/contrast-engine.
 * Automatically composites semi-transparent foreground over opaque background.
 * @param {ReturnType<typeof parseCssColor> | string} fgInput
 * @param {ReturnType<typeof parseCssColor> | string} bgInput
 */
export function computeContrast(fgInput, bgInput) {
  const bg = typeof bgInput === "string" ? requireCssColor(bgInput, "contrast.bg") : bgInput;
  const fg = typeof fgInput === "string" ? requireCssColor(fgInput, "contrast.fg") : fgInput;
  if (!fg) throw new UnresolvedColorError(String(fgInput), "contrast.fg");
  if (!bg) throw new UnresolvedColorError(String(bgInput), "contrast.bg");
  const effFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  return contrastRatio(effFg.hex, bg.hex);
}

const LENGTH_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|%)?$/i;

/**
 * Parse a computed CSS `box-shadow` string into structured shadow layers.
 * Handles `rgba(...)`, `color(srgb ...)`, `oklch(...)`, and nested `color-mix(...)`.
 * @param {string} boxShadowStr
 */
export function parseBoxShadowColors(boxShadowStr) {
  if (!boxShadowStr || boxShadowStr.trim().toLowerCase() === "none") {
    return [];
  }
  const rawShadows = splitTopLevel(boxShadowStr, ",");
  const results = [];
  for (const shadowStr of rawShadows) {
    const tokens = tokenizeTopLevelWhitespace(shadowStr);
    if (tokens.length === 0) continue;
    let inset = false;
    const lengths = [];
    const nonLengths = [];
    for (const tok of tokens) {
      if (tok.toLowerCase() === "inset") {
        inset = true;
      } else if (LENGTH_RE.test(tok)) {
        lengths.push(parseFloat(tok));
      } else {
        nonLengths.push(tok);
      }
    }
    const colorRaw = nonLengths.join(" ").trim();
    const color = colorRaw ? parseCssColor(colorRaw) : null;
    results.push({
      raw: shadowStr,
      inset,
      offsetX: lengths[0] ?? 0,
      offsetY: lengths[1] ?? 0,
      blur: lengths[2] ?? 0,
      spread: lengths[3] ?? 0,
      colorRaw,
      color,
    });
  }
  return results;
}
