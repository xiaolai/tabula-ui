/**
 * Reference WCAG 2.2 AA + OKLCH 12-Step Contrast Auto-Remediation Engine
 * and Hardened Display Profile v1 Schema Validator (@tabula-ui/tokens).
 *
 * Zero external dependencies — canonical reference for Web, Sidecar,
 * Swift, Kotlin, and WinUI implementations.
 */

const HEX6_RE = /^#[0-9A-Fa-f]{6}$/;
const HEX68_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;

/** Control characters (C0 + DEL) and whitespace stripped before URL denylist evaluation. */
const CONTROL_AND_SPACE_RE = /[\u0000-\u0020\u007F-\u009F]+/g;

/**
 * Hardened URL/injection denylist tested against control-char- and whitespace-stripped strings.
 * Blocks CSS url(...), protocol-relative //, and dangerous/external URI schemes.
 */
const DANGEROUS_URL_RE =
  /(?:url\(|\/\/|(?:https?|javascript|vbscript|data|blob|file|ftp):)/i;

export const DISPLAY_PROFILE_MAX_BYTES = 16 * 1024; // 16 KiB
export const DISPLAY_PROFILE_MAX_NODES = 4096;
export const MAX_DEPTH = 16;

export const FONT_SCALE_MIN = 0.85;
export const FONT_SCALE_MAX = 1.6;
export const EFFECTIVE_FONT_SCALE_MIN = 0.85;
export const EFFECTIVE_FONT_SCALE_MAX = 2.0;
export const CODE_SCALE_MIN = 0.85;
export const CODE_SCALE_MAX = 1.15;

export const GROUND_TOKENS = new Set([
  "background",
  "surface",
  "card",
  "popover",
  "composer",
  "muted",
  "accent",
  "primary",
  "destructive-fill",
  "danger-soft",
  "ok-soft",
  "warn-soft",
  "info-soft",
  "badge-ok-bg",
  "badge-warn-bg",
  "badge-danger-bg",
  "badge-info-bg",
  "badge-purple-bg",
]);

export function isValidHexColor(hex, { allowAlpha = false } = {}) {
  if (typeof hex !== "string") return false;
  return allowAlpha ? HEX68_RE.test(hex) : HEX6_RE.test(hex);
}

export function parseHex(hex) {
  if (typeof hex !== "string" || !HEX68_RE.test(hex)) {
    throw new Error(`Invalid hex color: ${String(hex)}`);
  }
  const h = hex.slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
    a: h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255,
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function srgbChannelToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgbChannel(c) {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

export function relativeLuminance(hex6) {
  if (typeof hex6 !== "string" || !HEX6_RE.test(hex6)) {
    throw new Error(`${String(hex6)} is not an opaque #rrggbb color`);
  }
  const { r, g, b } = parseHex(hex6);
  const rl = srgbChannelToLinear(r / 255);
  const gl = srgbChannelToLinear(g / 255);
  const bl = srgbChannelToLinear(b / 255);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Alpha-composite `top` (#rrggbb or #rrggbbaa) over opaque `ground` (#rrggbb). */
export function over(top, ground) {
  const t = parseHex(top);
  const g = parseHex(ground);
  if (ground.length !== 7) {
    throw new Error(`Ground must be opaque #rrggbb: ${ground}`);
  }
  if (top.length === 7) return top.toLowerCase();
  const a = t.a / 255;
  const blend = (tc, gc) =>
    Math.round(tc * a + gc * (1 - a))
      .toString(16)
      .padStart(2, "0");
  return `#${blend(t.r, g.r)}${blend(t.g, g.g)}${blend(t.b, g.b)}`;
}

// --- OKLCH conversions (Björn Ottosson exact matrices) ---

export function srgbToOklch(hex6) {
  const { r, g, b } = parseHex(hex6);
  const lr = srgbChannelToLinear(r / 255);
  const lg = srgbChannelToLinear(g / 255);
  const lb = srgbChannelToLinear(b / 255);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bOk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.hypot(a, bOk);
  let H = (Math.atan2(bOk, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

export function oklchToSrgbHex(L, C, H) {
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const bOk = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * bOk;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * bOk;
  const s_ = L - 0.0894841775 * a - 1.291485548 * bOk;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  const toByte = (lin) =>
    Math.round(linearToSrgbChannel(lin) * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toByte(lr)}${toByte(lg)}${toByte(lb)}`;
}

// --- WCAG Validation & 12-Step OKLCH Auto-Remediation ---

/**
 * Evaluate a single pair against a palette.
 * Supports opaque or #RRGGBBAA `on` tokens, and optional intermediate translucent `over` layers
 * composited over `ground` (e.g. badge-fg over composite(badge-bg, popover)).
 */
export function evaluatePairContrast(palette, pair) {
  const onHex = palette[pair.on];
  const groundHex = palette[pair.ground];
  const midHex = pair.over ? palette[pair.over] : null;

  if (!onHex || !groundHex || (pair.over && !midHex)) {
    return {
      ok: false,
      ratio: 0,
      reason: "missing_token",
      onHex,
      groundHex,
      midHex,
    };
  }

  let effectiveGround = groundHex;
  if (effectiveGround.length === 9) {
    const base = palette.background;
    if (!base || base.length !== 7) {
      return { ok: false, ratio: 0, reason: "non_opaque_ground", onHex, groundHex };
    }
    effectiveGround = over(effectiveGround, base);
  }
  if (midHex) {
    effectiveGround = over(midHex, effectiveGround);
  }
  const effectiveOn = onHex.length === 9 ? over(onHex, effectiveGround) : onHex;
  const ratio = contrastRatio(effectiveOn, effectiveGround);
  return { ok: true, ratio, effectiveOn, effectiveGround };
}

export function validatePaletteContrast(palette, contrastPairs) {
  const failures = [];
  for (const [groupName, group] of Object.entries(contrastPairs.groups)) {
    for (const pair of group.pairs) {
      const res = evaluatePairContrast(palette, pair);
      if (!res.ok) {
        failures.push({
          group: groupName,
          on: pair.on,
          over: pair.over ?? null,
          ground: pair.ground,
          ratio: 0,
          minRatio: group.minRatio,
          reason: res.reason,
        });
        continue;
      }
      if (res.ratio < group.minRatio) {
        failures.push({
          group: groupName,
          on: pair.on,
          over: pair.over ?? null,
          ground: pair.ground,
          onHex: res.effectiveOn,
          groundHex: res.effectiveGround,
          ratio: res.ratio,
          minRatio: group.minRatio,
        });
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

function searchOklchLightness(startHex, constraints, preferredDirection = null, steps = 12) {
  const { L: origL, C, H } = srgbToOklch(startHex);

  const satisfies = (hex) =>
    constraints.every((c) => contrastRatio(hex, c.groundHex) >= c.minRatio);
  if (satisfies(startHex)) return startHex;

  const avgGroundLum =
    constraints.reduce((sum, c) => sum + relativeLuminance(c.groundHex), 0) /
    Math.max(1, constraints.length);
  const dirs =
    preferredDirection === "darker"
      ? ["darker", "lighter"]
      : preferredDirection === "lighter"
        ? ["lighter", "darker"]
        : avgGroundLum > 0.35
          ? ["darker", "lighter"]
          : ["lighter", "darker"];

  const searchDir = (dir, chroma) => {
    let lo = dir === "darker" ? 0.0 : origL;
    let hi = dir === "darker" ? origL : 1.0;
    let best = null;

    const extremeL = dir === "darker" ? 0.0 : 1.0;
    const extremeHex = oklchToSrgbHex(extremeL, chroma, H);
    if (!satisfies(extremeHex)) return null;
    best = extremeHex;

    for (let i = 0; i < steps; i++) {
      const mid = (lo + hi) / 2;
      const cand = oklchToSrgbHex(mid, chroma, H);
      if (satisfies(cand)) {
        best = cand;
        if (dir === "darker") {
          lo = mid;
        } else {
          hi = mid;
        }
      } else {
        if (dir === "darker") {
          hi = mid;
        } else {
          lo = mid;
        }
      }
    }
    return best;
  };

  for (const dir of dirs) {
    const res = searchDir(dir, C);
    if (res) return res;
  }
  for (const dir of dirs) {
    const res = searchDir(dir, 0);
    if (res) return res;
  }
  return avgGroundLum > 0.35 ? "#000000" : "#FFFFFF";
}

export function remediatePaletteContrast(inputPalette, contrastPairs, options = {}) {
  const { clampSurfaceDelta = true, maxSurfaceDeltaL = 0.08, steps = 12 } = options;
  const palette = { ...inputPalette };
  const before = validatePaletteContrast(palette, contrastPairs);
  if (before.ok) {
    return { palette, adjusted: [], beforeFailures: [], afterFailures: [] };
  }

  const adjusted = [];
  const record = (token, from, to) => {
    if (from.toUpperCase() !== to.toUpperCase()) {
      palette[token] = to;
      adjusted.push({ token, from, to });
    }
  };

  if (clampSurfaceDelta && palette.background && HEX6_RE.test(palette.background)) {
    const bgOk = srgbToOklch(palette.background);
    for (const surfaceTok of ["surface", "card", "popover", "composer", "muted", "accent"]) {
      if (!palette[surfaceTok] || !HEX6_RE.test(palette[surfaceTok])) continue;
      const tokOk = srgbToOklch(palette[surfaceTok]);
      const delta = tokOk.L - bgOk.L;
      if (Math.abs(delta) > maxSurfaceDeltaL) {
        const clampedL = clamp01(bgOk.L + Math.sign(delta) * maxSurfaceDeltaL);
        record(surfaceTok, palette[surfaceTok], oklchToSrgbHex(clampedL, tokOk.C, tokOk.H));
      }
    }
  }

  const constraintsByOn = new Map();
  for (const group of Object.values(contrastPairs.groups)) {
    for (const pair of group.pairs) {
      const list = constraintsByOn.get(pair.on) ?? [];
      list.push({ ground: pair.ground, over: pair.over ?? null, minRatio: group.minRatio });
      constraintsByOn.set(pair.on, list);
    }
  }

  const priorityOrder = [
    "primary",
    "primary-busy",
    "destructive-fill",
    "ok",
    "warn",
    "info",
    "destructive",
    "danger-fg",
    "link-fg",
    "link-hover-fg",
    "ring",
    "input",
    "switch-track-off",
    "switch-track-on",
    "switch-thumb",
    "foreground",
    "muted-foreground",
    "accent-foreground",
    "primary-foreground",
    "destructive-foreground",
    "disabled-foreground",
    "badge-ok-fg",
    "badge-warn-fg",
    "badge-danger-fg",
    "badge-info-fg",
  ];

  const allTargets = [...new Set([...priorityOrder, ...constraintsByOn.keys()])];

  for (const token of allTargets) {
    const rawConstraints = constraintsByOn.get(token);
    if (!rawConstraints || !palette[token] || !HEX6_RE.test(palette[token])) continue;

    const resolved = [];
    for (const c of rawConstraints) {
      let gHex = palette[c.ground];
      if (!gHex) continue;
      if (gHex.length === 9 && palette.background && HEX6_RE.test(palette.background)) {
        gHex = over(gHex, palette.background);
      }
      if (c.over && palette[c.over]) {
        gHex = over(palette[c.over], gHex);
      }
      if (HEX6_RE.test(gHex)) {
        resolved.push({ groundHex: gHex, minRatio: c.minRatio });
      }
    }
    if (resolved.length === 0) continue;

    const next = searchOklchLightness(palette[token], resolved, null, steps);
    record(token, palette[token], next);
  }

  const after = validatePaletteContrast(palette, contrastPairs);
  return {
    palette,
    adjusted,
    beforeFailures: before.failures,
    afterFailures: after.failures,
  };
}

// --- Hardened Display Profile v1 Schema Validator (P1-14) ---

export function hasDisallowedUrl(str) {
  if (typeof str !== "string") return false;
  const normalized = str.replace(CONTROL_AND_SPACE_RE, "");
  return DANGEROUS_URL_RE.test(normalized);
}

function scanDisallowedUrls(value, errors, depth = 0, ancestors = new Set()) {
  if (depth > MAX_DEPTH) {
    errors.push(`Display profile exceeds maximum nesting depth (${MAX_DEPTH})`);
    return true;
  }
  if (typeof value === "string") {
    return hasDisallowedUrl(value);
  }
  if (value && typeof value === "object") {
    if (ancestors.has(value)) {
      errors.push("Display profile contains a circular reference");
      return true;
    }
    ancestors.add(value);
    try {
      if (Array.isArray(value)) {
        for (const item of value) {
          if (scanDisallowedUrls(item, errors, depth + 1, ancestors)) return true;
        }
        return false;
      }
      for (const [k, v] of Object.entries(value)) {
        if (hasDisallowedUrl(k) || scanDisallowedUrls(v, errors, depth + 1, ancestors)) {
          return true;
        }
      }
    } finally {
      ancestors.delete(value);
    }
  }
  return false;
}

function resolveSchemaRef(rootSchema, node) {
  if (!node || typeof node !== "object" || !node.$ref) return node;
  const ref = node.$ref;
  if (!ref.startsWith("#/")) throw new Error(`Unsupported $ref: ${ref}`);
  const parts = ref.slice(2).split("/");
  let cur = rootSchema;
  for (const part of parts) cur = cur?.[part];
  return cur;
}

function validateNode(value, rawSchema, rootSchema, ptr, errors, depth = 0, ancestors = new Set()) {
  if (depth > MAX_DEPTH) {
    errors.push(`${ptr}: exceeds maximum nesting depth (${MAX_DEPTH})`);
    return;
  }

  const schema = resolveSchemaRef(rootSchema, rawSchema);
  if (!schema || typeof schema !== "object") return;

  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${ptr}: expected const ${JSON.stringify(schema.const)}`);
    return;
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${ptr}: value ${JSON.stringify(value)} not in enum [${schema.enum.join(", ")}]`);
    return;
  }

  if (schema.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      errors.push(`${ptr}: expected object`);
      return;
    }
    if (ancestors.has(value)) {
      errors.push(`${ptr}: circular reference not allowed`);
      return;
    }
    ancestors.add(value);
    try {
      const keys = Object.keys(value);
      if (schema.required) {
        for (const req of schema.required) {
          if (!Object.hasOwn(value, req)) {
            errors.push(`${ptr}: missing required property "${req}"`);
          }
        }
      }
      if (typeof schema.maxProperties === "number" && keys.length > schema.maxProperties) {
        errors.push(`${ptr}: exceeds maxProperties ${schema.maxProperties}`);
      }
      for (const k of keys) {
        if (schema.propertyNames?.enum && !schema.propertyNames.enum.includes(k)) {
          errors.push(`${ptr}.${k}: disallowed property name`);
          continue;
        }
        if (schema.properties && Object.hasOwn(schema.properties, k)) {
          validateNode(value[k], schema.properties[k], rootSchema, `${ptr}.${k}`, errors, depth + 1, ancestors);
        } else if (schema.additionalProperties === false) {
          errors.push(`${ptr}.${k}: unknown property not allowed`);
        } else if (typeof schema.additionalProperties === "object") {
          validateNode(value[k], schema.additionalProperties, rootSchema, `${ptr}.${k}`, errors, depth + 1, ancestors);
        }
      }
    } finally {
      ancestors.delete(value);
    }
    return;
  }

  if (schema.type === "string") {
    if (typeof value !== "string") {
      errors.push(`${ptr}: expected string`);
      return;
    }
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) {
      errors.push(`${ptr}: string length ${value.length} > maxLength ${schema.maxLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${ptr}: string ${JSON.stringify(value)} fails pattern ${schema.pattern}`);
    }
    return;
  }

  if (schema.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      errors.push(`${ptr}: expected finite number`);
      return;
    }
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      errors.push(`${ptr}: ${value} < minimum ${schema.minimum}`);
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      errors.push(`${ptr}: ${value} > maximum ${schema.maximum}`);
    }
    if (typeof schema.multipleOf === "number") {
      const scaled = value / schema.multipleOf;
      if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
        errors.push(`${ptr}: ${value} is not a multipleOf ${schema.multipleOf}`);
      }
    }
    return;
  }

  if (schema.type === "boolean") {
    if (typeof value !== "boolean") {
      errors.push(`${ptr}: expected boolean`);
    }
  }
}

function measureNestingDepth(value, limit = MAX_DEPTH + 1, ancestors = new Set()) {
  if (!value || typeof value !== "object") return 0;
  if (ancestors.has(value)) return limit;
  ancestors.add(value);
  try {
    let maxChild = 0;
    const children = Array.isArray(value) ? value : Object.values(value);
    for (const child of children) {
      const d = 1 + measureNestingDepth(child, limit - 1, ancestors);
      if (d >= limit) return limit;
      if (d > maxChild) maxChild = d;
    }
    return maxChild;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * Incremental UTF-8 byte length with early exit above `limit` (zero buffer allocation).
 * Because every UTF-16 code unit encodes to >= 1 UTF-8 byte (surrogate pairs: 2 -> 4 bytes),
 * `str.length > limit` guarantees byteLength > limit in O(1).
 */
function boundedUtf8ByteLength(str, limit) {
  if (str.length > limit) return str.length;
  let total = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      total += 1;
    } else if (code < 0x800) {
      total += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        total += 4;
        i += 1;
      } else {
        total += 3;
      }
    } else {
      total += 3;
    }
    if (total > limit) return total;
  }
  return total;
}

/**
 * Exact UTF-8 byte length of a JSON-encoded string literal with early abort when > `limit`.
 */
function boundedJsonStringBytes(str, limit) {
  if (str.length + 2 > limit) return str.length + 2;
  let total = 2; // surrounding quotes
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code === 0x22 || code === 0x5c || code === 0x08 || code === 0x0c || code === 0x0a || code === 0x0d || code === 0x09) {
      total += 2;
    } else if (code < 0x20) {
      total += 6; // \u00XX
    } else if (code < 0x80) {
      total += 1;
    } else if (code < 0x800) {
      total += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < str.length) {
        const next = str.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          total += 4;
          i += 1;
        } else {
          total += 6; // lone high surrogate escaped as \uXXXX by JSON.stringify
        }
      } else {
        total += 6;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      total += 6; // lone low surrogate escaped as \uXXXX by JSON.stringify
    } else {
      total += 3;
    }
    if (total > limit) return total;
  }
  return total;
}

/**
 * Streaming/incremental JSON size + node + depth + cycle guard executed BEFORE any
 * JSON serialization, preventing OOM / CPU spikes on oversized strings, huge arrays,
 * wide objects, or exponential DAG bombs.
 */
function measureBoundedJsonValue(
  root,
  maxBytes = DISPLAY_PROFILE_MAX_BYTES,
  maxNodes = DISPLAY_PROFILE_MAX_NODES,
  maxDepth = MAX_DEPTH
) {
  let bytes = 0;
  let nodes = 0;
  const ancestors = new Set();

  const abort = (code, message) => {
    const err = new Error(message || code);
    err.guardCode = code;
    throw err;
  };

  const addBytes = (n) => {
    bytes += n;
    if (bytes > maxBytes) {
      abort("SIZE_LIMIT", `Display profile exceeds 16 KiB limit (${bytes} > ${maxBytes} bytes)`);
    }
  };

  const addNode = () => {
    nodes += 1;
    if (nodes > maxNodes) {
      abort("NODE_LIMIT", `Display profile exceeds maximum node budget (${maxNodes})`);
    }
  };

  const visit = (rawValue, depth, inArray, toJsonKey = "", alreadyResolvedToJson = false) => {
    addNode();
    let value = rawValue;
    if (!alreadyResolvedToJson && value && typeof value === "object") {
      let toJson;
      try {
        toJson = value.toJSON;
      } catch (err) {
        abort("UNSERIALIZABLE", `Unserializable input: ${err.message}`);
      }
      if (typeof toJson === "function") {
        try {
          value = toJson.call(value, toJsonKey);
        } catch (err) {
          abort("UNSERIALIZABLE", `Unserializable input: ${err.message}`);
        }
      }
    }

    if (value === null) {
      addBytes(4);
      return true;
    }
    const t = typeof value;
    if (t === "boolean") {
      addBytes(value ? 4 : 5);
      return true;
    }
    if (t === "number") {
      addBytes(Number.isFinite(value) ? String(value).length : 4);
      return true;
    }
    if (t === "string") {
      const remaining = maxBytes - bytes;
      addBytes(boundedJsonStringBytes(value, remaining));
      return true;
    }
    if (t === "bigint") {
      abort("UNSERIALIZABLE", "Unserializable input: Do not know how to serialize a BigInt");
    }
    if (t === "undefined" || t === "function" || t === "symbol") {
      if (inArray) {
        addBytes(4); // null in arrays
        return true;
      }
      return false;
    }

    // Object or Array
    if (ancestors.has(value)) {
      abort("CIRCULAR", "Unserializable input: Converting circular structure to JSON");
    }
    if (depth >= maxDepth) {
      abort("DEPTH_LIMIT", `Display profile exceeds maximum nesting depth (${maxDepth})`);
    }

    ancestors.add(value);
    try {
      if (Array.isArray(value)) {
        if (value.length > maxNodes) {
          abort("NODE_LIMIT", `Display profile exceeds maximum node budget (${maxNodes})`);
        }
        addBytes(2); // []
        for (let i = 0; i < value.length; i += 1) {
          if (i > 0) addBytes(1); // ,
          let el;
          try {
            el = value[i];
          } catch (err) {
            abort("UNSERIALIZABLE", `Unserializable input: ${err.message}`);
          }
          visit(el, depth + 1, true, String(i), false);
        }
      } else {
        addBytes(2); // {}
        let emitted = 0;
        for (const k in value) {
          if (!Object.prototype.hasOwnProperty.call(value, k)) continue;
          let propVal;
          try {
            propVal = value[k];
          } catch (err) {
            abort("UNSERIALIZABLE", `Unserializable input: ${err.message}`);
          }
          let resolvedToJson = false;
          if (propVal && typeof propVal === "object") {
            let propToJson;
            try {
              propToJson = propVal.toJSON;
            } catch (err) {
              abort("UNSERIALIZABLE", `Unserializable input: ${err.message}`);
            }
            if (typeof propToJson === "function") {
              try {
                propVal = propToJson.call(propVal, k);
                resolvedToJson = true;
              } catch (err) {
                abort("UNSERIALIZABLE", `Unserializable input: ${err.message}`);
              }
            }
          }
          const pt = typeof propVal;
          if (pt === "undefined" || pt === "function" || pt === "symbol") {
            addNode(); // still count skipped keys so 1e6 undefined keys cannot spin
            continue;
          }
          if (emitted > 0) addBytes(1); // ,
          addBytes(boundedJsonStringBytes(k, maxBytes - bytes));
          addBytes(1); // :
          visit(propVal, depth + 1, false, k, resolvedToJson);
          emitted += 1;
        }
      }
    } finally {
      ancestors.delete(value);
    }
    return true;
  };

  try {
    const emittedRoot = visit(root, 0, false);
    if (!emittedRoot) {
      return { ok: false, error: "Display profile must be a JSON object", bytes: 0 };
    }
    return { ok: true, bytes };
  } catch (err) {
    if (err && err.guardCode) {
      return {
        ok: false,
        error: err.message,
        bytes: err.guardCode === "UNSERIALIZABLE" || err.guardCode === "CIRCULAR" ? 0 : bytes,
      };
    }
    return { ok: false, error: `Unserializable input: ${err?.message ?? String(err)}`, bytes: 0 };
  }
}

export function validateDisplayProfile(input, schema) {
  const errors = [];
  let bytes;

  if (typeof input === "string") {
    bytes = boundedUtf8ByteLength(input, DISPLAY_PROFILE_MAX_BYTES);
    if (bytes > DISPLAY_PROFILE_MAX_BYTES) {
      errors.push(`Display profile exceeds 16 KiB limit (${bytes} > ${DISPLAY_PROFILE_MAX_BYTES} bytes)`);
      return { ok: false, errors, bytes };
    }
  } else {
    const measured = measureBoundedJsonValue(input, DISPLAY_PROFILE_MAX_BYTES, DISPLAY_PROFILE_MAX_NODES, MAX_DEPTH);
    if (!measured.ok) {
      errors.push(measured.error);
      return { ok: false, errors, bytes: measured.bytes };
    }
    bytes = measured.bytes;
  }

  let parsed;
  try {
    parsed = typeof input === "string" ? JSON.parse(input) : input;
  } catch (err) {
    errors.push(`Invalid JSON: ${err.message}`);
    return { ok: false, errors, bytes };
  }

  const depth = measureNestingDepth(parsed, MAX_DEPTH + 1);
  if (depth > MAX_DEPTH) {
    errors.push(`Display profile exceeds maximum nesting depth (${MAX_DEPTH})`);
    return { ok: false, errors, bytes };
  }

  const urlErrors = [];
  const foundUrl = scanDisallowedUrls(parsed, urlErrors, 0);
  if (urlErrors.length > 0) {
    errors.push(...urlErrors);
  } else if (foundUrl) {
    errors.push(
      "Display profile must not contain URLs or unsafe schemes (url(, //, http/https/data/blob/file/ftp/javascript/vbscript)"
    );
  }

  validateNode(parsed, schema, schema, "$", errors, 0);
  return { ok: errors.length === 0, errors, bytes };
}

// --- Clamped Typography Scales & Effective Font Scale Guard ---

export function clampFontScale(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 1.0;
  return Math.max(FONT_SCALE_MIN, Math.min(FONT_SCALE_MAX, value));
}

export function clampCodeScale(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0.9;
  return Math.max(CODE_SCALE_MIN, Math.min(CODE_SCALE_MAX, value));
}

export function clampEffectiveFontScale(systemFontScale, profileFontScale = 1.0) {
  const sys =
    typeof systemFontScale === "number" && Number.isFinite(systemFontScale)
      ? systemFontScale
      : 1.0;
  const prof = clampFontScale(profileFontScale);
  return Math.max(
    EFFECTIVE_FONT_SCALE_MIN,
    Math.min(EFFECTIVE_FONT_SCALE_MAX, sys * prof)
  );
}

export function isSinglePaneForced(effectiveScale) {
  return typeof effectiveScale === "number" && Number.isFinite(effectiveScale) && effectiveScale >= 1.5;
}
