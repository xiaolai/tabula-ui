/**
 * Playwright Live DOM, Contrast, axe-core WCAG 2.2 AA, Keyboard E2E,
 * Touch Target & 200% Zoom Reflow Harness (@tabula-ui/check).
 *
 * Uses @tabula-ui/tokens/contrast-engine via color-parser.mjs:
 * - Zero unresolved color drops (hard-fails on any unparsed computed CSS color)
 * - Real keyboard Tab, hover, switch toggle, invalid-field focus, and open-menu probes
 * - Zero blanket skips for .recharts-wrapper or [data-testid="ai-image"]
 * - Zero inline colorScheme overrides (verifies CSS color-scheme declaration directly)
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { relativeLuminance } from "@tabula-ui/tokens/contrast-engine";
import {
  parseCssColor,
  requireCssColor,
  compositeLayerStack,
  compositeForegroundAndBackground,
  compositeOver,
  computeContrast,
  parseBoxShadowColors,
  UnresolvedColorError,
} from "./color-parser.mjs";

export const ALL_THEMES = [
  "washi",
  "sumi",
  "nord-light",
  "nord-dark",
  "dracula-light",
  "dracula-dark",
  "gruvbox-light",
  "gruvbox-dark",
  "solarized-light",
  "solarized-dark",
];

export const DARK_THEMES = new Set([
  "sumi",
  "nord-dark",
  "dracula-dark",
  "gruvbox-dark",
  "solarized-dark",
]);

/**
 * Strictly enumerated primitive-wrapper parent slots allowed to own an inner native control.
 * Prevents arbitrary ancestor [data-slot] bypasses.
 */
export const KNOWN_PRIMITIVE_WRAPPER_SLOTS = {
  input: new Set(["input-shell", "combobox", "date-picker", "search-input"]),
  table: new Set(["table-container", "table"]),
  a: new Set(["markdown", "prose", "breadcrumb-item", "pagination-item"]),
};

export const ALL_THEMES_SET = new Set(ALL_THEMES);

/**
 * Validate requested theme names against ALL_THEMES (strict case-sensitive match).
 * @param {string[]} themes
 */
export function validateThemes(themes) {
  if (!Array.isArray(themes)) {
    throw new Error(`Invalid themes list. Allowed themes: ${ALL_THEMES.join(", ")}`);
  }
  const invalid = [];
  for (const t of themes) {
    if (typeof t !== "string" || !ALL_THEMES_SET.has(t)) {
      invalid.push(String(t));
    }
  }
  if (invalid.length > 0) {
    throw new Error(
      `Unknown theme(s): ${invalid.join(", ")}. Allowed themes: ${ALL_THEMES.join(", ")}`
    );
  }
  return themes;
}

const TOUCH_MIN_PX = 43.9; // 44px with 0.1px subpixel rounding tolerance
const OVERLAP_TOLERANCE_PX = 1.0;

/**
 * Parse viewport specification string(s) like "1440x900,375x812,320x568".
 * @param {string | string[]} spec
 */
export function parseViewports(spec = "1440x900,375x812,320x568") {
  const parts = Array.isArray(spec)
    ? spec.flatMap((s) => String(s).split(","))
    : String(spec).split(",");
  const viewports = [];
  for (const raw of parts) {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\d+)x(\d+)$/);
    if (!match) {
      throw new Error(`Invalid viewport "${raw}". Expected WIDTHxHEIGHT (e.g. 1440x900).`);
    }
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 200 || height < 200) {
      throw new Error(`Viewport "${raw}" is too small.`);
    }
    const isMobile = width <= 500;
    viewports.push({
      width,
      height,
      label: `${width}x${height}`,
      isMobile,
      hasTouch: isMobile,
    });
  }
  if (viewports.length === 0) {
    throw new Error("At least one viewport is required.");
  }
  return viewports;
}

function isLargeText(fontSizePx, fontWeight) {
  const weight = Number(fontWeight) || (String(fontWeight).toLowerCase() === "bold" ? 700 : 400);
  if (fontSizePx >= 24) return true;
  if (weight >= 700 && fontSizePx >= 18.66) return true;
  return false;
}

function defaultFallbackCanvas(theme) {
  return DARK_THEMES.has(theme) ? "#111214" : "#ffffff";
}

function colorDistanceRgb(a, b) {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

// --- Pure Evaluators (used by live Playwright harness AND unit-tested directly) ---

let cachedCanonicalSignatures;

/**
 * Load Tabula's canonical 10-mode theme palette signatures from `@tabula-ui/tokens/palettes.json`.
 * Used by default when auditing named themes via `--all-themes` / `--themes` so swapping two
 * same-polarity palettes (e.g. Washi vs Nord Light) fails `theme-palette-mismatch`.
 */
export function loadCanonicalThemeSignatures() {
  if (cachedCanonicalSignatures !== undefined) return cachedCanonicalSignatures;
  try {
    const req = createRequire(import.meta.url);
    const palettesPath = req.resolve("@tabula-ui/tokens/palettes.json");
    const data = JSON.parse(fs.readFileSync(palettesPath, "utf8"));
    const modes = data?.modes;
    if (!modes || typeof modes !== "object") {
      cachedCanonicalSignatures = null;
      return null;
    }
    const sigs = {};
    for (const mode of ALL_THEMES) {
      const m = modes[mode];
      if (!m) continue;
      sigs[mode] = {
        background: m.background,
        foreground: m.foreground,
        card: m.card,
        primary: m.primary,
        accent: m.accent,
      };
    }
    cachedCanonicalSignatures = sigs;
    return sigs;
  } catch {
    cachedCanonicalSignatures = null;
    return null;
  }
}

/**
 * Strictly require an explicit `--theme-root <selector>` to match at least 1 DOM element
 * instead of silently falling back to `<html>`.
 * @param {string | null | undefined} themeRoot
 * @param {number} matchedCount
 */
export function assertThemeRootResolved(themeRoot, matchedCount) {
  if (!themeRoot) return;
  if (!Number.isFinite(matchedCount) || matchedCount < 1) {
    throw new Error(
      `Configured --theme-root selector "${themeRoot}" matched 0 elements on the page.`
    );
  }
}

export function evaluateColorScheme(theme, computedColorScheme) {
  if (!theme || theme === "current") return [];
  const expected = DARK_THEMES.has(theme) ? "dark" : "light";
  const tokens = String(computedColorScheme ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  // Require exact single scheme token (reject ambiguous "light dark" or "normal")
  if (tokens.length !== 1 || tokens[0] !== expected) {
    return [
      {
        rule: "theme-color-scheme",
        selector: ":root",
        message: `Theme "${theme}" expected exact computed color-scheme "${expected}" without inline override, got "${computedColorScheme}".`,
      },
    ];
  }
  return [];
}

/**
 * Verify that a requested theme actually resolved its own distinct palette tokens
 * with matching light/dark canvas polarity (prevents multi-theme loops sharing 1 palette).
 * @param {string} theme
 * @param {{ background?: string, foreground?: string, primary?: string, card?: string, accent?: string }} rawSignature
 * @param {Map<string, string> | null} [seenSignatures]
 * @param {Record<string, { background?: string, foreground?: string, primary?: string, accent?: string }> | null} [expectedSignatures]
 */
export function evaluateThemePaletteSignature(
  theme,
  rawSignature,
  seenSignatures = null,
  expectedSignatures = null
) {
  if (!theme || theme === "current") return [];
  const violations = [];
  const bg = parseCssColor(rawSignature?.background ?? "");
  const fg = parseCssColor(rawSignature?.foreground ?? "");
  const card = rawSignature?.card ? parseCssColor(rawSignature.card) : null;
  const primary = rawSignature?.primary ? parseCssColor(rawSignature.primary) : null;
  const accent = rawSignature?.accent ? parseCssColor(rawSignature.accent) : null;

  if (!bg || !fg) {
    violations.push({
      rule: "theme-palette-missing",
      selector: ":root",
      message: `Theme "${theme}" failed to resolve required palette colors (background=${JSON.stringify(rawSignature?.background)}, foreground=${JSON.stringify(rawSignature?.foreground)}).`,
    });
    return violations;
  }

  const isDark = DARK_THEMES.has(theme);
  const bgLum = relativeLuminance(bg.hex);
  if (isDark && bgLum >= 0.25) {
    violations.push({
      rule: "theme-palette-polarity",
      selector: ":root",
      message: `Dark theme "${theme}" resolved to a light canvas background ${bg.hex} (luminance=${bgLum.toFixed(3)} >= 0.25).`,
    });
  } else if (!isDark && bgLum <= 0.45) {
    violations.push({
      rule: "theme-palette-polarity",
      selector: ":root",
      message: `Light theme "${theme}" resolved to a dark canvas background ${bg.hex} (luminance=${bgLum.toFixed(3)} <= 0.45).`,
    });
  }

  const expected = expectedSignatures?.[theme];
  if (expected) {
    const checks = [
      ["background", expected.background, bg],
      ["foreground", expected.foreground, fg],
      ["card", expected.card, card],
      ["primary", expected.primary, primary],
      ["accent", expected.accent, accent],
    ];
    for (const [key, expRaw, actual] of checks) {
      if (!expRaw) continue;
      const expColor = parseCssColor(expRaw);
      if (!actual || !expColor || actual.hex !== expColor.hex) {
        violations.push({
          rule: "theme-palette-mismatch",
          selector: ":root",
          message: `Theme "${theme}" expected ${key}=${expColor?.hex ?? expRaw}, got ${actual?.hex ?? "unresolved"}.`,
        });
      }
    }
  }

  const sigKey = [bg.hex, fg.hex, card?.hex ?? "", primary?.hex ?? "", accent?.hex ?? ""].join("|");
  if (seenSignatures) {
    const prevTheme = seenSignatures.get(sigKey);
    if (prevTheme && prevTheme !== theme) {
      violations.push({
        rule: "theme-palette-unchanged",
        selector: ":root",
        message: `Theme "${theme}" resolved to the exact same palette signature (${sigKey}) as "${prevTheme}"; palette tokens did not switch.`,
      });
    } else {
      seenSignatures.set(sigKey, theme);
    }
  }

  return violations;
}

/**
 * Detect nested `[data-theme]` containers inside `document.body` that override `<html>`
 * over the main audited surface during `--all-themes` / `--themes` cycling.
 * Intentional small theme-preview swatch cards (not wrapping `<main>` and holding < 50% of controls) are exempt.
 * @param {string} requestedTheme
 * @param {Array<{ selector: string, theme: string, controlShare?: number, wrapsMain?: boolean }>} nestedScopes
 */
export function evaluateNestedThemeOverride(requestedTheme, nestedScopes = []) {
  if (!requestedTheme || requestedTheme === "current") return [];
  const violations = [];
  for (const scope of nestedScopes) {
    if (!scope?.theme || scope.theme === requestedTheme) continue;
    const share = typeof scope.controlShare === "number" ? scope.controlShare : 0;
    if (scope.wrapsMain || share >= 0.5) {
      violations.push({
        rule: "nested-theme-override",
        selector: scope.selector || "[data-theme]",
        message: `Nested container "${scope.selector || "[data-theme]"}" pins data-theme="${scope.theme}" over ${Math.round(share * 100)}% of controls (wrapsMain=${Boolean(scope.wrapsMain)}) while auditing theme "${requestedTheme}"; pass --theme-root or remove pinned data-theme.`,
      });
    }
  }
  return violations;
}

export function evaluateRuntimeDataSlots(controls, minControls = 1) {
  const violations = [];
  if (controls.length < minControls) {
    violations.push({
      rule: "zero-controls-checked",
      selector: "document",
      message: `Expected at least ${minControls} visible interactive control(s), found ${controls.length}.`,
    });
    return violations;
  }

  for (const ctrl of controls) {
    if (ctrl.dataSlot) continue;
    if (ctrl.tag === "input" && ctrl.inputType === "file" && ctrl.isSrOnlyOrHidden) continue;

    const allowedParents = Object.hasOwn(KNOWN_PRIMITIVE_WRAPPER_SLOTS, ctrl.tag)
      ? KNOWN_PRIMITIVE_WRAPPER_SLOTS[ctrl.tag]
      : null;
    if (allowedParents && ctrl.parentDataSlot && allowedParents.has(ctrl.parentDataSlot)) {
      continue;
    }

    violations.push({
      rule: "missing-runtime-data-slot",
      selector: ctrl.selector,
      message: `Visible interactive control <${ctrl.tag}${ctrl.role ? ` role="${ctrl.role}"` : ""}> is missing data-slot (parentSlot=${ctrl.parentDataSlot ?? "none"}).`,
    });
  }
  return violations;
}

function findUnverifiableBackgroundImage(sample) {
  if (sample.contrastVerified) return null;
  if (sample.nonSolidBgImage && sample.nonSolidBgImage !== "none") {
    return sample.nonSolidBgImage;
  }
  const layers = sample.bgLayers ?? [];
  // Walk innermost -> outermost: an opaque solid layer completely occludes any ancestor background-image behind it
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (layer?.backgroundImage && layer.backgroundImage !== "none") {
      return layer.backgroundImage;
    }
    const parsed = layer?.color ? parseCssColor(layer.color) : null;
    const effOpacity = (parsed?.a ?? 0) * (layer?.opacity ?? 1);
    if (effOpacity >= 0.999) {
      return null;
    }
  }
  return null;
}

function resolveSampleFgSelfOpacity(sample) {
  const fillOpacity =
    typeof sample.fillOpacity === "number" && Number.isFinite(sample.fillOpacity)
      ? Math.max(0, Math.min(1, sample.fillOpacity))
      : 1;
  if (typeof sample.fgSelfOpacity === "number" && Number.isFinite(sample.fgSelfOpacity)) {
    return Math.max(0, Math.min(1, sample.fgSelfOpacity * fillOpacity));
  }
  if (typeof sample.fgOpacity === "number" && Number.isFinite(sample.fgOpacity)) {
    const layers = sample.bgLayers ?? [];
    let layerProduct = 1;
    for (const layer of layers) {
      const op = typeof layer?.opacity === "number" && Number.isFinite(layer.opacity) ? layer.opacity : 1;
      layerProduct *= Math.max(0, Math.min(1, op));
    }
    if (layerProduct >= 0.999) {
      return Math.max(0, Math.min(1, sample.fgOpacity * fillOpacity));
    }
    if (layerProduct <= 0) return 0;
    return Math.max(0, Math.min(1, (sample.fgOpacity / layerProduct) * fillOpacity));
  }
  return fillOpacity;
}

const SENSITIVE_AUTOCOMPLETE_TOKEN_RE = /^(?:cc-[a-z0-9-]+|.*password.*|one-time-code|email|tel(?:-[a-z0-9-]+)?|username)$/i;

/**
 * Strip userinfo, query strings, and fragments from a URL before emitting it in JSON reports,
 * violation messages, or snapshot filenames so signed tokens/credentials never leak into artifacts.
 * @param {string} urlStr
 */
export function sanitizeAuditUrl(urlStr) {
  const raw = String(urlStr ?? "");
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return `${parsed.origin}${parsed.pathname}`;
    }
    if (parsed.protocol === "file:") {
      return `file://${parsed.pathname}`;
    }
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}${parsed.pathname}`;
  } catch {
    return raw
      .replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@?#]+@/i, "$1")
      .replace(/[?#][\s\S]*$/, "");
  }
}

export function isSensitiveAutocompleteValue(autocompleteAttr) {
  if (!autocompleteAttr) return false;
  const tokens = String(autocompleteAttr)
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return tokens.some((tok) => SENSITIVE_AUTOCOMPLETE_TOKEN_RE.test(tok));
}

export function redactSensitiveSampleText(sample) {
  const sel = String(sample?.selector ?? "");
  const inputType = String(sample?.inputType ?? "").toLowerCase();
  const isFormValueSample = /\[value\]$/i.test(sel);
  const isSensitive =
    Boolean(sample?.isSensitive) ||
    isFormValueSample ||
    inputType === "password" ||
    inputType === "email" ||
    inputType === "tel" ||
    isSensitiveAutocompleteValue(sample?.autocomplete) ||
    /secret-input|type\s*=\s*["']?password["']?/i.test(sel);
  if (isSensitive) return "[redacted]";
  return String(sample?.text ?? "").slice(0, 40);
}

/**
 * Select representative sample points across a text node's `Range.getClientRects()` (falling back to element rect).
 * Captures start, middle, and end glyph positions for wide/multiline text instead of only the outer box center.
 * @param {Array<{ left: number, top: number, right: number, bottom: number, width: number, height: number }>} rangeRects
 * @param {{ left: number, top: number, right: number, bottom: number, width: number, height: number } | null} fallbackRect
 * @param {number} maxPoints
 */
export function selectTextSamplePoints(rangeRects = [], fallbackRect = null, maxPoints = 3) {
  const usable = (rangeRects ?? []).filter(
    (r) => r && typeof r.width === "number" && typeof r.height === "number" && r.width > 0 && r.height > 0
  );
  if (usable.length === 0) {
    if (
      fallbackRect &&
      typeof fallbackRect.width === "number" &&
      typeof fallbackRect.height === "number" &&
      fallbackRect.width > 0 &&
      fallbackRect.height > 0
    ) {
      return [
        {
          x: fallbackRect.left + fallbackRect.width / 2,
          y: fallbackRect.top + fallbackRect.height / 2,
          rect: fallbackRect,
        },
      ];
    }
    return [];
  }
  const limit = Math.max(1, maxPoints);
  if (usable.length === 1) {
    const r = usable[0];
    // For wide single-line text, sample left-quarter, center, and right-quarter so edge-overlapping decorative layers are caught
    if (r.width >= 60 && limit >= 3) {
      const cy = r.top + r.height / 2;
      return [
        { x: r.left + Math.min(12, r.width * 0.2), y: cy, rect: r },
        { x: r.left + r.width / 2, y: cy, rect: r },
        { x: r.right - Math.min(12, r.width * 0.2), y: cy, rect: r },
      ];
    }
    return [{ x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r }];
  }
  const indices = new Set([0, usable.length - 1]);
  if (limit >= 3) {
    indices.add(Math.floor((usable.length - 1) / 2));
  }
  const picked = [...indices]
    .sort((a, b) => a - b)
    .slice(0, limit);
  return picked.map((idx) => {
    const r = usable[idx];
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
  });
}

/**
 * Evaluate painted `pointer-events: none` sibling/overlay candidates overlapping a text sample center `(cx, cy)`.
 * `document.elementsFromPoint()` skips `pointer-events: none` layers, so this pure helper complements hit-testing
 * by flagging media/gradient layers as `unverifiable-backdrop-overlap` and collecting solid painted layers to composite.
 * @param {{ x: number, y: number }} point
 * @param {Array<{ tag?: string, isMedia?: boolean, hasBgImg?: boolean, bgImage?: string, bgColor?: string, bgAlpha?: number, opacity?: number, occludedByAncestor?: boolean, rect: { left: number, top: number, right: number, bottom: number } }>} candidates
 * @param {boolean} isSvgText
 */
export function resolvePointerNoneBackdropOverlap(point, candidates = [], isSvgText = false) {
  const solidLayers = [];
  for (const cand of candidates) {
    if (!cand || cand.occludedByAncestor || !cand.rect) continue;
    const { left, top, right, bottom } = cand.rect;
    if (point.x < left || point.x > right || point.y < top || point.y > bottom) continue;
    const op = typeof cand.opacity === "number" && Number.isFinite(cand.opacity) ? cand.opacity : 1;
    if (op <= 0) continue;

    const tag = String(cand.tag ?? "div").toUpperCase();
    if (cand.isMedia) {
      if (tag === "SVG" && isSvgText) continue;
      return { overlappingBackdrop: `<${tag.toLowerCase()}> (pointer-events:none)`, solidLayers: [] };
    }
    if (cand.hasBgImg && cand.bgImage && cand.bgImage !== "none") {
      return {
        overlappingBackdrop: `${tag.toLowerCase()} (pointer-events:none ${String(cand.bgImage).slice(0, 50)})`,
        solidLayers: [],
      };
    }
    const alpha = typeof cand.bgAlpha === "number" ? cand.bgAlpha : 0;
    if (alpha * op > 0 && cand.bgColor) {
      solidLayers.push({
        color: cand.bgColor,
        opacity: op,
        backgroundImage: "none",
      });
    }
  }
  return { overlappingBackdrop: null, solidLayers };
}

export function evaluateTextContrastSamples(samples, fallbackCanvas = "#ffffff") {
  const violations = [];
  for (const sample of samples) {
    const displayText = redactSensitiveSampleText(sample);
    if (!sample.contrastVerified && sample.overlappingBackdrop) {
      violations.push({
        rule: "unverifiable-backdrop-overlap",
        selector: sample.selector,
        message: `Text "${displayText}" overlaps a non-ancestor painted backdrop (${String(sample.overlappingBackdrop).slice(0, 60)}); contrast cannot be proven without data-contrast-verified="true".`,
      });
      continue;
    }
    if (!sample.contrastVerified && sample.hasTextBackgroundClip) {
      violations.push({
        rule: "unverifiable-text-contrast",
        selector: sample.selector,
        message: `Text "${displayText}" uses background-clip: text; contrast cannot be proven against a flat color without data-contrast-verified="true".`,
      });
      continue;
    }
    const siblingLayers = Array.isArray(sample.siblingBackdropLayers)
      ? sample.siblingBackdropLayers
      : [];
    if (!sample.contrastVerified && siblingLayers.length > 0) {
      const complexSibling = siblingLayers.find(
        (l) => l?.backgroundImage && l.backgroundImage !== "none"
      );
      if (complexSibling) {
        violations.push({
          rule: "unverifiable-backdrop-overlap",
          selector: sample.selector,
          message: `Text "${displayText}" overlaps a non-solid sibling backdrop (${String(complexSibling.backgroundImage).slice(0, 60)}); contrast cannot be proven without data-contrast-verified="true".`,
        });
        continue;
      }
    }
    const baseBgLayers = sample.bgLayers ?? [];
    const bgLayers =
      siblingLayers.length > 0
        ? sample.elSelfBgLayer
          ? [...baseBgLayers, ...siblingLayers, sample.elSelfBgLayer]
          : [...baseBgLayers, ...siblingLayers]
        : baseBgLayers;
    const bgImg = findUnverifiableBackgroundImage({ ...sample, bgLayers });
    if (bgImg) {
      violations.push({
        rule: "unverifiable-background-image",
        selector: sample.selector,
        message: `Text "${displayText}" sits over non-solid background-image (${String(bgImg).slice(0, 60)}); contrast cannot be proven against a flat color without data-contrast-verified="true".`,
      });
      continue;
    }
    try {
      const fgRaw = requireCssColor(sample.fgColor, `${sample.selector} color`);
      const fgSelfOpacity = resolveSampleFgSelfOpacity(sample);
      if (bgLayers.some((l) => typeof l?.opacity === "number" && l.opacity <= 0)) continue;
      if (fgRaw.a <= 0) {
        if (!sample.contrastVerified) {
          violations.push({
            rule: "unverifiable-text-contrast",
            selector: sample.selector,
            message: `Text "${displayText}" has transparent foreground (${sample.fgColor}); contrast cannot be proven without data-contrast-verified="true".`,
          });
        }
        continue;
      }
      if (fgSelfOpacity <= 0) continue;
      const { fg, bg } = compositeForegroundAndBackground(
        fgRaw,
        bgLayers,
        fallbackCanvas,
        fgSelfOpacity
      );
      const ratio = computeContrast(fg, bg);
      const minRatio = isLargeText(sample.fontSizePx ?? 14, sample.fontWeight ?? 400) ? 3.0 : 4.5;
      if (ratio < minRatio) {
        violations.push({
          rule: "text-contrast",
          selector: sample.selector,
          message: `Text "${displayText}" contrast ${ratio.toFixed(2)}:1 < ${minRatio.toFixed(1)}:1 (fg=${fg.hex}, bg=${bg.hex}).`,
          ratio: Number(ratio.toFixed(2)),
          minRatio,
        });
      }
    } catch (err) {
      if (err instanceof UnresolvedColorError) {
        violations.push({
          rule: "unresolved-color",
          selector: sample.selector,
          message: err.message,
        });
      } else {
        throw err;
      }
    }
  }
  return violations;
}

const MIN_FOCUS_BLOOM_SPREAD_PX = 1.5;
const MAX_FOCUS_BLOOM_OFFSET_PX = 0.5;
const MAX_FOCUS_BLOOM_BLUR_PX = 1.0;

function shadowSignature(sh) {
  return [
    sh.inset ? "i" : "o",
    Math.round(sh.offsetX * 10),
    Math.round(sh.offsetY * 10),
    Math.round(sh.blur * 10),
    Math.round(sh.spread * 10),
    sh.color?.hex8 ?? sh.colorRaw,
  ].join(":");
}

function isFocusBloomGeometry(sh) {
  return (
    !sh.inset &&
    Boolean(sh.color && sh.color.a > 0) &&
    Math.abs(sh.offsetX) <= MAX_FOCUS_BLOOM_OFFSET_PX &&
    Math.abs(sh.offsetY) <= MAX_FOCUS_BLOOM_OFFSET_PX &&
    sh.blur <= MAX_FOCUS_BLOOM_BLUR_PX &&
    sh.spread >= MIN_FOCUS_BLOOM_SPREAD_PX
  );
}

function diffShadows(focusedShadows, restShadows) {
  const restCounts = new Map();
  for (const sh of restShadows) {
    const sig = shadowSignature(sh);
    restCounts.set(sig, (restCounts.get(sig) ?? 0) + 1);
  }
  const added = [];
  for (const sh of focusedShadows) {
    const sig = shadowSignature(sh);
    const count = restCounts.get(sig) ?? 0;
    if (count > 0) {
      restCounts.set(sig, count - 1);
    } else {
      added.push(sh);
    }
  }
  return added;
}

export function resolveZoomConfig(options = {}, themes = ["current"]) {
  const zoomPercent =
    options.zoom !== undefined && options.zoom !== null ? Number(options.zoom) : 200;
  if (!Number.isFinite(zoomPercent) || (zoomPercent !== 0 && zoomPercent < 150)) {
    throw new Error(
      `Invalid --zoom value "${options.zoom}". Expected 0 (disabled) or >= 150 (e.g. 200).`
    );
  }
  const enabled = zoomPercent >= 150;
  const reflowPasses = [];
  if (enabled) {
    const scale = zoomPercent / 100;
    const reflowWidth = Math.round(1280 / scale);
    const reflowHeight = Math.round(900 / scale);
    reflowPasses.push({
      label: `zoom-${zoomPercent}% (${reflowWidth}x${reflowHeight})`,
      width: reflowWidth,
      height: reflowHeight,
      deviceScaleFactor: scale,
      isMobile: false,
      hasTouch: false,
    });
    // WCAG 1.4.10 desktop-input 320 CSS px reflow pass (catches desktop-only hover/fine-pointer layout failures)
    if (reflowWidth !== 320) {
      reflowPasses.push({
        label: "reflow-320px (320x568 desktop)",
        width: 320,
        height: 568,
        deviceScaleFactor: Math.max(2, scale),
        isMobile: false,
        hasTouch: false,
      });
    }
  }
  return {
    zoomPercent,
    enabled,
    themes: enabled ? [...themes] : [],
    reflowPasses,
  };
}

export function evaluateTabTraversalCoverage({
  totalTabbable = 0,
  expectedReachable = totalTabbable,
  visitedCount = 0,
  evaluatedCount = visitedCount,
  cycled = false,
  hitCap = false,
  abortedOnNulls = false,
  maxTabStops = 250,
  nullSkips = 0,
  droppedNullSteps = nullSkips,
}) {
  const violations = [];
  const targetReachable = expectedReachable ?? totalTabbable;
  if (targetReachable > 0 && visitedCount === 0) {
    violations.push({
      rule: "focus-traversal-incomplete",
      selector: "document",
      message: `Keyboard Tab traversal reached 0 of ${targetReachable} reachable tabbable controls (droppedNullSteps=${droppedNullSteps}).`,
    });
  } else if (abortedOnNulls && !cycled) {
    violations.push({
      rule: "focus-traversal-incomplete",
      selector: "document",
      message: `Keyboard Tab traversal aborted on consecutive null/zero-rect focus stops before completing focus cycle (${visitedCount}/${targetReachable} reachable tabbable controls visited, droppedNullSteps=${droppedNullSteps}).`,
    });
  } else if (hitCap && !cycled) {
    violations.push({
      rule: "focus-traversal-incomplete",
      selector: "document",
      message: `Keyboard Tab traversal hit maxTabStops (${maxTabStops}) before completing focus cycle (${visitedCount}/${targetReachable} reachable tabbable controls visited, droppedNullSteps=${droppedNullSteps}).`,
    });
  } else if (cycled && targetReachable > 0 && visitedCount < targetReachable) {
    violations.push({
      rule: "focus-traversal-incomplete",
      selector: "document",
      message: `Keyboard Tab traversal cycled prematurely (subset focus trap or unreachable controls): visited ${visitedCount} of ${targetReachable} reachable tabbable controls.`,
    });
  }
  if (visitedCount > 0 && evaluatedCount < visitedCount) {
    violations.push({
      rule: "focus-traversal-incomplete",
      selector: "document",
      message: `Keyboard Tab traversal evaluated focus indicators on only ${evaluatedCount} of ${visitedCount} visited focus stops.`,
    });
  }
  return violations;
}

export function evaluateFocusProbeSample(sample, fallbackCanvas = "#ffffff") {
  const violations = [];
  if (sample.matchesFocusVisible === false) {
    violations.push({
      rule: "focus-visible-missing",
      selector: sample.selector,
      message: `Keyboard Tab-focused control failed to match :focus-visible; cannot silently skip focus-bloom evaluation.`,
    });
  }
  try {
    const hostBg = compositeLayerStack(sample.hostBgLayers ?? [], fallbackCanvas);
    const shadows = parseBoxShadowColors(sample.boxShadow ?? "none");

    // Check for any unparseable non-empty shadow color -> hard fail!
    for (const sh of shadows) {
      if (sh.colorRaw && !sh.color) {
        throw new UnresolvedColorError(sh.colorRaw, `${sample.selector} box-shadow`);
      }
    }

    let restShadows = null;
    if (sample.restBoxShadow !== undefined) {
      restShadows = parseBoxShadowColors(sample.restBoxShadow ?? "none");
      for (const sh of restShadows) {
        if (sh.colorRaw && !sh.color) {
          throw new UnresolvedColorError(sh.colorRaw, `${sample.selector} rest box-shadow`);
        }
      }
    }

    const addedShadows = restShadows !== null ? diffShadows(shadows, restShadows) : null;
    const candidateShadows = addedShadows !== null ? addedShadows : shadows;
    const qualifyingBlooms = candidateShadows.filter(isFocusBloomGeometry);
    const anyFocusBloom = shadows.some(isFocusBloomGeometry);

    const outlineStyle = String(sample.outlineStyle ?? "none").toLowerCase();
    const outlineWidth = parseFloat(sample.outlineWidth ?? "0") || 0;
    const outlineOffset = parseFloat(sample.outlineOffset ?? "0") || 0;
    let visibleOutlineColor = null;
    if (outlineStyle !== "none" && outlineWidth > 0) {
      const parsedOutline = requireCssColor(sample.outlineColor, `${sample.selector} outline-color`);
      if (parsedOutline.a > 0) {
        visibleOutlineColor = parsedOutline;
      }
    }

    let outlineAdded = Boolean(visibleOutlineColor);
    if (sample.restOutlineStyle !== undefined) {
      const restOutlineStyle = String(sample.restOutlineStyle ?? "none").toLowerCase();
      const restOutlineWidth = parseFloat(sample.restOutlineWidth ?? "0") || 0;
      const sameOutline =
        restOutlineStyle === outlineStyle &&
        Math.abs(restOutlineWidth - outlineWidth) < 0.1 &&
        String(sample.restOutlineColor ?? "") === String(sample.outlineColor ?? "");
      outlineAdded = Boolean(visibleOutlineColor) && !sameOutline;
    }

    // Rule: Zero double outline + box-shadow bloom!
    if (anyFocusBloom && visibleOutlineColor) {
      violations.push({
        rule: "double-focus-indicator",
        selector: sample.selector,
        message: `Focused control paints BOTH outline (${outlineWidth}px ${outlineStyle} ${visibleOutlineColor.hex8}) AND box-shadow bloom (${sample.boxShadow}).`,
      });
    }

    // Rule: Zero outline-offset gap rings in standard mode!
    if (visibleOutlineColor && Math.abs(outlineOffset) > 0.01) {
      violations.push({
        rule: "focus-outline-offset",
        selector: sample.selector,
        message: `Focused control uses forbidden outline-offset (${outlineOffset}px); zero-gap focus required.`,
      });
    }

    // Rule: Focus MUST introduce a real visual change compared to rest!
    if (restShadows !== null && addedShadows.length === 0 && !outlineAdded) {
      violations.push({
        rule: "focus-no-visual-change",
        selector: sample.selector,
        message: `Focused control box-shadow/outline is identical to resting state (rest=${sample.restBoxShadow}, focus=${sample.boxShadow}); resting shadows cannot pass as keyboard focus.`,
      });
      return violations;
    }

    if (qualifyingBlooms.length === 0 && !visibleOutlineColor) {
      const hasNonQualifyingOuterShadow = candidateShadows.some(
        (sh) => !sh.inset && sh.color && sh.color.a > 0
      );
      if (hasNonQualifyingOuterShadow) {
        violations.push({
          rule: "focus-bloom-geometry",
          selector: sample.selector,
          message: `Focus box-shadow (${sample.boxShadow}) does not satisfy zero-offset >= ${MIN_FOCUS_BLOOM_SPREAD_PX}px spread focus-bloom geometry (blurred elevation shadows and 1px shadows are rejected).`,
        });
      } else {
        violations.push({
          rule: "missing-focus-indicator",
          selector: sample.selector,
          message: `Keyboard-focused control has neither a visible 2px box-shadow bloom nor a visible outline.`,
        });
      }
      return violations;
    }

    if (qualifyingBlooms.length > 0) {
      let bestRatio = 0;
      let bestHex = "";
      for (const sh of qualifyingBlooms) {
        const composited = compositeOver(sh.color, hostBg);
        const ratio = computeContrast(composited, hostBg);
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestHex = composited.hex;
        }
      }
      if (bestRatio < 3.0) {
        violations.push({
          rule: "focus-bloom-contrast",
          selector: sample.selector,
          message: `Focus box-shadow bloom contrast ${bestRatio.toFixed(2)}:1 < 3.0:1 against host background ${hostBg.hex} (composited bloom=${bestHex}, raw=${sample.boxShadow}).`,
          ratio: Number(bestRatio.toFixed(2)),
          minRatio: 3.0,
        });
      }
    } else if (visibleOutlineColor) {
      if (outlineWidth < MIN_FOCUS_BLOOM_SPREAD_PX) {
        violations.push({
          rule: "focus-bloom-geometry",
          selector: sample.selector,
          message: `Focus outline width ${outlineWidth}px < ${MIN_FOCUS_BLOOM_SPREAD_PX}px minimum.`,
        });
      }
      const composited = compositeOver(visibleOutlineColor, hostBg);
      const ratio = computeContrast(composited, hostBg);
      if (ratio < 3.0) {
        violations.push({
          rule: "focus-bloom-contrast",
          selector: sample.selector,
          message: `Focus outline contrast ${ratio.toFixed(2)}:1 < 3.0:1 against host background ${hostBg.hex} (outline=${composited.hex}).`,
          ratio: Number(ratio.toFixed(2)),
          minRatio: 3.0,
        });
      }
    }
  } catch (err) {
    if (err instanceof UnresolvedColorError) {
      violations.push({
        rule: "unresolved-color",
        selector: sample.selector,
        message: err.message,
      });
    } else {
      throw err;
    }
  }
  return violations;
}

export function evaluateHoverProbeSample(sample, fallbackCanvas = "#ffffff") {
  const violations = [];
  if (!sample.contrastVerified && sample.overlappingBackdrop) {
    violations.push({
      rule: "unverifiable-backdrop-overlap",
      selector: sample.selector,
      message: `Hovered control overlaps a non-ancestor painted backdrop (${String(sample.overlappingBackdrop).slice(0, 60)}); contrast cannot be proven without data-contrast-verified="true".`,
    });
    return violations;
  }
  const bgImg = findUnverifiableBackgroundImage(sample);
  if (bgImg) {
    violations.push({
      rule: "unverifiable-background-image",
      selector: sample.selector,
      message: `Hovered control sits over non-solid background-image (${String(bgImg).slice(0, 60)}); contrast cannot be proven without data-contrast-verified="true".`,
    });
    return violations;
  }
  try {
    const fgRaw = requireCssColor(sample.fgColor, `${sample.selector}:hover color`);
    const fgSelfOpacity = resolveSampleFgSelfOpacity(sample);
    const { fg, bg } = compositeForegroundAndBackground(
      fgRaw,
      sample.bgLayers ?? [],
      fallbackCanvas,
      fgSelfOpacity
    );
    const ratio = computeContrast(fg, bg);
    const minRatio = isLargeText(sample.fontSizePx ?? 14, sample.fontWeight ?? 400) ? 3.0 : 4.5;
    if (ratio < minRatio) {
      violations.push({
        rule: "hover-contrast",
        selector: sample.selector,
        message: `Hovered control text contrast ${ratio.toFixed(2)}:1 < ${minRatio.toFixed(1)}:1 (fg=${fg.hex}, bg=${bg.hex}).`,
        ratio: Number(ratio.toFixed(2)),
        minRatio,
      });
    }
  } catch (err) {
    if (err instanceof UnresolvedColorError) {
      violations.push({
        rule: "unresolved-color",
        selector: sample.selector,
        message: err.message,
      });
    } else {
      throw err;
    }
  }
  return violations;
}

export function evaluateSwitchProbeSample(sample, fallbackCanvas = "#ffffff") {
  const violations = [];
  if (sample.error) {
    violations.push({
      rule: "switch-probe-error",
      selector: sample.selector,
      message: `Switch probe failed on ${sample.selector}: ${sample.error}`,
    });
    return violations;
  }
  const toggleFailed =
    sample.toggled === false ||
    (sample.beforeChecked !== undefined &&
      sample.afterChecked !== undefined &&
      sample.beforeChecked === sample.afterChecked);
  if (toggleFailed) {
    violations.push({
      rule: "switch-toggle-noop",
      selector: sample.selector,
      message: `Switch failed to change checked state when clicked (before=${String(sample.beforeChecked)}, after=${String(sample.afterChecked)}).`,
    });
  }
  if (sample.restoreFailed) {
    violations.push({
      rule: "switch-probe-error",
      selector: sample.selector,
      message: `Switch ${sample.selector} failed to restore its original checked state after toggle.`,
    });
  }
  for (const state of ["off", "on"]) {
    const st = sample[state];
    if (!st) continue;
    try {
      const hostBg = compositeLayerStack(st.hostBgLayers ?? [], fallbackCanvas);
      const trackColor = requireCssColor(st.trackColor, `${sample.selector} [${state}] track`);
      const compositedTrack = compositeOver(trackColor, hostBg);
      const trackRatio = computeContrast(compositedTrack, hostBg);
      if (trackRatio < 3.0) {
        violations.push({
          rule: "switch-track-contrast",
          selector: sample.selector,
          message: `Switch [${state.toUpperCase()}] track contrast ${trackRatio.toFixed(2)}:1 < 3.0:1 against host ${hostBg.hex} (track=${compositedTrack.hex}).`,
          ratio: Number(trackRatio.toFixed(2)),
          minRatio: 3.0,
        });
      }
      if (st.thumbColor) {
        const thumbColor = requireCssColor(st.thumbColor, `${sample.selector} [${state}] thumb`);
        const compositedThumb = compositeOver(thumbColor, compositedTrack);
        const thumbRatio = computeContrast(compositedThumb, compositedTrack);
        if (thumbRatio < 3.0) {
          violations.push({
            rule: "switch-thumb-contrast",
            selector: sample.selector,
            message: `Switch [${state.toUpperCase()}] thumb contrast ${thumbRatio.toFixed(2)}:1 < 3.0:1 against track ${compositedTrack.hex} (thumb=${compositedThumb.hex}).`,
            ratio: Number(thumbRatio.toFixed(2)),
            minRatio: 3.0,
          });
        }
      }
    } catch (err) {
      if (err instanceof UnresolvedColorError) {
        violations.push({
          rule: "unresolved-color",
          selector: sample.selector,
          message: err.message,
        });
      } else {
        throw err;
      }
    }
  }
  return violations;
}

export function evaluateInvalidFocusSample(sample, fallbackCanvas = "#ffffff") {
  const violations = [];
  try {
    const restBorder = requireCssColor(sample.restBorderColor, `${sample.selector} rest border`);
    const focusBorder = requireCssColor(sample.focusBorderColor, `${sample.selector} focus border`);
    const hostBg = compositeLayerStack(sample.hostBgLayers ?? [], fallbackCanvas);
    const compRest = compositeOver(restBorder, hostBg);
    const compFocus = compositeOver(focusBorder, hostBg);

    // Verify destructive border color is preserved (not erased to neutral!)
    // Neutral colors have near-equal R/G/B; if rest border was distinct/chromatic and focus shifted far away -> FAIL
    const dist = colorDistanceRgb(compRest, compFocus);
    const focusChroma = Math.max(compFocus.r, compFocus.g, compFocus.b) - Math.min(compFocus.r, compFocus.g, compFocus.b);
    const restChroma = Math.max(compRest.r, compRest.g, compRest.b) - Math.min(compRest.r, compRest.g, compRest.b);
    if (dist > 35 || (restChroma >= 25 && focusChroma < 20)) {
      violations.push({
        rule: "invalid-focus-border",
        selector: sample.selector,
        message: `Invalid control [aria-invalid="true"] lost destructive border on focus (rest=${compRest.hex}, focus=${compFocus.hex}).`,
      });
    }

    if (sample.focusSample) {
      violations.push(...evaluateFocusProbeSample(sample.focusSample, fallbackCanvas));
    }
  } catch (err) {
    if (err instanceof UnresolvedColorError) {
      violations.push({
        rule: "unresolved-color",
        selector: sample.selector,
        message: err.message,
      });
    } else {
      throw err;
    }
  }
  return violations;
}

export function evaluateDestructiveMenuSample(sample, fallbackCanvas = "#ffffff") {
  const violations = [];
  if (!sample.contrastVerified && sample.overlappingBackdrop) {
    violations.push({
      rule: "unverifiable-backdrop-overlap",
      selector: sample.selector,
      message: `Destructive menu item overlaps a non-ancestor painted backdrop (${String(sample.overlappingBackdrop).slice(0, 60)}); contrast cannot be proven without data-contrast-verified="true".`,
    });
    return violations;
  }
  const bgImg = findUnverifiableBackgroundImage(sample);
  if (bgImg) {
    violations.push({
      rule: "unverifiable-background-image",
      selector: sample.selector,
      message: `Destructive menu item sits over non-solid background-image (${String(bgImg).slice(0, 60)}); contrast cannot be proven without data-contrast-verified="true".`,
    });
    return violations;
  }
  try {
    const fgRaw = requireCssColor(sample.fgColor, `${sample.selector} destructive menu color`);
    const fgSelfOpacity = resolveSampleFgSelfOpacity(sample);
    const { fg, bg } = compositeForegroundAndBackground(
      fgRaw,
      sample.bgLayers ?? [],
      fallbackCanvas,
      fgSelfOpacity
    );
    const ratio = computeContrast(fg, bg);
    if (ratio < 4.5) {
      violations.push({
        rule: "destructive-menu-focus-contrast",
        selector: sample.selector,
        message: `Focused destructive menu item contrast ${ratio.toFixed(2)}:1 < 4.5:1 (fg=${fg.hex}, bg=${bg.hex}).`,
        ratio: Number(ratio.toFixed(2)),
        minRatio: 4.5,
      });
    }
  } catch (err) {
    if (err instanceof UnresolvedColorError) {
      violations.push({
        rule: "unresolved-color",
        selector: sample.selector,
        message: err.message,
      });
    } else {
      throw err;
    }
  }
  return violations;
}

export function evaluateMenuProbeResults(probeRuns, fallbackCanvas = "#ffffff") {
  const violations = [];
  for (const run of probeRuns) {
    const triggerSel = run.triggerSelector ?? '[aria-haspopup="menu"]';
    if (run.truncated) {
      violations.push({
        rule: "menu-probe-incomplete",
        selector: triggerSel,
        message: run.message ?? "Menu probe coverage was truncated before checking all visible menu triggers.",
      });
    }
    if (run.error) {
      violations.push({
        rule: "menu-probe-error",
        selector: triggerSel,
        message: `Menu probe failed on ${triggerSel}: ${run.error}`,
      });
      continue;
    }
    if (run.opened === false) {
      violations.push({
        rule: "menu-probe-error",
        selector: triggerSel,
        message: `Menu trigger ${triggerSel} did not open a visible popup menu when activated.`,
      });
      continue;
    }
    for (const sample of run.destructiveSamples ?? []) {
      violations.push(...evaluateDestructiveMenuSample(sample, fallbackCanvas));
    }
  }
  return violations;
}

/**
 * Compute effective touch hit rect accounting for an interactive ::after touch-expansion pseudo-element.
 * Strictly ignores pseudo-elements with pointer-events: none, display: none, visibility: hidden, or content: none.
 * @param {{ left: number, top: number, right: number, bottom: number, width?: number, height?: number }} rect
 * @param {{ content?: string, display?: string, visibility?: string, pointerEvents?: string, width?: string | number, height?: string | number } | null} [afterStyle]
 */
export function computeTouchHitRect(rect, afterStyle = null) {
  let hitLeft = rect.left;
  let hitTop = rect.top;
  let hitRight = rect.right;
  let hitBottom = rect.bottom;
  const width = rect.width ?? rect.right - rect.left;
  const height = rect.height ?? rect.bottom - rect.top;

  if (
    afterStyle &&
    afterStyle.content &&
    afterStyle.content !== "none" &&
    afterStyle.display !== "none" &&
    afterStyle.visibility !== "hidden" &&
    afterStyle.pointerEvents !== "none"
  ) {
    const aw = parseFloat(String(afterStyle.width ?? "0")) || 0;
    const ah = parseFloat(String(afterStyle.height ?? "0")) || 0;
    if (aw > width) {
      const dx = (aw - width) / 2;
      hitLeft -= dx;
      hitRight += dx;
    }
    if (ah > height) {
      const dy = (ah - height) / 2;
      hitTop -= dy;
      hitBottom += dy;
    }
  }

  return { left: hitLeft, top: hitTop, right: hitRight, bottom: hitBottom };
}

/**
 * Select up to `limit` visible hover candidates (filtering hidden candidates BEFORE applying cap).
 * @template {{ visible?: boolean }} T
 * @param {T[]} candidates
 * @param {number} [limit=16]
 * @returns {T[]}
 */
export function selectVisibleHoverCandidates(candidates, limit = 16) {
  const out = [];
  for (const cand of candidates) {
    if (!cand?.visible) continue;
    out.push(cand);
    if (out.length >= limit) break;
  }
  return out;
}

export function evaluateTouchTargetsAndOverlap(targets) {
  const violations = [];
  for (const t of targets) {
    if (t.isInlineProseLink) continue;
    const rect = t.inViewHitRect ?? t.visibleHitRect ?? t.hitRect;
    const width = rect.right - rect.left;
    const height = rect.bottom - rect.top;
    if (width < TOUCH_MIN_PX || height < TOUCH_MIN_PX) {
      violations.push({
        rule: "touch-target-size",
        selector: t.selector,
        message: `Coarse-pointer hit target is ${width.toFixed(1)}×${height.toFixed(1)}px (< 44×44px minimum).`,
      });
    }
  }

  // Pairwise hit-rect overlap check across all controls sharing the same rendered surface
  // (catches cross-parent / separate-wrapper collisions while keeping nested parent-child & separate overlay exclusions)
  /** @type {Map<string, typeof targets>} */
  const bySurface = new Map();
  for (const t of targets) {
    if (t.isInlineProseLink) continue;
    const key = t.surfaceGroupId ?? "document";
    const list = bySurface.get(key) ?? [];
    list.push(t);
    bySurface.set(key, list);
  }

  for (const group of bySurface.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i];
        const b = group[j];
        // Skip nested parent-child controls if explicitly tagged with ancestor relation
        if (a.ancestorIds?.includes(b.id) || b.ancestorIds?.includes(a.id)) continue;
        const rectA = a.visibleHitRect ?? a.hitRect;
        const rectB = b.visibleHitRect ?? b.hitRect;
        const overlapX = Math.min(rectA.right, rectB.right) - Math.max(rectA.left, rectB.left);
        const overlapY = Math.min(rectA.bottom, rectB.bottom) - Math.max(rectA.top, rectB.top);
        if (overlapX > OVERLAP_TOLERANCE_PX && overlapY > OVERLAP_TOLERANCE_PX) {
          violations.push({
            rule: "touch-target-overlap",
            selector: `${a.selector} <> ${b.selector}`,
            message: `Adjacent touch hit rects overlap by ${overlapX.toFixed(1)}×${overlapY.toFixed(1)}px.`,
          });
        }
      }
    }
  }

  return violations;
}

export const CALENDAR_OPEN_POPUP_SELECTOR = '[data-slot="popover-content"][data-state="open"]';
export const CALENDAR_IN_OPEN_POPUP_SELECTOR =
  '[data-slot="popover-content"][data-state="open"] [data-slot="calendar"]';

/**
 * Resolve the open calendar popover element strictly from `[data-slot="popover-content"][data-state="open"] [data-slot="calendar"]`.
 * Never falls back to an unrelated `[role="grid"]`, closed popover, or non-calendar popover on the page.
 * @param {{ querySelector?: (sel: string) => any } | null | undefined} root
 */
export function resolveCalendarPopupScope(root) {
  if (!root || typeof root.querySelector !== "function") return null;
  const cal = root.querySelector(CALENDAR_IN_OPEN_POPUP_SELECTOR);
  if (!cal) return null;
  if (typeof cal.closest === "function") {
    return cal.closest(CALENDAR_OPEN_POPUP_SELECTOR) ?? null;
  }
  return null;
}

/**
 * Evaluate a coarse-pointer calendar DatePicker/DateRangePicker touch probe.
 * Surfaces click/open errors, unopened popovers, and empty target collections as explicit `calendar-probe-error` violations.
 * @param {{ triggerSelector?: string, opened?: boolean, error?: string | null, targets?: unknown[], overflow?: unknown }} probeResult
 */
export function evaluateCalendarProbeResult(probeResult) {
  const violations = [];
  const triggerSel = probeResult?.triggerSelector ?? '[data-slot="date-trigger"]';
  if (probeResult?.error) {
    violations.push({
      rule: "calendar-probe-error",
      selector: triggerSel,
      message: `Calendar touch probe failed on ${triggerSel}: ${probeResult.error}`,
    });
    return violations;
  }
  if (!probeResult?.opened) {
    violations.push({
      rule: "calendar-probe-error",
      selector: triggerSel,
      message: `Calendar popover failed to open from ${triggerSel} (expected ${CALENDAR_IN_OPEN_POPUP_SELECTOR}).`,
    });
    return violations;
  }
  const targets = probeResult?.targets ?? [];
  if (targets.length === 0) {
    violations.push({
      rule: "calendar-probe-error",
      selector: triggerSel,
      message: `Calendar popup opened from ${triggerSel} yielded 0 measurable touch targets.`,
    });
  } else {
    violations.push(...evaluateTouchTargetsAndOverlap(targets));
  }
  if (probeResult?.overflow) {
    violations.push(...evaluateOverflowAndClipping(probeResult.overflow));
  }
  return violations;
}

/**
 * WCAG 1.4.10 explicit 2D-content container exemptions (data tables, code blocks, terminals, diagrams, canvases, toolbars/tablists).
 */
export const REFLOW_EXEMPT_CONTAINER_SELECTOR = [
  '[data-reflow-exempt="true"]',
  "table",
  '[data-slot="table-container"]',
  '[data-slot="data-table"]',
  "pre",
  "code",
  '[data-slot="code-block"]',
  '[data-slot="terminal"]',
  '[data-slot="terminal-ink"]',
  '[data-slot="mermaid-diagram"]',
  '[data-slot="workflow-canvas"]',
  '[data-slot="chart"]',
  '[data-slot="sandbox"]',
  '[data-slot="web-preview"]',
  '[data-slot="markdown"]',
  '[data-slot="file-tree"]',
  '[role="tablist"]',
  '[data-slot="tabs-list"]',
  '[data-slot="breadcrumbs"]',
  '[data-slot="pagination"]',
  ".recharts-wrapper",
  "svg",
  "canvas",
].join(", ");

export function evaluateOverflowAndClipping(layoutSample) {
  const violations = [];
  if (layoutSample.scrollWidth > layoutSample.clientWidth) {
    violations.push({
      rule: "horizontal-overflow",
      selector: "document.documentElement",
      message: `Horizontal overflow detected: scrollWidth (${layoutSample.scrollWidth}px) > clientWidth (${layoutSample.clientWidth}px).`,
    });
  }
  if (
    typeof layoutSample.visibleControlsCount === "number" &&
    typeof layoutSample.minControls === "number" &&
    layoutSample.visibleControlsCount < layoutSample.minControls
  ) {
    violations.push({
      rule: "zero-controls-checked",
      selector: "document",
      message: `Zoom reflow page rendered only ${layoutSample.visibleControlsCount} visible interactive control(s) (minControls=${layoutSample.minControls}); refusing to pass blank/crashed reflow.`,
    });
  }
  for (const clipped of layoutSample.clippedControls ?? []) {
    violations.push({
      rule: "clipped-text",
      selector: clipped.selector,
      message: `Control text "${(clipped.text ?? "").slice(0, 40)}" is clipped (scroll=${clipped.scrollWidth}×${clipped.scrollHeight}px > client=${clipped.clientWidth}×${clipped.clientHeight}px).`,
    });
  }
  for (const container of layoutSample.overflowingContainers ?? []) {
    violations.push({
      rule: "inner-horizontal-overflow",
      selector: container.selector,
      message: `Non-exempt inner container ${container.selector} overflows horizontally (overflow-x: ${container.overflowX ?? "hidden"}, scrollWidth=${container.scrollWidth}px > clientWidth=${container.clientWidth}px) during reflow.`,
    });
  }
  for (const errMsg of layoutSample.pageErrors ?? []) {
    violations.push({
      rule: "page-error",
      selector: "window",
      message: `Uncaught page error during zoom reflow: ${errMsg}`,
    });
  }
  return violations;
}

/**
 * Navigate resiliently for live DOM auditing:
 * - Waits for `load` (or explicit `waitUntil`) first so SSE/WebSocket/polling routes do not hang indefinitely.
 * - Attempts a bounded `networkidle` settle window and falls back gracefully on timeout without aborting the matrix.
 * - Surfaces hard navigation errors as `{ ok: false, error }` so callers can record a violation and continue remaining cases.
 */
export async function navigateWithFallback(page, url, options = {}) {
  const waitUntil = options.waitUntil ?? "load";
  const timeout = options.navigationTimeoutMs ?? 30000;
  const networkIdleTimeoutMs = options.networkIdleTimeoutMs ?? 3000;
  const settleAfterTimeoutMs = options.settleAfterTimeoutMs ?? 250;
  const readySelector = options.readySelector ?? null;

  let response = null;
  let capturedDocResponse = null;
  let networkIdleTimedOut = false;

  // Capture the main-frame document response even if a subsequent waitUntil/networkidle timeout throws
  const onResponse = (res) => {
    try {
      const req = typeof res?.request === "function" ? res.request() : null;
      const isNav = typeof req?.isNavigationRequest === "function" ? req.isNavigationRequest() : false;
      const mainFrame = typeof page.mainFrame === "function" ? page.mainFrame() : null;
      const resFrame = typeof res?.frame === "function" ? res.frame() : null;
      if (isNav && (!mainFrame || !resFrame || resFrame === mainFrame)) {
        capturedDocResponse = res;
      } else if (!req && !capturedDocResponse && typeof res?.status === "function") {
        capturedDocResponse = res;
      }
    } catch {
      // Ignore listener inspection errors
    }
  };
  const canListen = typeof page.on === "function";
  if (canListen) {
    page.on("response", onResponse);
  }

  try {
    if (waitUntil === "networkidle") {
      // Navigate to domcontentloaded first when waitForLoadState is available so the real HTTP status (2xx/4xx/5xx)
      // is always captured before awaiting a bounded networkidle window.
      if (typeof page.waitForLoadState === "function") {
        try {
          response = await page.goto(url, { waitUntil: "domcontentloaded", timeout });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/timeout/i.test(msg)) {
            return {
              ok: false,
              response: capturedDocResponse,
              networkIdleTimedOut: false,
              error: msg,
            };
          }
          // Fall back if goto itself timed out after receiving response
          networkIdleTimedOut = true;
          response = response ?? capturedDocResponse;
          await page.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => {});
        }
        try {
          await page.waitForLoadState("networkidle", { timeout: networkIdleTimeoutMs });
        } catch {
          networkIdleTimedOut = true;
          if (typeof page.waitForTimeout === "function" && settleAfterTimeoutMs > 0) {
            await page.waitForTimeout(settleAfterTimeoutMs);
          }
        }
      } else {
        try {
          response = await page.goto(url, { waitUntil: "networkidle", timeout });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/timeout/i.test(msg)) {
            return {
              ok: false,
              response: capturedDocResponse,
              networkIdleTimedOut: false,
              error: msg,
            };
          }
          networkIdleTimedOut = true;
          response = response ?? capturedDocResponse;
          if (typeof page.waitForTimeout === "function" && settleAfterTimeoutMs > 0) {
            await page.waitForTimeout(settleAfterTimeoutMs);
          }
        }
      }
    } else {
      response = await page.goto(url, { waitUntil, timeout });
      if (typeof page.waitForLoadState === "function" && networkIdleTimeoutMs > 0) {
        try {
          await page.waitForLoadState("networkidle", { timeout: networkIdleTimeoutMs });
        } catch {
          networkIdleTimedOut = true;
          if (typeof page.waitForTimeout === "function" && settleAfterTimeoutMs > 0) {
            await page.waitForTimeout(settleAfterTimeoutMs);
          }
        }
      }
    }

    response = response ?? capturedDocResponse;

    if (readySelector && typeof page.waitForSelector === "function") {
      await page.waitForSelector(readySelector, { state: "visible", timeout: Math.min(timeout, 10000) });
    }
  } catch (err) {
    return {
      ok: false,
      response: response ?? capturedDocResponse,
      networkIdleTimedOut,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (canListen && typeof page.off === "function") {
      page.off("response", onResponse);
    }
  }

  return { ok: true, response: response ?? capturedDocResponse, networkIdleTimedOut, error: null };
}

// --- Playwright Live Browser Driver ---

async function loadPlaywright() {
  for (const pkg of ["playwright", "playwright-core"]) {
    try {
      return await import(pkg);
    } catch {
      // Try next resolution path
    }
  }
  // Fallback: resolve from the caller's working directory or explicit PLAYWRIGHT_MODULE_PATH
  const candidates = [
    process.env.PLAYWRIGHT_MODULE_PATH,
    path.join(process.cwd(), "package.json"),
  ].filter(Boolean);
  for (const base of candidates) {
    try {
      const req = createRequire(base.endsWith(".json") ? base : path.join(base, "package.json"));
      for (const pkg of ["playwright", "playwright-core"]) {
        try {
          const resolved = req.resolve(pkg);
          return await import(pathToFileURL(resolved).href);
        } catch {
          // continue
        }
      }
    } catch {
      // continue
    }
  }
  throw new Error(
    `Playwright is required for "tabula-check dom". Install it with "pnpm add -D playwright" (or run on a host with Playwright installed).`
  );
}

function resolveAxeCorePath() {
  const req = createRequire(import.meta.url);
  return req.resolve("axe-core");
}

function slugifyUrl(urlStr) {
  const sanitized = sanitizeAuditUrl(urlStr);
  return sanitized
    .replace(/^https?:\/\//i, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "page";
}

function tagViolations(list, meta) {
  return list.map((v) => ({ ...meta, ...v }));
}

async function runPageAuditPass(page, meta, opts, stats) {
  const violations = [];
  const fallbackCanvas = defaultFallbackCanvas(meta.theme);

  // 0. If an explicit --theme-root selector was configured, require it to resolve (never silently fall back to <html>)
  if (opts.themeRoot) {
    const matchedCount = await page.evaluate((sel) => document.querySelectorAll(sel).length, opts.themeRoot);
    assertThemeRootResolved(opts.themeRoot, matchedCount);
  }

  // 1. Apply theme via data-theme ONLY (never touch inline colorScheme!)
  if (meta.theme && meta.theme !== "current") {
    await page.evaluate(
      ({ mode, themeRoot }) => {
        const isDark = mode === "sumi" || mode.endsWith("-dark");
        const applyTo = (el) => {
          if (!el) return;
          el.setAttribute("data-theme", mode);
          el.classList.toggle("dark", isDark);
        };
        applyTo(document.documentElement);
        if (themeRoot) {
          applyTo(document.querySelector(themeRoot));
        }
      },
      { mode: meta.theme, themeRoot: opts.themeRoot ?? null }
    );
    // Allow async diagram re-renders and finish finite CSS color transitions deterministically
    await page.waitForTimeout(120);
    await page.evaluate(() => {
      if (typeof document.getAnimations === "function") {
        for (const anim of document.getAnimations()) {
          if (typeof CSSTransition !== "undefined" && anim instanceof CSSTransition) {
            try {
              anim.finish();
            } catch {
              // Ignore already-finished or non-finite transitions
            }
          }
        }
      }
    });
    await page.waitForTimeout(30);
  }

  // 2. Verify exact CSS color-scheme declaration, per-theme resolved palette signature,
  // and guard against nested [data-theme] containers overriding <html> over the main audited surface.
  const themeAudit = await page.evaluate((themeRoot) => {
    const targetRoot = (themeRoot ? document.querySelector(themeRoot) : null) ?? document.documentElement;
    const surfaceEl =
      (themeRoot ? document.querySelector(themeRoot) : null) ??
      document.querySelector("main") ??
      document.body;
    const rootStyle = getComputedStyle(targetRoot);
    const surfaceStyle = getComputedStyle(surfaceEl);
    const bodyStyle = getComputedStyle(document.body);
    const readVar = (st, name) => st.getPropertyValue(name).trim();

    const INTERACTIVE_SEL =
      'button, input:not([type="hidden"]), select, textarea, a[href], [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"]';
    const totalControls = Math.max(1, document.body.querySelectorAll(INTERACTIVE_SEL).length);
    const mainEl = document.querySelector("main");
    const nestedScopes = [];
    for (const el of document.body.querySelectorAll("[data-theme]")) {
      if (themeRoot && el.matches(themeRoot)) continue;
      const val = el.getAttribute("data-theme")?.trim();
      if (!val) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") continue;
      const count = el.querySelectorAll(INTERACTIVE_SEL).length;
      const wrapsMain = Boolean(mainEl && (el === mainEl || el.contains(mainEl)));
      const id = el.id ? `#${el.id}` : "";
      const slot = el.getAttribute("data-slot");
      nestedScopes.push({
        selector: `${el.tagName.toLowerCase()}${id}${slot ? `[data-slot="${slot}"]` : ""}[data-theme="${val}"]`,
        theme: val,
        controlShare: count / totalControls,
        wrapsMain,
      });
    }

    return {
      signature: {
        colorScheme: surfaceStyle.colorScheme || rootStyle.colorScheme,
        background:
          readVar(surfaceStyle, "--background") ||
          readVar(rootStyle, "--background") ||
          bodyStyle.backgroundColor,
        foreground:
          readVar(surfaceStyle, "--foreground") ||
          readVar(rootStyle, "--foreground") ||
          bodyStyle.color,
        primary: readVar(surfaceStyle, "--primary") || readVar(rootStyle, "--primary") || "",
        card: readVar(surfaceStyle, "--card") || readVar(rootStyle, "--card") || "",
        accent: readVar(surfaceStyle, "--accent") || readVar(rootStyle, "--accent") || "",
      },
      nestedScopes,
    };
  }, opts.themeRoot ?? null);

  violations.push(
    ...tagViolations(evaluateColorScheme(meta.theme, themeAudit.signature.colorScheme), meta)
  );
  violations.push(
    ...tagViolations(
      evaluateThemePaletteSignature(
        meta.theme,
        themeAudit.signature,
        opts.seenPaletteSignatures ?? null,
        opts.expectedSignatures ?? null
      ),
      meta
    )
  );
  violations.push(
    ...tagViolations(evaluateNestedThemeOverride(meta.theme, themeAudit.nestedScopes), meta)
  );

  // 3. Runtime data-slot sweep across ALL visible interactive controls
  const controls = await page.evaluate(() => {
    const SELECTOR = [
      "button",
      'input:not([type="hidden"])',
      "select",
      "textarea",
      "a[href]",
      '[role="button"]',
      '[role="link"]',
      '[role="tab"]',
      '[role="menuitem"]',
      '[role="menuitemcheckbox"]',
      '[role="menuitemradio"]',
      '[role="option"]',
      '[role="switch"]',
      '[role="slider"]',
      '[role="combobox"]',
      '[role="checkbox"]',
      '[role="radio"]',
      "table",
    ].join(", ");

    const cssPath = (el) => {
      const tag = el.tagName.toLowerCase();
      const slot = el.getAttribute("data-slot");
      const id = el.id ? `#${el.id}` : "";
      const role = el.getAttribute("role");
      return `${tag}${id}${slot ? `[data-slot="${slot}"]` : ""}${role ? `[role="${role}"]` : ""}`;
    };

    const isVisible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const out = [];
    for (const el of document.querySelectorAll(SELECTOR)) {
      if (!isVisible(el)) continue;
      const cls = typeof el.className === "string" ? el.className : "";
      const clsTokens = cls.trim() ? cls.trim().split(/\s+/) : [];
      const parentSlotEl = el.parentElement?.closest?.("[data-slot]");
      out.push({
        selector: cssPath(el),
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute("role"),
        inputType: el.getAttribute("type")?.toLowerCase() ?? null,
        dataSlot: el.getAttribute("data-slot"),
        parentDataSlot: parentSlotEl?.getAttribute("data-slot") ?? null,
        isSrOnlyOrHidden:
          el.hasAttribute("hidden") || clsTokens.includes("sr-only") || clsTokens.includes("hidden"),
      });
    }
    return out;
  });
  stats.controlsChecked += controls.length;
  violations.push(...tagViolations(evaluateRuntimeDataSlots(controls, opts.minControls), meta));

  // 4. Full-surface text & SVG contrast sweep (ZERO .recharts-wrapper / ai-image skips!)
  const textSamples = await page.evaluate(() => {
    const readOpacity = (st) => {
      const op = parseFloat(st.opacity);
      return Number.isFinite(op) ? op : 1;
    };

    const parseCssAlphaFast = (colorStr) => {
      if (!colorStr || colorStr === "transparent") return 0;
      const rgbaMatch = colorStr.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)$/i);
      if (rgbaMatch) return parseFloat(rgbaMatch[1]);
      if (/^rgb\(/i.test(colorStr)) {
        const slash = colorStr.match(/\/\s*([0-9.]+%?)\s*\)$/);
        if (slash) {
          return slash[1].endsWith("%") ? parseFloat(slash[1]) / 100 : parseFloat(slash[1]);
        }
        return 1;
      }
      const slash = colorStr.match(/\/\s*([0-9.]+%?)\s*\)$/);
      if (slash) {
        return slash[1].endsWith("%") ? parseFloat(slash[1]) / 100 : parseFloat(slash[1]);
      }
      return 1;
    };

    const isOpaqueSolidBg = (el) => {
      const st = getComputedStyle(el);
      if (st.backgroundImage && st.backgroundImage !== "none") return false;
      const a = parseCssAlphaFast(st.backgroundColor);
      return a * readOpacity(st) >= 0.999;
    };

    const computeCumulativeOpacity = (node) => {
      let acc = 1;
      let cur = node;
      while (cur && cur.nodeType === 1) {
        acc *= readOpacity(getComputedStyle(cur));
        if (acc <= 0) return 0;
        cur = cur.parentElement;
      }
      return acc;
    };

    // Pre-collect painted `pointer-events: none` decorative siblings/overlays skipped by elementsFromPoint()
    const pointerNonePainted = [];
    for (const candidate of document.body.querySelectorAll("*")) {
      const cst = getComputedStyle(candidate);
      if (cst.pointerEvents !== "none") continue;
      if (cst.display === "none" || cst.visibility === "hidden" || readOpacity(cst) <= 0) continue;
      const cumOp = computeCumulativeOpacity(candidate);
      if (cumOp <= 0) continue;
      const cTag = candidate.tagName.toUpperCase();
      const isMedia =
        cTag === "IMG" || cTag === "VIDEO" || cTag === "CANVAS" || cTag === "PICTURE" || cTag === "SVG";
      const hasBgImg = Boolean(cst.backgroundImage && cst.backgroundImage !== "none");
      const bgAlpha = parseCssAlphaFast(cst.backgroundColor);
      if (!isMedia && !hasBgImg && bgAlpha * cumOp <= 0) continue;
      const cRect = candidate.getBoundingClientRect();
      if (cRect.width <= 0 || cRect.height <= 0) continue;
      const zParsed = Number.parseInt(cst.zIndex, 10);
      pointerNonePainted.push({
        el: candidate,
        tag: cTag,
        isMedia,
        hasBgImg,
        bgImage: cst.backgroundImage,
        bgColor: cst.backgroundColor,
        bgAlpha,
        opacity: cumOp,
        zIndex: Number.isFinite(zParsed) ? zParsed : 0,
      });
    }

    const inspectBackdropAtPoint = (el, cx, cy, isSvgText) => {
      if (cx < 0 || cy < 0 || cx >= window.innerWidth || cy >= window.innerHeight) {
        return { overlappingBackdrop: null, effectiveBgLayers: null };
      }
      if (typeof document.elementsFromPoint !== "function") {
        return { overlappingBackdrop: null, effectiveBgLayers: null };
      }

      const hitList = document.elementsFromPoint(cx, cy);
      let startIdx = -1;
      for (let i = 0; i < hitList.length; i++) {
        if (hitList[i] === el || el.contains(hitList[i])) {
          startIdx = i + 1;
          break;
        }
      }
      if (startIdx === -1) {
        if (getComputedStyle(el).pointerEvents === "none") {
          startIdx = 0;
        } else {
          return { overlappingBackdrop: null, effectiveBgLayers: null };
        }
      }

      const paintStack = [];
      let sawPaintedSibling = false;
      for (let i = startIdx; i < hitList.length; i++) {
        const node = hitList[i];
        if (!node || node.nodeType !== 1) continue;
        if (el.contains(node)) continue;
        const nst = getComputedStyle(node);
        if (nst.display === "none" || nst.visibility === "hidden" || readOpacity(nst) <= 0) continue;

        if (node.contains(el)) {
          paintStack.unshift({
            color: nst.backgroundColor,
            opacity: readOpacity(nst),
            backgroundImage: nst.backgroundImage,
          });
          if (isOpaqueSolidBg(node)) break;
          continue;
        }

        // Non-ancestor, non-descendant element painted behind el at (cx, cy)
        const sibOp = computeCumulativeOpacity(node);
        if (sibOp <= 0) continue;

        const tag = node.tagName.toUpperCase();
        if (tag === "IMG" || tag === "VIDEO" || tag === "CANVAS" || tag === "PICTURE") {
          return { overlappingBackdrop: `<${tag.toLowerCase()}>`, effectiveBgLayers: null };
        }
        if (tag === "SVG" && !isSvgText) {
          return { overlappingBackdrop: "<svg>", effectiveBgLayers: null };
        }
        if (nst.backgroundImage && nst.backgroundImage !== "none") {
          return {
            overlappingBackdrop: `${tag.toLowerCase()} (${nst.backgroundImage.slice(0, 60)})`,
            effectiveBgLayers: null,
          };
        }

        const bgAlpha = parseCssAlphaFast(nst.backgroundColor);
        if (bgAlpha * sibOp > 0) {
          sawPaintedSibling = true;
          paintStack.unshift({
            color: nst.backgroundColor,
            opacity: sibOp,
            backgroundImage: "none",
          });
          if (bgAlpha * sibOp >= 0.999) break;
        }
      }

      // Also check painted `pointer-events: none` siblings/overlays that elementsFromPoint() skipped
      const pointerNoneSolidLayers = [];
      if (pointerNonePainted.length > 0) {
        let opaqueAnc = null;
        let ancCur = el.parentElement;
        while (ancCur && ancCur.nodeType === 1) {
          if (isOpaqueSolidBg(ancCur)) {
            opaqueAnc = ancCur;
            break;
          }
          ancCur = ancCur.parentElement;
        }
        const opaqueAncZ = opaqueAnc
          ? Number.parseInt(getComputedStyle(opaqueAnc).zIndex, 10) || 0
          : 0;
        for (const cand of pointerNonePainted) {
          if (cand.el === el || el.contains(cand.el) || cand.el.contains(el)) continue;
          const cr = cand.el.getBoundingClientRect();
          if (cx < cr.left || cx > cr.right || cy < cr.top || cy > cr.bottom) continue;
          if (opaqueAnc && !opaqueAnc.contains(cand.el)) {
            const behindOpaqueAnc =
              cand.zIndex <= opaqueAncZ &&
              Boolean(cand.el.compareDocumentPosition(opaqueAnc) & Node.DOCUMENT_POSITION_FOLLOWING);
            if (behindOpaqueAnc) continue;
          }
          if (cand.isMedia) {
            if (cand.tag === "SVG" && isSvgText) continue;
            return {
              overlappingBackdrop: `<${cand.tag.toLowerCase()}> (pointer-events:none)`,
              effectiveBgLayers: null,
            };
          }
          if (cand.hasBgImg && cand.bgImage && cand.bgImage !== "none") {
            return {
              overlappingBackdrop: `${cand.tag.toLowerCase()} (pointer-events:none ${cand.bgImage.slice(0, 50)})`,
              effectiveBgLayers: null,
            };
          }
          if (cand.bgAlpha * cand.opacity > 0) {
            pointerNoneSolidLayers.push({
              color: cand.bgColor,
              opacity: cand.opacity,
              backgroundImage: "none",
            });
          }
        }
      }

      if (sawPaintedSibling || pointerNoneSolidLayers.length > 0) {
        const mergedStack = sawPaintedSibling ? [...paintStack] : getLayers(el, false);
        for (const sl of pointerNoneSolidLayers) {
          mergedStack.push(sl);
        }
        if (!isSvgText) {
          const elSt = getComputedStyle(el);
          mergedStack.push({
            color: elSt.backgroundColor,
            opacity: readOpacity(elSt),
            backgroundImage: elSt.backgroundImage,
          });
        }
        return { overlappingBackdrop: null, effectiveBgLayers: mergedStack };
      }
      return { overlappingBackdrop: null, effectiveBgLayers: null };
    };

    const getSamplePointsForText = (el, fallbackRect, isSvgText, textNode) => {
      let rangeRects = [];
      if (textNode && !isSvgText && typeof document.createRange === "function") {
        try {
          const range = document.createRange();
          range.selectNodeContents(textNode);
          rangeRects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        } catch {
          rangeRects = [];
        }
      }
      if (rangeRects.length === 0) {
        return [
          {
            x: fallbackRect.left + fallbackRect.width / 2,
            y: fallbackRect.top + fallbackRect.height / 2,
          },
        ];
      }
      if (rangeRects.length === 1) {
        const r = rangeRects[0];
        if (r.width >= 60) {
          const cy = r.top + r.height / 2;
          return [
            { x: r.left + Math.min(12, r.width * 0.2), y: cy },
            { x: r.left + r.width / 2, y: cy },
            { x: r.right - Math.min(12, r.width * 0.2), y: cy },
          ];
        }
        return [{ x: r.left + r.width / 2, y: r.top + r.height / 2 }];
      }
      const indices = [...new Set([0, Math.floor((rangeRects.length - 1) / 2), rangeRects.length - 1])];
      return indices.map((idx) => {
        const r = rangeRects[idx];
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    };

    const inspectBackdropStack = (el, initialRect, isSvgText, textNode = null) => {
      // Check ::before / ::after painted image/gradient backdrops on el and ancestors up to first opaque solid bg
      let cur = el;
      while (cur && cur.nodeType === 1) {
        for (const pseudo of ["::before", "::after"]) {
          const pst = getComputedStyle(cur, pseudo);
          if (
            pst.content &&
            pst.content !== "none" &&
            pst.display !== "none" &&
            pst.visibility !== "hidden" &&
            readOpacity(pst) > 0 &&
            pst.backgroundImage &&
            pst.backgroundImage !== "none"
          ) {
            const pw = parseFloat(pst.width) || 0;
            const ph = parseFloat(pst.height) || 0;
            if (pw > 0 && ph > 0) {
              return {
                overlappingBackdrop: `${cur.tagName.toLowerCase()}${pseudo} (${pst.backgroundImage.slice(0, 60)})`,
                effectiveBgLayers: null,
              };
            }
          }
        }
        if (isOpaqueSolidBg(cur)) break;
        cur = cur.parentElement;
      }

      if (isOpaqueSolidBg(el)) {
        return { overlappingBackdrop: null, effectiveBgLayers: null };
      }

      // Scroll below-the-fold / offscreen text samples into view before running elementsFromPoint
      let rect = initialRect;
      let points = getSamplePointsForText(el, rect, isSvgText, textNode);
      const anyOffscreen = points.some(
        (p) => p.x < 0 || p.y < 0 || p.x >= window.innerWidth || p.y >= window.innerHeight
      );
      if (anyOffscreen && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        rect = el.getBoundingClientRect();
        points = getSamplePointsForText(el, rect, isSvgText, textNode);
      }

      let resolvedStack = null;
      let resolvedStackKey = null;
      let sawDefaultAncestorPoint = false;
      for (const pt of points) {
        const res = inspectBackdropAtPoint(el, pt.x, pt.y, isSvgText);
        if (res.overlappingBackdrop) {
          return res;
        }
        if (res.effectiveBgLayers) {
          const key = res.effectiveBgLayers
            .map((l) => `${l.color}|${l.opacity}|${l.backgroundImage}`)
            .join(";");
          if (resolvedStackKey !== null && resolvedStackKey !== key) {
            return {
              overlappingBackdrop: "mixed solid sibling backdrops across text glyphs",
              effectiveBgLayers: null,
            };
          }
          if (sawDefaultAncestorPoint) {
            return {
              overlappingBackdrop: "partial sibling backdrop overlap across text glyphs",
              effectiveBgLayers: null,
            };
          }
          resolvedStackKey = key;
          resolvedStack = res.effectiveBgLayers;
        } else {
          if (resolvedStackKey !== null) {
            return {
              overlappingBackdrop: "partial sibling backdrop overlap across text glyphs",
              effectiveBgLayers: null,
            };
          }
          sawDefaultAncestorPoint = true;
        }
      }

      return { overlappingBackdrop: null, effectiveBgLayers: resolvedStack };
    };

    const getLayers = (el, includeSelf = true) => {
      const layers = [];
      let cur = includeSelf ? el : el.parentElement;
      while (cur && cur.nodeType === 1) {
        const st = getComputedStyle(cur);
        layers.unshift({
          color: st.backgroundColor,
          opacity: readOpacity(st),
          backgroundImage: st.backgroundImage,
        });
        cur = cur.parentElement;
      }
      return layers;
    };

    const isDisabled = (el) =>
      el.matches(":disabled, [aria-disabled='true'], [data-disabled='true'], [data-disabled='']") ||
      Boolean(
        el.closest(
          ":disabled, [aria-disabled='true'], [data-disabled='true'], [data-disabled=''], fieldset:disabled"
        )
      );

    const cssPath = (el) => {
      const tag = el.tagName.toLowerCase();
      const slot = el.getAttribute("data-slot");
      const id = el.id ? `#${el.id}` : "";
      return `${tag}${id}${slot ? `[data-slot="${slot}"]` : ""}`;
    };

    const samples = [];
    const seen = new Set();
    const savedScrollX = window.scrollX;
    const savedScrollY = window.scrollY;

    try {
      // Walk direct non-empty text nodes + SVG <text> elements
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const txt = node.nodeValue?.trim();
        if (!txt) continue;
        const el = node.parentElement;
        if (!el || seen.has(el)) continue;
        seen.add(el);
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || readOpacity(st) === 0) continue;
        if (isDisabled(el)) continue;
        // Compute cumulative opacity across ancestor chain so hidden opacity:0 panels are skipped
        if (computeCumulativeOpacity(el) <= 0) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        // Skip sr-only offscreen text
        if (rect.width <= 1 && rect.height <= 1 && st.overflow === "hidden") continue;

        const isSvgText = el.namespaceURI === "http://www.w3.org/2000/svg";
        const webkitFill = !isSvgText
          ? st.webkitTextFillColor || st.getPropertyValue("-webkit-text-fill-color") || ""
          : "";
        const bgClip = !isSvgText
          ? st.backgroundClip ||
            st.webkitBackgroundClip ||
            st.getPropertyValue("-webkit-background-clip") ||
            ""
          : "";
        const hasTextBackgroundClip = /\btext\b/i.test(bgClip);
        const fgColor = isSvgText
          ? st.fill
          : webkitFill && webkitFill !== st.color
            ? webkitFill
            : st.color;
        if (!fgColor || fgColor === "none") continue;
        const fillOpacity = isSvgText
          ? Number.isFinite(parseFloat(st.fillOpacity))
            ? Math.max(0, Math.min(1, parseFloat(st.fillOpacity)))
            : 1
          : 1;
        const contrastVerified = Boolean(el.closest('[data-contrast-verified="true"]'));
        const backdrop = contrastVerified
          ? { overlappingBackdrop: null, effectiveBgLayers: null }
          : inspectBackdropStack(el, rect, isSvgText, node);

        samples.push({
          selector: cssPath(el),
          text: txt.slice(0, 60),
          fgColor,
          fgSelfOpacity: isSvgText ? readOpacity(st) : 1,
          fillOpacity,
          hasTextBackgroundClip,
          fontSizePx: parseFloat(st.fontSize) || 14,
          fontWeight: st.fontWeight,
          bgLayers: backdrop.effectiveBgLayers ?? getLayers(el, !isSvgText),
          contrastVerified,
          overlappingBackdrop: backdrop.overlappingBackdrop,
        });
      }

      // Also sample native <input> and <textarea> displayed values and ::placeholder text
      const NON_TEXT_INPUT_TYPES = new Set([
        "hidden",
        "checkbox",
        "radio",
        "range",
        "file",
        "color",
        "button",
        "submit",
        "reset",
        "image",
      ]);
      for (const el of document.querySelectorAll("input, textarea")) {
        const inputEl = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (el);
        if (inputEl.tagName === "INPUT") {
          const typeAttr = (inputEl.getAttribute("type") ?? "text").toLowerCase();
          if (NON_TEXT_INPUT_TYPES.has(typeAttr)) continue;
        }
        if (isDisabled(inputEl)) continue;
        const st = getComputedStyle(inputEl);
        if (st.display === "none" || st.visibility === "hidden" || readOpacity(st) === 0) continue;
        if (computeCumulativeOpacity(inputEl) <= 0) continue;
        const rect = inputEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;

        const contrastVerified = Boolean(inputEl.closest('[data-contrast-verified="true"]'));
        const backdrop = contrastVerified
          ? { overlappingBackdrop: null, effectiveBgLayers: null }
          : inspectBackdropStack(inputEl, rect, false);
        const bgLayers = backdrop.effectiveBgLayers ?? getLayers(inputEl, true);
        const overlappingBackdrop = backdrop.overlappingBackdrop;
        const valText = (inputEl.value ?? "").trim();
        const inputType =
          inputEl.tagName === "INPUT"
            ? (inputEl.getAttribute("type") ?? "text").toLowerCase()
            : "textarea";
        const autoComplete = (inputEl.getAttribute("autocomplete") ?? "").trim();
        if (valText.length > 0) {
          // NEVER serialize raw user/form input values out of the browser (prevents leaking passwords, PII, cc-*, tokens)
          samples.push({
            selector: `${cssPath(inputEl)}[value]`,
            text: "[redacted]",
            isSensitive: true,
            inputType,
            autocomplete: autoComplete,
            fgColor: st.color,
            fgSelfOpacity: 1,
            fontSizePx: parseFloat(st.fontSize) || 14,
            fontWeight: st.fontWeight,
            bgLayers,
            contrastVerified,
            overlappingBackdrop,
          });
        } else if (inputEl.placeholder && inputEl.placeholder.trim().length > 0) {
          const ph = getComputedStyle(inputEl, "::placeholder");
          const phOpacity = readOpacity(ph);
          samples.push({
            selector: `${cssPath(inputEl)}::placeholder`,
            text: inputEl.placeholder.trim().slice(0, 60),
            fgColor: ph.color,
            fgSelfOpacity: phOpacity,
            fontSizePx: parseFloat(ph.fontSize) || parseFloat(st.fontSize) || 14,
            fontWeight: ph.fontWeight || st.fontWeight,
            bgLayers,
            contrastVerified,
            overlappingBackdrop,
          });
        }
      }
    } finally {
      window.scrollTo({ left: savedScrollX, top: savedScrollY, behavior: "instant" });
    }

    return samples;
  });
  stats.probesExecuted += textSamples.length;
  violations.push(...tagViolations(evaluateTextContrastSamples(textSamples, fallbackCanvas), meta));

  // 5. Real keyboard Tab focus-bloom probe (rest-vs-focus diff, >= 1.5px geometry, real element identity)
  const { totalTabbable, expectedReachable } = await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    document.body.focus?.();

    const TABBABLE_SELECTOR = [
      "a[href]",
      "button:not(:disabled)",
      'input:not([type="hidden"]):not(:disabled)',
      "select:not(:disabled)",
      "textarea:not(:disabled)",
      '[tabindex]:not([tabindex="-1"])',
    ].join(", ");

    const resolveTarget = (el) => {
      const slotAttr = el.getAttribute("data-slot");
      const isInnerInput =
        slotAttr === "input-inner" ||
        slotAttr === "search-input" ||
        slotAttr === "secret-input" ||
        slotAttr === "combobox-input" ||
        slotAttr === "command-input" ||
        slotAttr === "textarea-inner" ||
        slotAttr === "composer-textarea";
      return isInnerInput
        ? (el.closest(
            '[data-slot="input-shell"], [data-slot="field-shell"], [data-slot="multiselect"], .tb-pill-input-shell, .tb-editor-shell, .tb-composer-shell'
          ) ?? el)
        : el;
    };

    const restMap = new WeakMap();
    const visited = new Set();
    const seenRadioGroups = new Set();
    let count = 0;
    let reachable = 0;

    const ROVING_CONTAINER_ROLES = new Set([
      "tablist",
      "radiogroup",
      "toolbar",
      "menu",
      "menubar",
    ]);

    for (const el of document.querySelectorAll(TABBABLE_SELECTOR)) {
      if (el.getAttribute("aria-disabled") === "true") continue;
      if (el.closest("[inert], fieldset:disabled")) continue;
      // Native controls with tabindex="-1" (e.g. roving tab/radio/tree items) are NOT in sequential Tab order
      if (/** @type {HTMLElement} */ (el).tabIndex < 0) continue;
      const role = el.getAttribute("role")?.toLowerCase() ?? "";
      // Radix RovingFocusGroup containers delegate Tab focus directly to their active child item
      if (
        ROVING_CONTAINER_ROLES.has(role) &&
        el.querySelector('[role="tab"], [role="radio"], [role="menuitem"], button:not(:disabled)')
      ) {
        continue;
      }
      const stEl = getComputedStyle(el);
      if (stEl.display === "none" || stEl.visibility === "hidden" || parseFloat(stEl.opacity) === 0) {
        continue;
      }
      const target = resolveTarget(el);
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const st = getComputedStyle(target);
      restMap.set(el, {
        restBoxShadow: st.boxShadow,
        restOutlineStyle: st.outlineStyle,
        restOutlineWidth: st.outlineWidth,
        restOutlineColor: st.outlineColor,
      });
      count++;

      // Collapse native radio groups sharing the same form+name to 1 reachable Tab stop
      if (
        el.tagName.toLowerCase() === "input" &&
        el.getAttribute("type")?.toLowerCase() === "radio" &&
        el.getAttribute("name")
      ) {
        const formKey = /** @type {HTMLInputElement} */ (el).form ? "form" : "doc";
        const groupKey = `${formKey}:${el.getAttribute("name")}`;
        if (!seenRadioGroups.has(groupKey)) {
          seenRadioGroups.add(groupKey);
          reachable++;
        }
      } else {
        reachable++;
      }
    }

    const sym = Symbol.for("__tabulaFocusProbe");
    /** @type {any} */ (globalThis)[sym] = { restMap, visited };
    return { totalTabbable: count, expectedReachable: reachable };
  });

  const maxTabs = opts.maxTabStops ?? 250;
  let visitedCount = 0;
  let evaluatedCount = 0;
  let cycled = false;
  let stepsExecuted = 0;
  let droppedNullSteps = 0;
  let consecutiveNulls = 0;
  let abortedOnNulls = false;

  try {
    for (let step = 0; step < maxTabs; step++) {
      stepsExecuted++;
      await page.keyboard.press("Tab");
      const focusStep = await page.evaluate(() => {
        const sym = Symbol.for("__tabulaFocusProbe");
        const state = /** @type {any} */ (globalThis)[sym];
        const el = document.activeElement;
        if (!el || el === document.body || el === document.documentElement) {
          return { status: "null" };
        }
        if (state?.visited?.has(el)) {
          return { status: "cycled" };
        }

        const slotAttr = el.getAttribute("data-slot");
        const isInnerInput =
          slotAttr === "input-inner" ||
          slotAttr === "search-input" ||
          slotAttr === "secret-input" ||
          slotAttr === "combobox-input" ||
          slotAttr === "command-input" ||
          slotAttr === "textarea-inner" ||
          slotAttr === "composer-textarea";
        const target = isInnerInput
          ? (el.closest(
              '[data-slot="input-shell"], [data-slot="field-shell"], [data-slot="multiselect"], .tb-pill-input-shell, .tb-editor-shell, .tb-composer-shell'
            ) ?? el)
          : el;
        const st = getComputedStyle(target);
        const rect = target.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          return { status: "null" };
        }

        // Only mark real measurable elements as visited AFTER confirming non-zero rect
        state?.visited?.add(el);

        const hostBgLayers = [];
        let cur = target.parentElement;
        while (cur && cur.nodeType === 1) {
          const pst = getComputedStyle(cur);
          const op = parseFloat(pst.opacity);
          hostBgLayers.unshift({
            color: pst.backgroundColor,
            opacity: Number.isFinite(op) ? op : 1,
          });
          cur = cur.parentElement;
        }

        const rest = state?.restMap?.get(el) ?? {
          restBoxShadow: "none",
          restOutlineStyle: "none",
          restOutlineWidth: "0px",
          restOutlineColor: "rgba(0, 0, 0, 0)",
        };

        const tag = el.tagName.toLowerCase();
        const slot = el.getAttribute("data-slot");
        const id = el.id ? `#${el.id}` : "";
        return {
          status: "ok",
          sample: {
            selector: `${tag}${id}${slot ? `[data-slot="${slot}"]` : ""}`,
            matchesFocusVisible: el.matches(":focus-visible"),
            boxShadow: st.boxShadow,
            outlineStyle: st.outlineStyle,
            outlineWidth: st.outlineWidth,
            outlineColor: st.outlineColor,
            outlineOffset: st.outlineOffset,
            ...rest,
            hostBgLayers,
          },
        };
      });

      if (focusStep.status === "cycled") {
        cycled = true;
        break;
      }
      if (focusStep.status === "null") {
        droppedNullSteps++;
        consecutiveNulls++;
        if (consecutiveNulls >= 3) {
          abortedOnNulls = true;
          break;
        }
        continue;
      }
      consecutiveNulls = 0;
      visitedCount++;
      evaluatedCount++;
      stats.probesExecuted++;
      violations.push(
        ...tagViolations(evaluateFocusProbeSample(focusStep.sample, fallbackCanvas), meta)
      );
    }
  } finally {
    await page.evaluate(() => {
      delete /** @type {any} */ (globalThis)[Symbol.for("__tabulaFocusProbe")];
    });
  }

  const hitCap = !cycled && !abortedOnNulls && stepsExecuted >= maxTabs;

  violations.push(
    ...tagViolations(
      evaluateTabTraversalCoverage({
        totalTabbable,
        expectedReachable,
        visitedCount,
        evaluatedCount,
        cycled,
        hitCap,
        abortedOnNulls,
        maxTabStops: maxTabs,
        nullSkips: droppedNullSteps,
        droppedNullSteps,
      }),
      meta
    )
  );

  // 6. Real hover probe on primary/tonal/destructive buttons & links
  // Filter to VISIBLE elements BEFORE applying the 16-node hover budget so hidden drawer/sidebar items never consume cap.
  const hoverLocators = page.locator(
    'button:not(:disabled):not([aria-disabled="true"]), [data-slot="button"]:not(:disabled):not([aria-disabled="true"]), a[href]:not([aria-disabled="true"])'
  );
  const totalHoverCandidates = await hoverLocators.count();
  const MAX_VISIBLE_HOVER_PROBES = 16;
  let visibleHovered = 0;
  for (let i = 0; i < totalHoverCandidates && visibleHovered < MAX_VISIBLE_HOVER_PROBES; i++) {
    const loc = hoverLocators.nth(i);
    if (!(await loc.isVisible().catch(() => false))) continue;
    visibleHovered++;
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
      await loc.hover({ timeout: 1500 });
      const hoverSample = await loc.evaluate((el) => {
        const txt = el.textContent?.trim();
        if (!txt) return null;
        // Measure actual painted inner text element if present
        let textEl = el;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let tn;
        while ((tn = walker.nextNode())) {
          if (tn.nodeValue?.trim() && tn.parentElement) {
            textEl = tn.parentElement;
            break;
          }
        }
        const st = getComputedStyle(textEl);
        const bgLayers = [];
        let cur = textEl;
        while (cur && cur.nodeType === 1) {
          const pst = getComputedStyle(cur);
          const op = parseFloat(pst.opacity);
          bgLayers.unshift({
            color: pst.backgroundColor,
            opacity: Number.isFinite(op) ? op : 1,
            backgroundImage: pst.backgroundImage,
          });
          cur = cur.parentElement;
        }
        const slot = el.getAttribute("data-slot");
        return {
          selector: `${el.tagName.toLowerCase()}${slot ? `[data-slot="${slot}"]` : ""}`,
          fgColor: st.color,
          fontSizePx: parseFloat(st.fontSize) || 14,
          fontWeight: st.fontWeight,
          bgLayers,
          contrastVerified: Boolean(textEl.closest('[data-contrast-verified="true"]')),
        };
      });
      if (hoverSample) {
        stats.probesExecuted++;
        violations.push(...tagViolations(evaluateHoverProbeSample(hoverSample, fallbackCanvas), meta));
      }
    } catch {
      // Skip detached/occluded transient elements
    }
  }
  await page.mouse.move(0, 0).catch(() => {});

  // 7. Real switch toggle probe (measures BOTH OFF and ON states, then restores)
  // Filter VISIBLE switches BEFORE applying the 8-switch cap, and surface click/restore failures.
  const switchLocators = page.locator(
    '[role="switch"]:not(:disabled):not([aria-disabled="true"]), [data-slot="switch"]:not(:disabled):not([aria-disabled="true"])'
  );
  const totalSwitches = await switchLocators.count();
  const MAX_VISIBLE_SWITCH_PROBES = 8;
  let visibleSwitchesProbed = 0;
  for (let i = 0; i < totalSwitches && visibleSwitchesProbed < MAX_VISIBLE_SWITCH_PROBES; i++) {
    const loc = switchLocators.nth(i);
    if (!(await loc.isVisible().catch(() => false))) continue;
    visibleSwitchesProbed++;

    const readSwitchState = () =>
      loc.evaluate((el) => {
        const checked =
          el.getAttribute("aria-checked") === "true" ||
          el.getAttribute("data-state") === "checked" ||
          el.checked === true;
        const st = getComputedStyle(el);
        const hostBgLayers = [];
        let cur = el.parentElement;
        while (cur && cur.nodeType === 1) {
          const pst = getComputedStyle(cur);
          const op = parseFloat(pst.opacity);
          hostBgLayers.unshift({
            color: pst.backgroundColor,
            opacity: Number.isFinite(op) ? op : 1,
          });
          cur = cur.parentElement;
        }
        const thumb = el.querySelector('[data-slot="switch-thumb"], span');
        const thumbColor = thumb ? getComputedStyle(thumb).backgroundColor : null;
        return {
          checked,
          selector: `${el.tagName.toLowerCase()}[data-slot="${el.getAttribute("data-slot") ?? "switch"}"]`,
          trackColor: st.backgroundColor,
          thumbColor,
          hostBgLayers,
        };
      });

    let switchSel = `[role="switch"]:nth(${i})`;
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
      const s1 = await readSwitchState();
      switchSel = s1.selector;
      if (meta.hasTouch) {
        await loc.focus({ timeout: 1500 });
        await page.keyboard.press("Space");
      } else {
        await loc.click({ timeout: 2000 });
      }
      await page.waitForTimeout(40);
      const s2 = await readSwitchState();
      const toggled = s1.checked !== s2.checked;
      let restoreFailed = false;
      if (toggled) {
        if (meta.hasTouch) {
          await loc.focus({ timeout: 1500 });
          await page.keyboard.press("Space");
        } else {
          await loc.click({ timeout: 2000 }); // Restore original state
        }
        await page.waitForTimeout(40);
        const s3 = await readSwitchState();
        if (s3.checked !== s1.checked) {
          restoreFailed = true;
        }
      }

      const sample = {
        selector: s1.selector,
        beforeChecked: s1.checked,
        afterChecked: s2.checked,
        toggled,
        restoreFailed,
        [s1.checked ? "on" : "off"]: s1,
        [s2.checked ? "on" : "off"]: s2,
      };
      stats.probesExecuted += 2;
      violations.push(...tagViolations(evaluateSwitchProbeSample(sample, fallbackCanvas), meta));
    } catch (err) {
      violations.push(
        ...tagViolations(
          evaluateSwitchProbeSample(
            {
              selector: switchSel,
              error: err instanceof Error ? err.message : String(err),
            },
            fallbackCanvas
          ),
          meta
        )
      );
    }
  }

  // 8. Invalid input [aria-invalid="true"] focus border preservation probe
  const invalidLocators = page.locator('[aria-invalid="true"]:not(:disabled)');
  const invalidCount = Math.min(await invalidLocators.count(), 6);
  for (let i = 0; i < invalidCount; i++) {
    const loc = invalidLocators.nth(i);
    if (!(await loc.isVisible().catch(() => false))) continue;
    try {
      const rest = await loc.evaluate((el) => {
        const target = el.closest('[data-slot="input-shell"]') ?? el;
        const st = getComputedStyle(target);
        const hostBgLayers = [];
        let cur = target.parentElement;
        while (cur && cur.nodeType === 1) {
          const pst = getComputedStyle(cur);
          const op = parseFloat(pst.opacity);
          hostBgLayers.unshift({
            color: pst.backgroundColor,
            opacity: Number.isFinite(op) ? op : 1,
          });
          cur = cur.parentElement;
        }
        return {
          selector: `${el.tagName.toLowerCase()}[aria-invalid="true"]`,
          restBorderColor: st.borderTopColor,
          hostBgLayers,
        };
      });

      await loc.focus();
      await page.keyboard.press("Shift+Tab").catch(() => {});
      await page.keyboard.press("Tab").catch(() => {});
      const isFocused = await loc.evaluate((el) => document.activeElement === el);
      if (!isFocused) {
        await loc.focus();
      }

      const focused = await loc.evaluate((el) => {
        const target = el.closest('[data-slot="input-shell"]') ?? el;
        const st = getComputedStyle(target);
        return {
          focusBorderColor: st.borderTopColor,
          boxShadow: st.boxShadow,
          outlineStyle: st.outlineStyle,
          outlineWidth: st.outlineWidth,
          outlineColor: st.outlineColor,
          outlineOffset: st.outlineOffset,
        };
      });

      stats.probesExecuted++;
      violations.push(
        ...tagViolations(
          evaluateInvalidFocusSample(
            {
              ...rest,
              focusBorderColor: focused.focusBorderColor,
              focusSample: {
                selector: rest.selector,
                ...focused,
                hostBgLayers: rest.hostBgLayers,
              },
            },
            fallbackCanvas
          ),
          meta
        )
      );
    } catch {
      // Skip non-focusable invalid markers
    }
  }

  // 9. Open menu / popover destructive item focus contrast probe
  // Probe ALL visible enabled menu triggers (no 4-trigger cap), scope item queries strictly
  // to the opened popup, inspect EVERY visible destructive item inside it, and surface errors.
  const menuTriggers = page.locator(
    '[aria-haspopup="menu"]:not(:disabled):not([aria-disabled="true"]), [data-slot="dropdown-menu-trigger"]:not(:disabled):not([aria-disabled="true"])'
  );
  const triggerCount = await menuTriggers.count();
  const menuProbeRuns = [];
  const POPUP_SELECTOR = '[role="menu"], [data-slot="dropdown-menu-content"]';
  const DESTRUCTIVE_ITEM_SELECTOR =
    '[data-slot="menu-item"][data-tone="destructive"], [role="menuitem"][data-tone="destructive"]';

  for (let i = 0; i < triggerCount; i++) {
    const trig = menuTriggers.nth(i);
    if (!(await trig.isVisible().catch(() => false))) continue;

    const triggerMeta = await trig
      .evaluate((el) => {
        const tag = el.tagName.toLowerCase();
        const slot = el.getAttribute("data-slot");
        const id = el.id ? `#${el.id}` : "";
        const label = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 32);
        return {
          selector: `${tag}${id}${slot ? `[data-slot="${slot}"]` : ""}${label ? `("${label}")` : ""}`,
          controlsId: el.getAttribute("aria-controls") || null,
        };
      })
      .catch(() => ({ selector: `[aria-haspopup="menu"]:nth(${i})`, controlsId: null }));

    const runRecord = {
      triggerSelector: triggerMeta.selector,
      opened: false,
      error: null,
      destructiveSamples: [],
    };

    try {
      // Tag any already-visible menus before clicking so we strictly identify the newly opened popup
      await page.evaluate((sel) => {
        for (const m of document.querySelectorAll(sel)) {
          const st = getComputedStyle(m);
          const r = m.getBoundingClientRect();
          if (st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0) {
            m.setAttribute("data-tabula-preexisting-menu", "true");
          } else {
            m.removeAttribute("data-tabula-preexisting-menu");
          }
        }
      }, POPUP_SELECTOR);

      await trig.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
      if (meta.hasTouch) {
        // Under CDP Emulation.setEmitTouchEventsForMouse, mouse click() can hang waiting for mouseup
        // after Radix DropdownMenu captures pointerdown; keyboard activation opens cleanly on touch.
        await trig.focus({ timeout: 1500 });
        await page.keyboard.press("Enter");
      } else {
        await trig.click({ timeout: 2000 });
      }
      await page.waitForTimeout(80);

      const liveControlsId = await trig
        .evaluate((el) => el.getAttribute("aria-controls") || null)
        .catch(() => triggerMeta.controlsId);

      // Locate strictly the popup owned by this trigger
      let popupLoc = null;
      if (liveControlsId) {
        const byId = page.locator(`[id="${liveControlsId.replace(/"/g, '\\"')}"]`).first();
        if (await byId.isVisible().catch(() => false)) {
          popupLoc = byId;
        }
      }
      if (!popupLoc) {
        const newPopups = page.locator(`${POPUP_SELECTOR}:not([data-tabula-preexisting-menu="true"])`);
        const newCount = await newPopups.count();
        for (let p = 0; p < newCount; p++) {
          const cand = newPopups.nth(p);
          if (await cand.isVisible().catch(() => false)) {
            popupLoc = cand;
            break;
          }
        }
      }

      if (popupLoc) {
        runRecord.opened = true;
        const destructiveItems = popupLoc.locator(DESTRUCTIVE_ITEM_SELECTOR);
        const itemCount = await destructiveItems.count();
        for (let d = 0; d < itemCount; d++) {
          const item = destructiveItems.nth(d);
          if (!(await item.isVisible().catch(() => false))) continue;
          if (!meta.hasTouch) {
            await item.hover({ timeout: 1000 });
          }
          await item.focus({ timeout: 1000 });
          const menuSample = await item.evaluate((el) => {
            const st = getComputedStyle(el);
            const bgLayers = [];
            let cur = el;
            while (cur && cur.nodeType === 1) {
              const pst = getComputedStyle(cur);
              const op = parseFloat(pst.opacity);
              bgLayers.unshift({
                color: pst.backgroundColor,
                opacity: Number.isFinite(op) ? op : 1,
                backgroundImage: pst.backgroundImage,
              });
              cur = cur.parentElement;
            }
            const label = (el.textContent || "").trim().slice(0, 32);
            return {
              selector: `[data-slot="menu-item"][data-tone="destructive"]${label ? `("${label}")` : ""}`,
              fgColor: st.color,
              bgLayers,
              contrastVerified: Boolean(el.closest('[data-contrast-verified="true"]')),
            };
          });
          stats.probesExecuted++;
          runRecord.destructiveSamples.push(menuSample);
        }
      }
    } catch (err) {
      runRecord.error = err instanceof Error ? err.message : String(err);
    } finally {
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(40);
      await page
        .evaluate((sel) => {
          for (const m of document.querySelectorAll(sel)) {
            m.removeAttribute("data-tabula-preexisting-menu");
          }
        }, POPUP_SELECTOR)
        .catch(() => {});
    }

    menuProbeRuns.push(runRecord);
  }
  violations.push(...tagViolations(evaluateMenuProbeResults(menuProbeRuns, fallbackCanvas), meta));

  // 10. Overflow & clipped button/tab text check
  const layoutSample = await page.evaluate(() => {
    const clippedControls = [];
    const controls = document.querySelectorAll(
      'button, [role="tab"], [data-slot="button"], [data-slot="tabs-trigger"]'
    );
    for (const el of controls) {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const clipsX = st.overflowX === "hidden" || st.overflowX === "clip";
      const clipsY = st.overflowY === "hidden" || st.overflowY === "clip";
      if ((clipsX && el.scrollWidth > el.clientWidth + 1) || (clipsY && el.scrollHeight > el.clientHeight + 2)) {
        const slot = el.getAttribute("data-slot");
        clippedControls.push({
          selector: `${el.tagName.toLowerCase()}${slot ? `[data-slot="${slot}"]` : ""}`,
          text: el.textContent?.trim() ?? "",
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        });
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      clippedControls,
    };
  });
  violations.push(...tagViolations(evaluateOverflowAndClipping(layoutSample), meta));

  // 11. Coarse-pointer touch target size (>= 44x44px) & cross-cell/sibling hit-rect overlap
  if (meta.hasTouch) {
    const collectTouchTargets = (rootSelector = null, optsArg = {}) =>
      page.evaluate(
        ({ scopeSel, calendarPopupScope, openPopupSel, calInPopupSel }) => {
          let scope = document;
          if (calendarPopupScope) {
            const cal = document.querySelector(calInPopupSel);
            scope = cal ? cal.closest(openPopupSel) : null;
          } else if (scopeSel) {
            scope = document.querySelector(scopeSel);
          }
          if (!scope) return [];
        const INTERACTIVE =
          'button:not(:disabled), input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [role="button"], [role="tab"], [role="switch"], [role="slider"], [role="checkbox"], [role="radio"]';
        const COMPOSITE_CONTAINER =
          '[role="grid"], [role="toolbar"], [role="tablist"], [role="radiogroup"], [data-slot="calendar-grid"]';
        const OVERLAY_SURFACE =
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"], [data-slot="sheet-content"], [data-slot="dialog-content"], [data-slot="command-dialog"]';
        const groupMap = new WeakMap();
        const surfaceMap = new WeakMap();
        const elIdMap = new WeakMap();
        let nextGroupId = 1;
        let nextSurfaceId = 1;
        let nextElId = 1;
        const results = [];

        const matched = [...scope.querySelectorAll(INTERACTIVE)];
        for (const el of matched) elIdMap.set(el, `e${nextElId++}`);

        for (const el of matched) {
          const st = getComputedStyle(el);
          if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          // Skip sr-only offscreen skip links (1x1 clipped visually-hidden until focused)
          if (rect.width <= 1 && rect.height <= 1 && st.overflow === "hidden") continue;

          // Account for ::after touch-expand pseudo-element hit slop ONLY when interactive (pointer-events !== none)
          let hitLeft = rect.left;
          let hitTop = rect.top;
          let hitRight = rect.right;
          let hitBottom = rect.bottom;
          const after = getComputedStyle(el, "::after");
          if (
            after &&
            after.content &&
            after.content !== "none" &&
            after.display !== "none" &&
            after.visibility !== "hidden" &&
            after.pointerEvents !== "none"
          ) {
            const aw = parseFloat(after.width) || 0;
            const ah = parseFloat(after.height) || 0;
            if (aw > rect.width) {
              const dx = (aw - rect.width) / 2;
              hitLeft -= dx;
              hitRight += dx;
            }
            if (ah > rect.height) {
              const dy = (ah - rect.height) / 2;
              hitTop -= dy;
              hitBottom += dy;
            }
          }

          // Track ancestor overflow clipping bounds:
          // - visibleHitRect: exact current-scroll clipped rect (for touch-target-overlap)
          // - inViewHitRect: clipped rect after minimal scroll-into-view along genuinely scrollable axes (for touch-target-size)
          let clippedOut = false;
          let clipMinX = -Infinity;
          let clipMinY = -Infinity;
          let clipMaxX = Infinity;
          let clipMaxY = Infinity;
          let inViewLeft = hitLeft;
          let inViewTop = hitTop;
          let inViewRight = hitRight;
          let inViewBottom = hitBottom;
          let clipAnc = el.parentElement;
          while (clipAnc && clipAnc !== document.body && clipAnc !== document.documentElement) {
            const cst = getComputedStyle(clipAnc);
            const clipsX = cst.overflowX === "hidden" || cst.overflowX === "clip" || cst.overflowX === "scroll" || cst.overflowX === "auto";
            const clipsY = cst.overflowY === "hidden" || cst.overflowY === "clip" || cst.overflowY === "scroll" || cst.overflowY === "auto";
            if (clipsX || clipsY) {
              const crect = clipAnc.getBoundingClientRect();
              if (clipsX) {
                clipMinX = Math.max(clipMinX, crect.left);
                clipMaxX = Math.min(clipMaxX, crect.right);
                const canScrollX =
                  (cst.overflowX === "auto" || cst.overflowX === "scroll") &&
                  clipAnc.scrollWidth > clipAnc.clientWidth + 1;
                if (canScrollX) {
                  if (inViewLeft < crect.left) {
                    const shift = Math.min(crect.left - inViewLeft, clipAnc.scrollLeft);
                    inViewLeft += shift;
                    inViewRight += shift;
                  } else if (inViewRight > crect.right) {
                    const rem = Math.max(0, clipAnc.scrollWidth - clipAnc.clientWidth - clipAnc.scrollLeft);
                    const shift = Math.min(inViewRight - crect.right, rem);
                    inViewLeft -= shift;
                    inViewRight -= shift;
                  }
                }
                inViewLeft = Math.max(inViewLeft, crect.left);
                inViewRight = Math.min(inViewRight, crect.right);
              }
              if (clipsY) {
                clipMinY = Math.max(clipMinY, crect.top);
                clipMaxY = Math.min(clipMaxY, crect.bottom);
                const canScrollY =
                  (cst.overflowY === "auto" || cst.overflowY === "scroll") &&
                  clipAnc.scrollHeight > clipAnc.clientHeight + 1;
                if (canScrollY) {
                  if (inViewTop < crect.top) {
                    const shift = Math.min(crect.top - inViewTop, clipAnc.scrollTop);
                    inViewTop += shift;
                    inViewBottom += shift;
                  } else if (inViewBottom > crect.bottom) {
                    const rem = Math.max(0, clipAnc.scrollHeight - clipAnc.clientHeight - clipAnc.scrollTop);
                    const shift = Math.min(inViewBottom - crect.bottom, rem);
                    inViewTop -= shift;
                    inViewBottom -= shift;
                  }
                }
                inViewTop = Math.max(inViewTop, crect.top);
                inViewBottom = Math.min(inViewBottom, crect.bottom);
              }
              const visW = Math.min(rect.right, clipMaxX) - Math.max(rect.left, clipMinX);
              const visH = Math.min(rect.bottom, clipMaxY) - Math.max(rect.top, clipMinY);
              if (visW <= 1 || visH <= 1) {
                clippedOut = true;
                break;
              }
            }
            clipAnc = clipAnc.parentElement;
          }
          if (clippedOut) continue;

          const visibleHitRect = {
            left: Math.max(hitLeft, clipMinX),
            top: Math.max(hitTop, clipMinY),
            right: Math.min(hitRight, clipMaxX),
            bottom: Math.min(hitBottom, clipMaxY),
          };
          const inViewHitRect = {
            left: inViewLeft,
            top: inViewTop,
            right: inViewRight,
            bottom: inViewBottom,
          };

          const compositeContainer = el.closest(COMPOSITE_CONTAINER);
          const groupNode = compositeContainer ?? el.parentElement;
          let groupId = "root";
          if (groupNode) {
            if (!groupMap.has(groupNode)) groupMap.set(groupNode, `g${nextGroupId++}`);
            groupId = groupMap.get(groupNode);
          }

          // Surface isolation: separate modal/popover overlays from document flow,
          // group ALL non-overlay fixed chrome onto "fixed-chrome" and ALL sticky chrome onto "sticky-chrome"
          // (so overlapping fixed/sticky siblings are ALWAYS compared instead of isolated as singletons!),
          // and group ALL normal-flow controls onto "document".
          let surfaceGroupId = "document";
          const overlayNode = el.closest(OVERLAY_SURFACE);
          if (overlayNode) {
            if (!surfaceMap.has(overlayNode)) surfaceMap.set(overlayNode, `s${nextSurfaceId++}`);
            surfaceGroupId = surfaceMap.get(overlayNode);
          } else {
            let fixedOrSticky = null;
            let cur = el;
            while (cur && cur !== document.body && cur !== document.documentElement) {
              const pos = getComputedStyle(cur).position;
              if (pos === "fixed") {
                fixedOrSticky = "fixed-chrome";
                break;
              }
              if (pos === "sticky" && !fixedOrSticky) {
                fixedOrSticky = "sticky-chrome";
              }
              cur = cur.parentElement;
            }
            if (fixedOrSticky) {
              surfaceGroupId = fixedOrSticky;
            }
          }

          const ancestorIds = [];
          let anc = el.parentElement;
          while (anc) {
            const aid = elIdMap.get(anc);
            if (aid) ancestorIds.push(aid);
            anc = anc.parentElement;
          }

          const isInlineProseLink =
            el.tagName.toLowerCase() === "a" &&
            st.display === "inline" &&
            Boolean(el.closest("p, li, blockquote, td"));

          const slot = el.getAttribute("data-slot");
          results.push({
            id: elIdMap.get(el),
            ancestorIds,
            selector: `${el.tagName.toLowerCase()}${slot ? `[data-slot="${slot}"]` : ""}`,
            parentGroupId: groupId,
            compositeGroupId: groupId,
            surfaceGroupId,
            isInlineProseLink,
            hitRect: { left: hitLeft, top: hitTop, right: hitRight, bottom: hitBottom },
            visibleHitRect,
            inViewHitRect,
          });
        }
        return results;
      }, {
        scopeSel: rootSelector,
        calendarPopupScope: Boolean(optsArg.calendarPopupScope),
        openPopupSel: CALENDAR_OPEN_POPUP_SELECTOR,
        calInPopupSel: CALENDAR_IN_OPEN_POPUP_SELECTOR,
      });

    const targets = await collectTouchTargets();
    stats.probesExecuted += targets.length;
    violations.push(...tagViolations(evaluateTouchTargetsAndOverlap(targets), meta));

    // Also open the first VISIBLE enabled DatePicker / DateRangePicker calendar on narrow/touch viewports
    // to verify cross-cell calendar day target size, zero overlap, and zero horizontal overflow
    const dateTriggers = page.locator(
      '[data-slot="date-trigger"]:not(:disabled):not([aria-disabled="true"]), [data-slot="date-picker-trigger"]:not(:disabled):not([aria-disabled="true"]), [data-slot="date-range-trigger"]:not(:disabled):not([aria-disabled="true"])'
    );
    const totalDateTriggers = await dateTriggers.count();
    let visibleDateTrigger = null;
    for (let i = 0; i < totalDateTriggers; i++) {
      const cand = dateTriggers.nth(i);
      if (await cand.isVisible().catch(() => false)) {
        visibleDateTrigger = cand;
        break;
      }
    }
    if (visibleDateTrigger) {
      const triggerSelector = await visibleDateTrigger
        .evaluate((el) => {
          const slot = el.getAttribute("data-slot");
          return `${el.tagName.toLowerCase()}${slot ? `[data-slot="${slot}"]` : ""}`;
        })
        .catch(() => '[data-slot="date-trigger"]');
      let calProbeResult = {
        triggerSelector,
        opened: false,
        error: null,
        targets: [],
        overflow: null,
      };
      let popupOpened = false;
      try {
        await visibleDateTrigger.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
        if (meta.hasTouch) {
          await visibleDateTrigger.focus({ timeout: 1500 });
          await page.keyboard.press("Enter");
        } else {
          await visibleDateTrigger.click({ timeout: 2000 });
        }
        const openCalendarLoc = page.locator(CALENDAR_IN_OPEN_POPUP_SELECTOR).first();
        await openCalendarLoc.waitFor({ state: "visible", timeout: 1500 });
        popupOpened = true;
        const calTargets = await collectTouchTargets(null, { calendarPopupScope: true });
        stats.probesExecuted += calTargets.length;
        const calOverflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          clippedControls: [],
        }));
        calProbeResult = {
          triggerSelector,
          opened: true,
          error: null,
          targets: calTargets,
          overflow: calOverflow,
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        calProbeResult = {
          triggerSelector,
          opened: false,
          error: popupOpened
            ? errMsg
            : `Calendar popover failed to open (${CALENDAR_IN_OPEN_POPUP_SELECTOR} did not appear): ${errMsg}`,
          targets: [],
          overflow: null,
        };
      } finally {
        await page.keyboard.press("Escape").catch(() => {});
        await page.waitForTimeout(40);
      }
      violations.push(...tagViolations(evaluateCalendarProbeResult(calProbeResult), meta));
    }
  }

  // Reset pointer, dismiss any open tooltips/popovers, scroll & blur focus before axe-core scan
  await page.keyboard.press("Escape").catch(() => {});
  await page.mouse.move(0, 0).catch(() => {});
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  await page.waitForTimeout(100);

  // 12. axe-core WCAG 2.2 AA scan (runs by default unless --skip-axe)
  if (!opts.skipAxe) {
    const axePath = resolveAxeCorePath();
    await page.addScriptTag({ path: axePath });
    const axeResults = await page.evaluate(async () => {
      const axeApi = /** @type {any} */ (globalThis).axe;
      return await axeApi.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
    });
    stats.probesExecuted++;
    for (const v of axeResults.violations ?? []) {
      const sampleTargets = (v.nodes ?? [])
        .slice(0, 3)
        .map((n) => (n.target ?? []).join(" "))
        .join(", ");
      violations.push({
        ...meta,
        rule: `axe:${v.id}`,
        selector: sampleTargets || "document",
        impact: v.impact,
        message: `${v.help} (${v.nodes?.length ?? 0} node(s))`,
      });
    }
  }

  return violations;
}

/**
 * Execute the full Playwright live DOM, contrast, axe-core, keyboard, touch, and zoom suite.
 * @param {object} options
 */
export async function runDomCheck(options = {}) {
  const urls = (options.urls ?? []).filter(Boolean);
  if (urls.length === 0) {
    throw new Error(`"tabula-check dom" requires at least one --url / --urls target.`);
  }

  const themes = options.allThemes
    ? ALL_THEMES
    : options.themes && options.themes.length > 0
      ? validateThemes(options.themes)
      : ["current"];

  const viewports = parseViewports(options.viewports ?? "1440x900,375x812,320x568");
  const zoomConfig = resolveZoomConfig(options, themes);
  const zoomPercent = zoomConfig.zoomPercent;
  const skipAxe = Boolean(options.skipAxe);
  const minControls = options.minControls ?? 1;
  const maxTabStops = options.maxTabStops ?? 250;
  const snapshotsDir = options.snapshotsDir ? path.resolve(options.snapshotsDir) : null;
  const canonicalSigs = loadCanonicalThemeSignatures();
  const expectedSignatures =
    options.expectedSignatures === false
      ? null
      : options.expectedSignatures && typeof options.expectedSignatures === "object"
        ? { ...(canonicalSigs ?? {}), ...options.expectedSignatures }
        : canonicalSigs;

  if (snapshotsDir) {
    fs.mkdirSync(snapshotsDir, { recursive: true });
  }

  const playwright = await loadPlaywright();
  const launchOpts = { headless: true };
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const browser = await playwright.chromium.launch(launchOpts);

  const violations = [];
  const snapshots = [];
  const stats = {
    runs: 0,
    controlsChecked: 0,
    probesExecuted: 0,
    violationsCount: 0,
  };

  try {
    for (const url of urls) {
      const safeUrl = sanitizeAuditUrl(url);
      const slug = slugifyUrl(safeUrl);
      const isHttpUrl = /^https?:/i.test(url);

      for (const vp of viewports) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: vp.hasTouch,
          isMobile: vp.isMobile,
          deviceScaleFactor: vp.isMobile ? 2 : 1,
          bypassCSP: true,
        });
        try {
          const page = await context.newPage();

          if (vp.hasTouch) {
            try {
              const cdp = await context.newCDPSession(page);
              await cdp.send("Emulation.setEmitTouchEventsForMouse", { enabled: true });
            } catch {
              // Non-CDP fallback
            }
          }

          const pageErrors = [];
          page.on("pageerror", (err) => {
            pageErrors.push(err?.message ?? String(err));
          });

          const nav = await navigateWithFallback(page, url, {
            waitUntil: options.waitUntil ?? "load",
            navigationTimeoutMs: options.navigationTimeoutMs ?? 30000,
            networkIdleTimeoutMs: options.networkIdleTimeoutMs ?? 3000,
            readySelector: options.readySelector ?? null,
          });
          if (!nav.ok) {
            const safeErr = String(nav.error ?? "").replaceAll(url, safeUrl);
            violations.push({
              url: safeUrl,
              theme: themes[0],
              viewport: vp.label,
              rule: "navigation-error",
              selector: "document",
              message: `Navigation to ${safeUrl} failed: ${safeErr}`,
            });
            continue;
          }
          if (nav.response && !nav.response.ok()) {
            violations.push({
              url: safeUrl,
              theme: themes[0],
              viewport: vp.label,
              rule: "http-error",
              selector: "document",
              message: `Navigation to ${safeUrl} returned HTTP ${nav.response.status()} ${nav.response.statusText()}.`,
            });
            continue;
          }
          if (!nav.response && isHttpUrl) {
            violations.push({
              url: safeUrl,
              theme: themes[0],
              viewport: vp.label,
              rule: "http-error",
              selector: "document",
              message: `Navigation to ${safeUrl} produced no HTTP response (status unavailable).`,
            });
            continue;
          }

          const seenPaletteSignatures = new Map();
          for (const theme of themes) {
            stats.runs++;
            const meta = { url: safeUrl, theme, viewport: vp.label, hasTouch: vp.hasTouch };
            const runViolations = await runPageAuditPass(
              page,
              meta,
              {
                skipAxe,
                minControls,
                maxTabStops,
                themeRoot: options.themeRoot ?? null,
                seenPaletteSignatures,
                expectedSignatures,
              },
              stats
            );
            violations.push(...runViolations);

            if (snapshotsDir) {
              const shouldSnap =
                themes.length <= 2 ||
                theme === "washi" ||
                theme === "sumi" ||
                theme === "current";
              if (shouldSnap) {
                const fileName = `${slug}-${theme}-${vp.label}.png`;
                const fullPath = path.join(snapshotsDir, fileName);
                await page.screenshot({ path: fullPath, fullPage: true });
                snapshots.push(fullPath);
              }
            }
          }

          for (const errMsg of pageErrors) {
            violations.push({
              url: safeUrl,
              theme: themes[0],
              viewport: vp.label,
              rule: "page-error",
              selector: "window",
              message: `Uncaught page error: ${errMsg}`,
            });
          }
        } finally {
          await context.close();
        }
      }

      // Zoom & WCAG 1.4.10 Desktop Reflow Checks (e.g. 200% zoom 640x450 + 320 CSS px desktop input)
      if (zoomConfig.enabled) {
        for (const pass of zoomConfig.reflowPasses) {
          const zoomContext = await browser.newContext({
            viewport: { width: pass.width, height: pass.height },
            deviceScaleFactor: pass.deviceScaleFactor,
            isMobile: pass.isMobile,
            hasTouch: pass.hasTouch,
            bypassCSP: true,
          });
          try {
            const zoomPage = await zoomContext.newPage();
            const zoomPageErrors = [];
            zoomPage.on("pageerror", (err) => {
              zoomPageErrors.push(err?.message ?? String(err));
            });
            const zoomNav = await navigateWithFallback(zoomPage, url, {
              waitUntil: options.waitUntil ?? "load",
              navigationTimeoutMs: options.navigationTimeoutMs ?? 30000,
              networkIdleTimeoutMs: options.networkIdleTimeoutMs ?? 3000,
              readySelector: options.readySelector ?? null,
            });
            if (!zoomNav.ok) {
              const safeErr = String(zoomNav.error ?? "").replaceAll(url, safeUrl);
              violations.push({
                url: safeUrl,
                theme: themes[0],
                viewport: pass.label,
                rule: "navigation-error",
                selector: "document",
                message: `Zoom navigation to ${safeUrl} failed: ${safeErr}`,
              });
              continue;
            }
            if (zoomNav.response && !zoomNav.response.ok()) {
              violations.push({
                url: safeUrl,
                theme: themes[0],
                viewport: pass.label,
                rule: "http-error",
                selector: "document",
                message: `Zoom navigation to ${safeUrl} returned HTTP ${zoomNav.response.status()} ${zoomNav.response.statusText()}.`,
              });
              continue;
            }
            if (!zoomNav.response && isHttpUrl) {
              violations.push({
                url: safeUrl,
                theme: themes[0],
                viewport: pass.label,
                rule: "http-error",
                selector: "document",
                message: `Zoom navigation to ${safeUrl} produced no HTTP response (status unavailable).`,
              });
              continue;
            }

            if (options.themeRoot) {
              const matchedZoomRoot = await zoomPage.evaluate(
                (sel) => document.querySelectorAll(sel).length,
                options.themeRoot
              );
              assertThemeRootResolved(options.themeRoot, matchedZoomRoot);
            }

            const zoomSeenPaletteSignatures = new Map();
            for (const theme of zoomConfig.themes) {
              if (theme && theme !== "current") {
                await zoomPage.evaluate(
                  ({ mode, themeRoot }) => {
                    const isDark = mode === "sumi" || mode.endsWith("-dark");
                    const applyTo = (el) => {
                      if (!el) return;
                      el.setAttribute("data-theme", mode);
                      el.classList.toggle("dark", isDark);
                    };
                    applyTo(document.documentElement);
                    if (themeRoot) {
                      applyTo(document.querySelector(themeRoot));
                    }
                  },
                  { mode: theme, themeRoot: options.themeRoot ?? null }
                );
                await zoomPage.waitForTimeout(60);
              }
              stats.runs++;
              const zoomMeta = {
                url: safeUrl,
                theme,
                viewport: pass.label,
              };
              const zoomSample = await zoomPage.evaluate(
                ({ themeRoot, exemptSel }) => {
                  const clippedControls = [];
                  const overflowingContainers = [];
                  const INTERACTIVE_SEL =
                    'button, input:not([type="hidden"]), select, textarea, a[href], [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]';
                  let visibleControlsCount = 0;
                  for (const el of document.querySelectorAll(INTERACTIVE_SEL)) {
                    const st = getComputedStyle(el);
                    if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) continue;
                    const rect = el.getBoundingClientRect();
                    if (rect.width > 0 && rect.height > 0) visibleControlsCount++;
                  }
                  for (const el of document.querySelectorAll(
                    'button, [role="tab"], [data-slot="button"], [data-slot="tabs-trigger"]'
                  )) {
                    const st = getComputedStyle(el);
                    if (st.display === "none" || st.visibility === "hidden") continue;
                    const rect = el.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) continue;
                    const clipsX = st.overflowX === "hidden" || st.overflowX === "clip";
                    const clipsY = st.overflowY === "hidden" || st.overflowY === "clip";
                    if (
                      (clipsX && el.scrollWidth > el.clientWidth + 1) ||
                      (clipsY && el.scrollHeight > el.clientHeight + 2)
                    ) {
                      clippedControls.push({
                        selector: `${el.tagName.toLowerCase()}[data-slot="${el.getAttribute("data-slot") ?? ""}"]`,
                        text: el.textContent?.trim() ?? "",
                        scrollWidth: el.scrollWidth,
                        clientWidth: el.clientWidth,
                        scrollHeight: el.scrollHeight,
                        clientHeight: el.clientHeight,
                      });
                    }
                  }

                  // Detect non-exempt inner scroll/clip containers trapping horizontal overflow during reflow
                  const SKIP_CONTAINER_TAGS = new Set([
                    "INPUT",
                    "TEXTAREA",
                    "SELECT",
                    "BUTTON",
                    "SVG",
                    "CANVAS",
                    "IFRAME",
                    "VIDEO",
                    "AUDIO",
                    "IMG",
                    "SCRIPT",
                    "STYLE",
                  ]);
                  const overflowingNodes = [];
                  for (const el of document.body.querySelectorAll("*")) {
                    if (SKIP_CONTAINER_TAGS.has(el.tagName)) continue;
                    const st = getComputedStyle(el);
                    if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) continue;
                    if (st.textOverflow === "ellipsis") continue;
                    const ovX = st.overflowX;
                    if (ovX !== "hidden" && ovX !== "clip" && ovX !== "auto" && ovX !== "scroll") continue;
                    if (el.clientWidth < 40 || el.clientHeight < 10) continue;
                    if (el.scrollWidth <= el.clientWidth + 2) continue;
                    if (el.matches(exemptSel) || el.closest(exemptSel)) continue;
                    // If the only wide descendant causing overflow is an explicitly exempt 2D element, allow it
                    const elRect = el.getBoundingClientRect();
                    const exemptChild = el.querySelector(exemptSel);
                    if (exemptChild) {
                      let hasNonExemptOverflow = false;
                      for (const child of el.children) {
                        if (child.matches(exemptSel) || child.querySelector(exemptSel)) continue;
                        const cr = child.getBoundingClientRect();
                        if (cr.right > elRect.right + 2 || child.scrollWidth > el.clientWidth + 2) {
                          hasNonExemptOverflow = true;
                          break;
                        }
                      }
                      if (!hasNonExemptOverflow) continue;
                    }
                    overflowingNodes.push({ el, ovX });
                  }
                  // Keep innermost overflowing containers to avoid cascading ancestor noise
                  for (const item of overflowingNodes) {
                    const hasInnerOverflowing = overflowingNodes.some(
                      (other) => other.el !== item.el && item.el.contains(other.el)
                    );
                    if (hasInnerOverflowing) continue;
                    const slot = item.el.getAttribute("data-slot");
                    const id = item.el.id ? `#${item.el.id}` : "";
                    overflowingContainers.push({
                      selector: `${item.el.tagName.toLowerCase()}${id}${slot ? `[data-slot="${slot}"]` : ""}`,
                      overflowX: item.ovX,
                      scrollWidth: item.el.scrollWidth,
                      clientWidth: item.el.clientWidth,
                    });
                  }

                  const targetRoot =
                    (themeRoot ? document.querySelector(themeRoot) : null) ?? document.documentElement;
                  const surfaceEl =
                    (themeRoot ? document.querySelector(themeRoot) : null) ??
                    document.querySelector("main") ??
                    document.body;
                  const rootStyle = getComputedStyle(targetRoot);
                  const surfaceStyle = getComputedStyle(surfaceEl);
                  const bodyStyle = getComputedStyle(document.body);
                  const readVar = (st, name) => st.getPropertyValue(name).trim();
                  const mainEl = document.querySelector("main");
                  const totalControls = Math.max(1, visibleControlsCount);
                  const nestedScopes = [];
                  for (const el of document.body.querySelectorAll("[data-theme]")) {
                    if (themeRoot && el.matches(themeRoot)) continue;
                    const val = el.getAttribute("data-theme")?.trim();
                    if (!val) continue;
                    const st = getComputedStyle(el);
                    if (st.display === "none" || st.visibility === "hidden") continue;
                    const count = el.querySelectorAll(INTERACTIVE_SEL).length;
                    const wrapsMain = Boolean(mainEl && (el === mainEl || el.contains(mainEl)));
                    const id = el.id ? `#${el.id}` : "";
                    const slot = el.getAttribute("data-slot");
                    nestedScopes.push({
                      selector: `${el.tagName.toLowerCase()}${id}${slot ? `[data-slot="${slot}"]` : ""}[data-theme="${val}"]`,
                      theme: val,
                      controlShare: count / totalControls,
                      wrapsMain,
                    });
                  }
                  return {
                    layout: {
                      scrollWidth: document.documentElement.scrollWidth,
                      clientWidth: document.documentElement.clientWidth,
                      clippedControls,
                      overflowingContainers,
                      visibleControlsCount,
                    },
                    signature: {
                      colorScheme: surfaceStyle.colorScheme || rootStyle.colorScheme,
                      background:
                        readVar(surfaceStyle, "--background") ||
                        readVar(rootStyle, "--background") ||
                        bodyStyle.backgroundColor,
                      foreground:
                        readVar(surfaceStyle, "--foreground") ||
                        readVar(rootStyle, "--foreground") ||
                        bodyStyle.color,
                      primary: readVar(surfaceStyle, "--primary") || readVar(rootStyle, "--primary") || "",
                      card: readVar(surfaceStyle, "--card") || readVar(rootStyle, "--card") || "",
                      accent: readVar(surfaceStyle, "--accent") || readVar(rootStyle, "--accent") || "",
                    },
                    nestedScopes,
                  };
                },
                {
                  themeRoot: options.themeRoot ?? null,
                  exemptSel: REFLOW_EXEMPT_CONTAINER_SELECTOR,
                }
              );

              violations.push(
                ...tagViolations(
                  evaluateOverflowAndClipping({
                    ...zoomSample.layout,
                    minControls,
                  }),
                  zoomMeta
                )
              );
              violations.push(
                ...tagViolations(
                  evaluateThemePaletteSignature(
                    theme,
                    zoomSample.signature,
                    zoomSeenPaletteSignatures,
                    expectedSignatures
                  ),
                  zoomMeta
                )
              );
              violations.push(
                ...tagViolations(evaluateNestedThemeOverride(theme, zoomSample.nestedScopes), zoomMeta)
              );
            }
            for (const errMsg of zoomPageErrors) {
              violations.push({
                url: safeUrl,
                theme: zoomConfig.themes[0] ?? themes[0],
                viewport: pass.label,
                rule: "page-error",
                selector: "window",
                message: `Uncaught page error during zoom reflow: ${errMsg}`,
              });
            }
          } finally {
            await zoomContext.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
  }

  stats.violationsCount = violations.length;
  return {
    ok: violations.length === 0,
    urls: urls.map(sanitizeAuditUrl),
    themes,
    viewports: viewports.map((v) => v.label),
    zoom: zoomPercent,
    zoomEnabled: zoomConfig.enabled,
    skipAxe,
    snapshots,
    stats,
    violations,
  };
}
