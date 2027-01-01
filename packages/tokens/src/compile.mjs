#!/usr/bin/env node
/**
 * Single-Source Cross-Platform Design Token Compiler for @tabula-ui/tokens.
 *
 * Zero external dependencies.
 *
 * Inputs (packages/tokens/src/):
 *   - catalog.json   (5 paired schemes / 10 canonical modes + TerminalInk)
 *   - scales.json    (radii, spacing, motion, density, z-index, containers, typography, layout)
 *   - fonts.css      (0 KB local() CJK virtual fonts, 82% + 18% = 100%, :lang() routing)
 *   - gv-layer.css   (Layers 3–4 --gv-* platform/host overrides & .gv-* primitives)
 *
 * Outputs (packages/tokens/dist/):
 *   - contrast-pairs.json
 *   - web/tokens.css
 *   - web/fonts.css
 *   - web/palettes.json
 *   - sidecar/gv-tokens.css  (with deterministic SHA-256 integrity header)
 *   - swift/TabulaTokens.swift
 *   - kotlin/TabulaTokens.kt
 *   - winui/TabulaThemes.xaml
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = __dirname;
const DIST_DIR = path.join(PKG_ROOT, "dist");

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;

export const CANONICAL_MODE_IDS = [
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

const BORDER_RAMP_ALPHA = {
  light: {
    "border-subtle": 0.045,
    border: 0.07,
    "border-hover": 0.14,
    "border-strong": 0.14,
    field: 0.14,
    "border-focus": 0.28,
    "border-field": 0.13,
    "border-field-hover": 0.22,
    "border-field-focus": 0.36,
    "sidebar-border": 0.045,
  },
  dark: {
    "border-subtle": 0.05,
    border: 0.075,
    "border-hover": 0.14,
    "border-strong": 0.14,
    field: 0.14,
    "border-focus": 0.28,
    "border-field": 0.12,
    "border-field-hover": 0.20,
    "border-field-focus": 0.34,
    "sidebar-border": 0.05,
  },
};

function readJson(absPath) {
  return JSON.parse(readFileSync(absPath, "utf8"));
}

function writeText(absPath, content) {
  mkdirSync(path.dirname(absPath), { recursive: true });
  writeFileSync(absPath, content, "utf8");
}

function toHexByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .toUpperCase()
    .padStart(2, "0");
}

export function parseRgbTriplet(triplet) {
  const parts = String(triplet).trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw new Error(`Invalid borderInk RGB triplet: ${String(triplet)}`);
  }
  return { r: parts[0], g: parts[1], b: parts[2] };
}

export function rgbaToHex8(r, g, b, alpha01) {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}${toHexByte(alpha01 * 255)}`;
}

/** Parse #RRGGBB or #RRGGBBAA into { r, g, b, a } bytes (0..255). */
export function parseHexRGBA(hex) {
  if (typeof hex !== "string" || !HEX_COLOR_RE.test(hex)) {
    throw new Error(`Invalid hex color: ${String(hex)}`);
  }
  const raw = hex.slice(1);
  return {
    r: parseInt(raw.slice(0, 2), 16),
    g: parseInt(raw.slice(2, 4), 16),
    b: parseInt(raw.slice(4, 6), 16),
    a: raw.length === 8 ? parseInt(raw.slice(6, 8), 16) : 255,
  };
}

/** Convert #RRGGBB or #RRGGBBAA -> #AARRGGBB (uppercase). */
export function toArgbHex(hex) {
  const { r, g, b, a } = parseHexRGBA(hex);
  return `#${toHexByte(a)}${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

/** Convert #RRGGBB or #RRGGBBAA -> Kotlin 0xAARRGGBBL literal. */
export function toKotlinArgbLiteral(hex) {
  const { r, g, b, a } = parseHexRGBA(hex);
  return `0x${toHexByte(a)}${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}L`;
}

/** Convert #RRGGBBAA to CSS rgba(r, g, b, a) or return #RRGGBB unchanged. */
export function hexToCssValue(hex) {
  const { r, g, b, a } = parseHexRGBA(hex);
  if (a === 255 && hex.length === 7) return hex.toUpperCase();
  const alphaStr = Number((a / 255).toFixed(4)).toString();
  return `rgba(${r}, ${g}, ${b}, ${alphaStr})`;
}

export function toCamel(name) {
  return name.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase());
}

export function toPascal(name) {
  const c = toCamel(name);
  return c.charAt(0).toUpperCase() + c.slice(1);
}

/**
 * Resolve complete flat hex palette (#RRGGBB / #RRGGBBAA) for a mode,
 * merging explicit colors with the deterministic soft neutral border ramp.
 */
export function resolveModePalette(mode) {
  const { r, g, b } = parseRgbTriplet(mode.borderInk);
  const rampSpec = BORDER_RAMP_ALPHA[mode.scheme];
  if (!rampSpec) {
    throw new Error(`Mode ${mode.id}: invalid scheme "${mode.scheme}"`);
  }

  const resolved = {};
  for (const [k, v] of Object.entries(mode.colors)) {
    if (typeof v !== "string" || !HEX_COLOR_RE.test(v)) {
      throw new Error(`Mode ${mode.id}: token "${k}" invalid hex color: ${String(v)}`);
    }
    resolved[k] = v.toUpperCase();
  }
  for (const [k, alpha] of Object.entries(rampSpec)) {
    resolved[k] = rgbaToHex8(r, g, b, alpha);
  }
  return resolved;
}

export function validateCatalog(catalog) {
  const resolvedModes = {};
  let expectedKeys = null;

  for (const modeId of CANONICAL_MODE_IDS) {
    const mode = catalog.modes?.[modeId];
    if (!mode) {
      throw new Error(`Catalog missing canonical mode "${modeId}"`);
    }
    const palette = resolveModePalette(mode);
    const keys = Object.keys(palette).sort();
    if (!expectedKeys) {
      expectedKeys = keys;
    } else if (keys.length !== expectedKeys.length || keys.some((k, i) => k !== expectedKeys[i])) {
      const missing = expectedKeys.filter((k) => !keys.includes(k));
      const extra = keys.filter((k) => !expectedKeys.includes(k));
      throw new Error(`Mode "${modeId}" key mismatch. missing=[${missing}] extra=[${extra}]`);
    }
    resolvedModes[modeId] = palette;
  }

  for (const [k, v] of Object.entries(catalog.terminal)) {
    if (typeof v !== "string" || !HEX_COLOR_RE.test(v)) {
      throw new Error(`Terminal token "${k}" invalid hex color: ${String(v)}`);
    }
  }

  return { resolvedModes, tokenKeys: expectedKeys };
}

// --- Contrast Pairs Generation ---

export function generateContrastPairsJson(catalog, resolvedModes) {
  const hosts4 = ["background", "card", "surface", "popover"];
  const hosts5 = ["background", "card", "surface", "popover", "accent"];

  const textPairs = [
    // Primary body & surface ink
    { on: "foreground", ground: "background" },
    { on: "foreground", ground: "surface" },
    { on: "foreground", ground: "card" },
    { on: "foreground", ground: "popover" },
    { on: "foreground", ground: "composer" },
    { on: "foreground", ground: "muted" },
    { on: "foreground", ground: "accent" },
    { on: "card-foreground", ground: "card" },
    { on: "popover-foreground", ground: "popover" },
    { on: "secondary-foreground", ground: "secondary" },
    { on: "muted-foreground", ground: "background" },
    { on: "muted-foreground", ground: "surface" },
    { on: "muted-foreground", ground: "card" },
    { on: "muted-foreground", ground: "popover" },
    { on: "muted-foreground", ground: "composer" },
    { on: "muted-foreground", ground: "muted" },
    { on: "accent-foreground", ground: "background" },
    { on: "accent-foreground", ground: "surface" },
    { on: "accent-foreground", ground: "card" },
    { on: "accent-foreground", ground: "accent" },
    // Solid buttons (rest + hover/busy)
    { on: "primary-foreground", ground: "primary" },
    { on: "primary-foreground", ground: "primary-busy" },
    { on: "destructive-foreground", ground: "destructive-fill" },
    { on: "btn-secondary-fg", ground: "btn-secondary-bg" },
    { on: "btn-secondary-fg", ground: "btn-secondary-hover" },
    // Tooltip & sidebar
    { on: "tooltip-fg", ground: "tooltip-bg" },
    { on: "sidebar-foreground", ground: "sidebar" },
    { on: "sidebar-accent-foreground", ground: "sidebar-accent" },
    { on: "sidebar-primary-foreground", ground: "sidebar-primary" },
  ];

  // Links, semantic text, tonal buttons, chips, and destructive menu items across all 4 host surfaces
  for (const h of hosts4) {
    textPairs.push(
      { on: "link-fg", ground: h },
      { on: "link-hover-fg", ground: h },
      { on: "destructive", ground: h },
      { on: "danger-fg", ground: h },
      { on: "danger-fg", over: "danger-soft", ground: h },
      { on: "ok", ground: h },
      { on: "warn", ground: h },
      { on: "info", ground: h },
      { on: "btn-tonal-fg", over: "btn-tonal-bg", ground: h },
      { on: "btn-tonal-fg", over: "btn-tonal-hover", ground: h },
      { on: "btn-danger-fg", over: "btn-danger-bg", ground: h },
      { on: "btn-danger-fg", over: "btn-danger-hover", ground: h },
      { on: "btn-chip-hover-fg", over: "btn-chip-hover-bg", ground: h },
      { on: "chip-selected-fg", over: "chip-selected-bg", ground: h }
    );
  }

  const badgePairs = [];
  for (const tone of ["ok", "warn", "danger", "info", "purple"]) {
    for (const h of hosts4) {
      badgePairs.push({
        on: `badge-${tone}-fg`,
        over: `badge-${tone}-bg`,
        ground: h,
      });
    }
  }

  const focusBloomPairs = [];
  for (const bloom of ["focus-bloom-accent", "focus-bloom-destructive", "focus-bloom-neutral"]) {
    for (const h of hosts4) {
      focusBloomPairs.push({ on: bloom, ground: h });
    }
  }

  const switchPairs = [];
  for (const h of hosts5) {
    switchPairs.push(
      { on: "switch-track-off", ground: h },
      { on: "switch-track-on", ground: h }
    );
  }
  switchPairs.push(
    { on: "switch-thumb", ground: "switch-track-off" },
    { on: "switch-thumb", ground: "switch-track-on" }
  );

  const partPairs = [];
  for (const h of hosts4) {
    partPairs.push(
      { on: "border-control", ground: h },
      { on: "border-control-hover", ground: h },
      { on: "input", ground: h },
      { on: "ring", ground: h }
    );
  }
  partPairs.push(
    { on: "primary", ground: "background" },
    { on: "primary", ground: "composer" },
    { on: "destructive-fill", ground: "background" },
    { on: "destructive-fill", ground: "card" }
  );

  const washiBorderHex = resolvedModes.washi.border;
  const rgba = parseHexRGBA(washiBorderHex);

  return {
    schema: "tabula-contrast-pairs.v1",
    groups: {
      textPairs: {
        minRatio: 4.5,
        wcag: "1.4.3",
        pairs: textPairs,
      },
      badgePairs: {
        minRatio: 4.5,
        wcag: "1.4.3",
        pairs: badgePairs,
      },
      focusBloomPairs: {
        minRatio: 3.0,
        wcag: "1.4.11",
        pairs: focusBloomPairs,
      },
      switchPairs: {
        minRatio: 3.0,
        wcag: "1.4.11",
        pairs: switchPairs,
      },
      partPairs: {
        minRatio: 3.0,
        wcag: "1.4.11",
        pairs: partPairs,
      },
    },
    terminalInk: catalog.terminal.ink,
    terminalPairs: catalog.terminalPairs,
    goldenVectors: {
      contrast: [
        { a: "#000000", b: "#FFFFFF", expected: 21.0, tolerance: 0.01 },
        { a: "#FFFFFF", b: "#000000", expected: 21.0, tolerance: 0.01 },
        { a: "#777777", b: "#777777", expected: 1.0, tolerance: 0.01 },
        { a: "#767676", b: "#FFFFFF", expected: 4.54, tolerance: 0.01 },
      ],
      over: [
        { top: "#ffffff", ground: "#000000", expected: "#ffffff" },
        { top: "#ffffff80", ground: "#000000", expected: "#808080" },
        { top: "#00000000", ground: "#123456", expected: "#123456" },
        { top: "#ff0000ff", ground: "#123456", expected: "#ff0000" },
      ],
      alphaBorder: {
        token: "border",
        css: washiBorderHex,
        argbHex: toArgbHex(washiBorderHex),
        kotlinLiteral: toKotlinArgbLiteral(washiBorderHex),
        rgbaBytes: rgba,
        swiftNormalized: {
          r: rgba.r / 255,
          g: rgba.g / 255,
          b: rgba.b / 255,
          a: rgba.a / 255,
        },
      },
    },
  };
}

// --- Web palettes.json (preserving #RRGGBBAA alpha!) ---

export function generateWebPalettesJson(catalog, resolvedModes) {
  const aliases = {};
  for (const modeId of CANONICAL_MODE_IDS) {
    const mode = catalog.modes[modeId];
    for (const alias of mode.aliases ?? []) {
      aliases[alias] = modeId;
    }
  }
  return {
    schema: "tabula-web-palettes.v1",
    defaultScheme: catalog.defaultScheme,
    defaultLightMode: "washi",
    defaultDarkMode: "sumi",
    schemes: catalog.schemes,
    aliases,
    light: resolvedModes.washi,
    dark: resolvedModes.sumi,
    modes: resolvedModes,
  };
}

// --- Web tokens.css ---

function formatModeCssDeclarations(mode, resolvedPalette, catalog, indent = "  ") {
  const lines = [];
  const ramp = BORDER_RAMP_ALPHA[mode.scheme];

  lines.push(`${indent}color-scheme: ${mode.scheme};`);

  // Soft neutral border ramp (Section 1.1 locked invariant)
  lines.push(`${indent}--border-ink: ${mode.borderInk};`);
  lines.push(`${indent}--border-subtle: rgb(var(--border-ink) / ${ramp["border-subtle"]});`);
  lines.push(`${indent}--border: rgb(var(--border-ink) / ${ramp.border});`);
  lines.push(`${indent}--border-hover: rgb(var(--border-ink) / ${ramp["border-hover"]});`);
  lines.push(`${indent}--border-strong: rgb(var(--border-ink) / ${ramp["border-strong"]});`);
  lines.push(`${indent}--field: rgb(var(--border-ink) / ${ramp.field});`);
  lines.push(`${indent}--border-focus: rgb(var(--border-ink) / ${ramp["border-focus"]});`);
  lines.push(`${indent}--border-field: rgb(var(--border-ink) / ${ramp["border-field"]});`);
  lines.push(`${indent}--border-field-hover: rgb(var(--border-ink) / ${ramp["border-field-hover"]});`);
  lines.push(`${indent}--border-field-focus: rgb(var(--border-ink) / ${ramp["border-field-focus"]});`);
  lines.push(`${indent}--sidebar-border: var(--border-subtle);`);

  // All non-ramp color roles emitted with exact resolved hex / rgba values
  const rampKeys = new Set(Object.keys(ramp));
  for (const [k, hex] of Object.entries(resolvedPalette)) {
    if (rampKeys.has(k)) continue;
    lines.push(`${indent}--${k}: ${hexToCssValue(hex)};`);
  }

  // Convenience aliases
  lines.push(`${indent}--switch-track: var(--switch-track-off);`);
  lines.push(`${indent}--focus-halo: var(--focus-ring);`);
  lines.push(`${indent}--tb-focus-ring: var(--focus-ring);`);
  lines.push(`${indent}--tb-composer-border-focus: var(--border-focus);`);
  lines.push(`${indent}--btn-primary-bg: var(--primary);`);
  lines.push(`${indent}--btn-primary-hover: var(--primary-busy);`);
  lines.push(`${indent}--btn-primary-fg: var(--primary-foreground);`);
  lines.push(`${indent}--btn-chip-border: var(--border);`);
  lines.push(`${indent}--gv-surface-canvas: var(--background);`);

  // Shadows
  lines.push(`${indent}--tb-shadow-xs: ${mode.shadows.xs};`);
  lines.push(`${indent}--tb-shadow-field: ${mode.shadows.field};`);
  lines.push(`${indent}--tb-shadow-field-hover: ${mode.shadows.fieldHover};`);
  lines.push(`${indent}--tb-shadow-field-focus: ${mode.shadows.fieldFocus};`);
  lines.push(`${indent}--tb-shadow-card: ${mode.shadows.card};`);
  lines.push(`${indent}--tb-shadow-composer: ${mode.shadows.composer};`);
  lines.push(`${indent}--tb-shadow-popover: ${mode.shadows.popover};`);
  lines.push(`${indent}--tb-shadow-modal: ${mode.shadows.modal};`);
  lines.push(`${indent}--shadow-xs: var(--tb-shadow-xs);`);
  lines.push(`${indent}--shadow-field: var(--tb-shadow-field);`);
  lines.push(`${indent}--shadow-field-hover: var(--tb-shadow-field-hover);`);
  lines.push(`${indent}--shadow-field-focus: var(--tb-shadow-field-focus);`);
  lines.push(`${indent}--shadow-card: var(--tb-shadow-card);`);
  lines.push(`${indent}--shadow-composer: var(--tb-shadow-composer);`);
  lines.push(`${indent}--shadow-popover: var(--tb-shadow-popover);`);
  lines.push(`${indent}--shadow-modal: var(--tb-shadow-modal);`);
  lines.push(`${indent}--btn-primary-shadow: ${mode.shadows.btnPrimary};`);
  lines.push(`${indent}--btn-danger-solid-shadow: ${mode.shadows.btnDanger};`);

  // Swatches matched to light/dark appearance
  const swatchSuffix = mode.scheme === "dark" ? "dark" : "light";
  for (const s of catalog.schemes) {
    lines.push(`${indent}--swatch-${s.id}: var(--swatch-${s.id}-${swatchSuffix});`);
  }

  return lines.join("\n");
}

function buildThemeInlineBridge(tokenKeys, scales) {
  const lines = ["@theme inline {"];
  for (const k of tokenKeys) {
    lines.push(`  --color-${k}: var(--${k});`);
  }
  lines.push("  --color-switch-track: var(--switch-track);");
  lines.push("  --color-terminal-ink: var(--terminal-ink);");
  lines.push("  --color-terminal-fg: var(--terminal-fg);");
  lines.push("  --color-terminal-muted: var(--terminal-muted);");
  lines.push("  --color-terminal-cyan: var(--terminal-cyan);");
  lines.push("  --color-terminal-ok: var(--terminal-ok);");
  lines.push("  --color-terminal-run: var(--terminal-run);");
  lines.push("  --color-terminal-fail: var(--terminal-fail);");
  lines.push("  --color-terminal-idle: var(--terminal-idle);");
  lines.push("  --color-terminal-rule: var(--terminal-rule-plain);");
  lines.push("  --color-terminal-surface: var(--terminal-close-ground);");
  lines.push("  --color-terminal-hover: var(--terminal-close-ground-hover);");

  for (const k of Object.keys(scales.radii)) {
    if (k === "radius") continue;
    lines.push(`  --${k}: var(--tb-${k});`);
  }
  // Tailwind CSS v4 stock container keys (--container-sm/md/lg/xl) must never be
  // shadowed or assigned var(...), or Tailwind v4 silently drops @sm:/@max-md: variants.
  // Namespace Tabula's container scale under --container-tb-* with literal lengths, and
  // expose non-colliding custom container keys (prose, form) as literal lengths too.
  const tailwindStockContainers = new Set([
    "container-sm",
    "container-md",
    "container-lg",
    "container-xl",
  ]);
  for (const [k, v] of Object.entries(scales.containers)) {
    const suffix = k.startsWith("container-") ? k.slice("container-".length) : k;
    lines.push(`  --container-tb-${suffix}: ${v};`);
    if (!tailwindStockContainers.has(k)) {
      lines.push(`  --${k}: ${v};`);
    }
  }
  lines.push("  --shadow-xs: var(--tb-shadow-xs);");
  lines.push("  --shadow-field: var(--tb-shadow-field);");
  lines.push("  --shadow-field-hover: var(--tb-shadow-field-hover);");
  lines.push("  --shadow-field-focus: var(--tb-shadow-field-focus);");
  lines.push("  --shadow-card: var(--tb-shadow-card);");
  lines.push("  --shadow-composer: var(--tb-shadow-composer);");
  lines.push("  --shadow-popover: var(--tb-shadow-popover);");
  lines.push("  --shadow-modal: var(--tb-shadow-modal);");
  lines.push("  --font-sans: var(--tb-font-sans);");
  lines.push("  --font-serif: var(--tb-font-serif);");
  lines.push("  --font-kai: var(--tb-font-kai);");
  lines.push("  --font-mono: var(--tb-font-mono);");
  lines.push("  --font-hand: var(--tb-font-hand);");
  lines.push("  --text-micro: var(--tb-text-micro);");
  lines.push("  --text-compact: var(--tb-text-compact);");
  lines.push("  --text-code: var(--tb-text-code);");
  lines.push("  --leading-compact: var(--tb-leading-compact);");
  lines.push("  --leading-bubble: var(--tb-leading-bubble);");
  lines.push("  --tracking-control: var(--tb-tracking-control);");
  lines.push("  --tracking-caps: var(--tb-tracking-caps);");
  lines.push("  --tracking-cjk: var(--tb-tracking-cjk);");
  lines.push("}");
  return lines.join("\n");
}

function splitFontsCss(fontsCss) {
  const marker = "/* Regional CJK Virtual Font Routing";
  const idx = fontsCss.indexOf(marker);
  if (idx === -1) {
    return { fontFaces: fontsCss.trim(), langRules: "" };
  }
  return {
    fontFaces: fontsCss.slice(0, idx).trim(),
    langRules: fontsCss.slice(idx).trim(),
  };
}

export function generateWebCss(catalog, scales, fontsCss, resolvedModes, tokenKeys) {
  const { fontFaces, langRules } = splitFontsCss(fontsCss);

  const scaleLines = [];
  for (const [k, v] of Object.entries(scales.typography)) {
    scaleLines.push(`  --${k}: ${v};`);
  }
  for (const [k, v] of Object.entries(scales.spacing)) {
    scaleLines.push(`  --${k}: ${v};`);
  }
  for (const [k, v] of Object.entries(scales.radii)) {
    if (k !== "radius") {
      scaleLines.push(`  --tb-${k}: ${v};`);
      scaleLines.push(`  --${k}: var(--tb-${k});`);
    } else {
      scaleLines.push(`  --${k}: ${v};`);
    }
  }
  for (const [k, v] of Object.entries(scales.motion)) {
    scaleLines.push(`  --${k}: ${v};`);
  }
  for (const [k, v] of Object.entries(scales.zIndex)) {
    scaleLines.push(`  --${k}: ${v};`);
  }
  const tailwindStockContainers = new Set([
    "container-sm",
    "container-md",
    "container-lg",
    "container-xl",
  ]);
  for (const [k, v] of Object.entries(scales.containers)) {
    scaleLines.push(`  --tb-${k}: ${v};`);
    if (!tailwindStockContainers.has(k)) {
      scaleLines.push(`  --${k}: var(--tb-${k});`);
    }
  }
  for (const [k, v] of Object.entries(scales.density.balanced)) {
    scaleLines.push(`  --${k}: ${v};`);
  }
  for (const [k, v] of Object.entries(scales.layout)) {
    scaleLines.push(`  --${k}: ${v};`);
  }
  for (const s of catalog.schemes) {
    scaleLines.push(`  --swatch-${s.id}-light: ${s.swatchLight};`);
    scaleLines.push(`  --swatch-${s.id}-dark: ${s.swatchDark};`);
  }
  for (const [k, v] of Object.entries(catalog.terminal)) {
    const kebab = k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    scaleLines.push(`  --terminal-${kebab}: ${hexToCssValue(v)};`);
  }

  const blocks = [
    "/* AUTO-GENERATED by @tabula-ui/tokens (src/compile.mjs) — DO NOT EDIT BY HAND. */",
    "/* Source: packages/tokens/src/{catalog.json,scales.json,fonts.css} */",
    "",
    fontFaces,
    "",
    "/* Tier-1 Scales + Default Theme: Washi (Light) */",
    ":root {",
    scaleLines.join("\n"),
    formatModeCssDeclarations(catalog.modes.washi, resolvedModes.washi, catalog, "  "),
    "}",
    "",
    "/* OS Automatic Dark Mode Fallback: Sumi (Dark) */",
    "@media (prefers-color-scheme: dark) {",
    '  :root:not([data-appearance="light"]):not([data-theme]) {',
    formatModeCssDeclarations(catalog.modes.sumi, resolvedModes.sumi, catalog, "    "),
    "  }",
    "}",
    "",
    "/* Explicit Appearance Fallbacks */",
    ':root[data-appearance="light"]:not([data-theme]),',
    '[data-appearance="light"]:not([data-theme]) {',
    formatModeCssDeclarations(catalog.modes.washi, resolvedModes.washi, catalog, "  "),
    "}",
    "",
    ':root[data-appearance="dark"]:not([data-theme]),',
    '[data-appearance="dark"]:not([data-theme]) {',
    formatModeCssDeclarations(catalog.modes.sumi, resolvedModes.sumi, catalog, "  "),
    "}",
  ];

  for (const modeId of CANONICAL_MODE_IDS) {
    const mode = catalog.modes[modeId];
    const ids = [modeId, ...(mode.aliases ?? [])];
    const selectors = ids.flatMap((id) => [`:root[data-theme="${id}"]`, `[data-theme="${id}"]`]);
    blocks.push(
      "",
      `/* Canonical Mode: ${mode.name} (${mode.scheme}) */`,
      `${selectors.join(",\n")} {`,
      formatModeCssDeclarations(mode, resolvedModes[modeId], catalog, "  "),
      "}"
    );
  }

  blocks.push("", "/* Density Modes */");
  for (const [densityId, vars] of Object.entries(scales.density)) {
    const decls = Object.entries(vars)
      .map(([k, v]) => `  --${k}: ${v};`)
      .join("\n");
    blocks.push(`[data-density="${densityId}"] {\n${decls}\n}`);
  }

  blocks.push(
    "",
    "/* Motion Accessibility */",
    "@media (prefers-reduced-motion: reduce) {",
    "  :root {",
    "    --duration-instant: 0ms;",
    "    --duration-fast: 0ms;",
    "    --duration-normal: 0ms;",
    "    --duration-slow: 0ms;",
    "  }",
    "}",
    "",
    langRules,
    "",
    buildThemeInlineBridge(tokenKeys, scales)
  );

  return `${blocks.join("\n")}\n`;
}

// --- Sidecar gv-tokens.css (Self-contained Layers 0–4 + SHA-256 header) ---

function formatGvThemeDecls(mode, p, indent = "  ") {
  const ramp = BORDER_RAMP_ALPHA[mode.scheme];
  const isDark = mode.scheme === "dark";
  const surfaceHover = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.05)";
  const accentText = p["link-fg"];

  const entries = [
    ["color-scheme", mode.scheme, true],
    ["--gv-border-ink", mode.borderInk],
    ["--gv-surface-canvas-opaque", `var(--gv-host-canvas, ${p.background})`],
    ["--gv-surface-canvas", "var(--gv-surface-canvas-opaque)"],
    ["--gv-surface-card", `var(--gv-host-surface-low, ${p.card})`],
    ["--gv-surface-subtle", `var(--gv-host-surface-high, ${p.surface})`],
    ["--gv-surface-secondary", p.secondary],
    ["--gv-surface-code", p["surface-code"]],
    ["--gv-surface-hover", surfaceHover],
    ["--gv-surface-sticky", "color-mix(in srgb, var(--gv-surface-canvas-opaque) 92%, transparent)"],
    ["--gv-field-bg", p["field-bg"]],
    ["--gv-fg", `var(--gv-host-fg, ${p.foreground})`],
    ["--gv-fg-secondary", p["secondary-foreground"]],
    ["--gv-fg-muted", p["muted-foreground"]],
    ["--gv-border-subtle", `rgb(var(--gv-border-ink) / ${ramp["border-subtle"]})`],
    ["--gv-border", `var(--gv-host-border, rgb(var(--gv-border-ink) / ${ramp.border}))`],
    ["--gv-border-hover", `rgb(var(--gv-border-ink) / ${ramp["border-hover"]})`],
    ["--gv-border-strong", `rgb(var(--gv-border-ink) / ${ramp["border-strong"]})`],
    ["--gv-field", `rgb(var(--gv-border-ink) / ${ramp.field})`],
    ["--gv-border-focus", `rgb(var(--gv-border-ink) / ${ramp["border-focus"]})`],
    ["--gv-border-field", `rgb(var(--gv-border-ink) / ${ramp["border-field"]})`],
    ["--gv-border-field-hover", `rgb(var(--gv-border-ink) / ${ramp["border-field-hover"]})`],
    ["--gv-border-field-focus", `rgb(var(--gv-border-ink) / ${ramp["border-field-focus"]})`],
    ["--gv-border-control", hexToCssValue(p["border-control"])],
    ["--gv-border-control-hover", hexToCssValue(p["border-control-hover"])],
    ["--gv-ring", hexToCssValue(p["focus-bloom-accent"])],
    ["--gv-focus-bloom-accent", hexToCssValue(p["focus-bloom-accent"])],
    ["--gv-focus-bloom-destructive", hexToCssValue(p["focus-bloom-destructive"])],
    ["--gv-focus-bloom-neutral", hexToCssValue(p["focus-bloom-neutral"])],
    ["--gv-accent", `var(--gv-host-accent, ${accentText})`],
    ["--gv-accent-hover", p["link-hover-fg"]],
    ["--gv-accent-tonal-fg", p["btn-tonal-fg"]],
    ["--gv-accent-soft", hexToCssValue(p["btn-tonal-bg"])],
    ["--gv-fg-on-accent", p["primary-foreground"]],
    ["--gv-btn-primary-bg", p.primary],
    ["--gv-btn-primary-hover", p["primary-busy"]],
    ["--gv-btn-primary-fg", p["primary-foreground"]],
    ["--gv-btn-primary-shadow", mode.shadows.btnPrimary],
    ["--gv-btn-secondary-bg", p["btn-secondary-bg"]],
    ["--gv-btn-secondary-hover", p["btn-secondary-hover"]],
    ["--gv-success", p.ok],
    ["--gv-success-soft", hexToCssValue(p["ok-soft"])],
    ["--gv-warning", p.warn],
    ["--gv-warning-soft", hexToCssValue(p["warn-soft"])],
    ["--gv-danger", p["danger-fg"]],
    ["--gv-danger-soft", hexToCssValue(p["danger-soft"])],
    ["--gv-danger-hover", hexToCssValue(p["danger-hover"])],
    ["--gv-info", p.info],
    ["--gv-info-soft", hexToCssValue(p["info-soft"])],
    ["--gv-badge-ok-fg", p["badge-ok-fg"]],
    ["--gv-badge-ok-bg", hexToCssValue(p["badge-ok-bg"])],
    ["--gv-badge-warn-fg", p["badge-warn-fg"]],
    ["--gv-badge-warn-bg", hexToCssValue(p["badge-warn-bg"])],
    ["--gv-badge-danger-fg", p["badge-danger-fg"]],
    ["--gv-badge-danger-bg", hexToCssValue(p["badge-danger-bg"])],
    ["--gv-badge-info-fg", p["badge-info-fg"]],
    ["--gv-badge-info-bg", hexToCssValue(p["badge-info-bg"])],
    ["--gv-badge-purple-fg", p["badge-purple-fg"]],
    ["--gv-badge-purple-bg", hexToCssValue(p["badge-purple-bg"])],
    ["--gv-purple", p["badge-purple-fg"]],
    ["--gv-purple-soft", hexToCssValue(p["badge-purple-bg"])],
    ["--gv-shadow-xs", mode.shadows.xs],
    ["--gv-shadow-field", mode.shadows.field],
    ["--gv-shadow-field-hover", mode.shadows.fieldHover],
    ["--gv-shadow-field-focus", mode.shadows.fieldFocus],
    ["--gv-shadow-composer", mode.shadows.composer],
    ["--gv-shadow-control", mode.shadows.control],
    ["--gv-shadow-popover", mode.shadows.popover],
    ["--gv-shadow-card", mode.shadows.card],
  ];

  return entries.map(([k, v]) => `${indent}${k}: ${v};`).join("\n");
}

export function generateGvTokensCss(catalog, scales, fontsCss, gvLayerCss, resolvedModes) {
  const { fontFaces, langRules } = splitFontsCss(fontsCss);

  const gvScaleDecls = [
    "  color-scheme: light dark;",
    "",
    "  /* Spacing Scale (4px / 8px grid) */",
    "  --gv-space-0: 0px;",
    "  --gv-space-0-5: 2px;",
    "  --gv-space-0-75: 3px;",
    "  --gv-space-1: 4px;",
    "  --gv-space-1-5: 6px;",
    "  --gv-space-2: 8px;",
    "  --gv-space-2-5: 10px;",
    "  --gv-space-3: 12px;",
    "  --gv-space-3-5: 14px;",
    "  --gv-space-4: 16px;",
    "  --gv-space-5: 20px;",
    "  --gv-space-6: 24px;",
    "  --gv-space-7: 28px;",
    "  --gv-space-8: 32px;",
    "  --gv-space-9: 36px;",
    "  --gv-space-10: 40px;",
    "  --gv-space-12: 48px;",
    "",
    "  /* Radii (aligned 1:1 with @tabula-ui/tokens scales.json) */",
    `  --gv-radius-xs: ${scales.radii["radius-xs"]};`,
    `  --gv-radius-sm: ${scales.radii["radius-sm"]};`,
    `  --gv-radius-md: ${scales.radii["radius-md"]};`,
    `  --gv-radius-control: ${scales.radii["radius-control"]};`,
    `  --gv-radius-lg: ${scales.radii["radius-lg"]};`,
    `  --gv-radius-xl: ${scales.radii["radius-surface"]};`,
    `  --gv-radius-surface: ${scales.radii["radius-surface"]};`,
    `  --gv-radius-2xl: ${scales.radii["radius-xl"]};`,
    `  --gv-radius-pill: ${scales.radii["radius-pill"]};`,
    "",
    "  /* Borders, Seamless Focus Blooms & Sizing */",
    "  --gv-border-width: 1px;",
    "  --gv-focus-bloom-w: 2px;",
    "  --gv-focus-bloom-field-w: 1.5px;",
    "  --gv-ring-width: 2px;",
    "  --gv-ring-offset: 0px;",
    "  --gv-ring-spread: 2px;",
    "  --gv-blur-sticky: 12px;",
    "  --gv-dot-size: 8px;",
    "  --gv-scrollbar-size: 6px;",
    "  --gv-control-sm: 28px;",
    "  --gv-control-md: 32px;",
    "  --gv-control-lg: 40px;",
    "  --gv-touch-min: 32px;",
    "  --gv-select-pad-end: 28px;",
    "  --gv-shell-max: 920px;",
    "  --gv-card-max: 420px;",
    "  --gv-grid-stat-min: 160px;",
    "  --gv-grid-kv-min: 220px;",
    "  --gv-msg-min-height: 18px;",
    "",
    "  /* Typography (Geist/SF Latin + Calibrated local() Tabula CJK Fallbacks) */",
    '  --gv-font-cjk-sans: "Tabula Sans";',
    '  --gv-font-cjk-serif: "Tabula Serif";',
    '  --gv-font-cjk-mono: "Tabula Mono";',
    '  --gv-font-sans: var(--font-family, "Geist", var(--gv-font-cjk-sans, "Tabula Sans"), ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);',
    '  --gv-font-mono: var(--editor-font-family, "Geist Mono", var(--gv-font-cjk-mono, "Tabula Mono"), ui-monospace, "SF Mono", Menlo, Consolas, monospace);',
    "  --gv-text-xs: 11px;",
    "  --gv-text-sm: 12px;",
    "  --gv-text-sm-plus: 12.5px;",
    "  --gv-text-md: 13px;",
    "  --gv-text-base: 14px;",
    "  --gv-text-lg: 16px;",
    "  --gv-text-xl: 18px;",
    "  --gv-text-2xl: 20px;",
    "  --gv-text-stat: 22px;",
    "  --gv-leading-tight: 1.25;",
    "  --gv-leading-snug: 1.4;",
    "  --gv-leading-base: 1.55;",
    "  --gv-tracking-tight: -0.01em;",
    "  --gv-tracking-wide: 0.04em;",
    "",
    "  /* Motion (aligned with @tabula-ui/tokens scales.json) */",
    "  --gv-duration-instant: 0ms;",
    `  --gv-duration-fast: ${scales.motion["duration-instant"]};`,
    `  --gv-duration-base: ${scales.motion["duration-fast"]};`,
    `  --gv-duration-slow: ${scales.motion["duration-slow"]};`,
    `  --gv-duration-pulse: ${scales.motion["duration-shimmer"]};`,
    `  --gv-ease-standard: ${scales.motion["ease-standard"]};`,
    `  --gv-ease-out: ${scales.motion["ease-out"]};`,
    `  --gv-scale-press: ${scales.motion["scale-press"]};`,
    "",
    "  /* Z-Index Ladder (aligned with @tabula-ui/tokens scales.json) */",
    `  --gv-z-base: ${scales.zIndex["z-base"]};`,
    `  --gv-z-sticky: ${scales.zIndex["z-sticky"]};`,
    `  --gv-z-dropdown: ${scales.zIndex["z-dropdown"]};`,
    `  --gv-z-modal: ${scales.zIndex["z-modal"]};`,
    `  --gv-z-popover: ${scales.zIndex["z-popover"]};`,
    `  --gv-z-toast: ${scales.zIndex["z-toast"]};`,
    `  --gv-z-tooltip: ${scales.zIndex["z-tooltip"]};`,
    "",
    "  --gv-shadow-none: none;",
  ].join("\n");

  // Named paired themes + sumi emitted BEFORE explicit data-theme="light" and data-theme="dark"
  // so both CSS specificity and static contrast scanners resolve canonical Washi/Sumi cleanly.
  const otherModes = CANONICAL_MODE_IDS.filter((id) => id !== "washi");
  const namedModeBlocks = otherModes.map((modeId) => {
    const mode = catalog.modes[modeId];
    return [
      `/* Named Mode: ${mode.name} (${mode.scheme}) */`,
      `:root[data-theme="${modeId}"],`,
      `[data-theme="${modeId}"] {`,
      formatGvThemeDecls(mode, resolvedModes[modeId], "  "),
      "}",
    ].join("\n");
  });

  const body = [
    "/* ==========================================================================",
    "   Tabula UI Canonical 4-Layer Unified Sidecar Design System (--gv-*)",
    "   AUTO-GENERATED by @tabula-ui/tokens (src/compile.mjs) — DO NOT EDIT BY HAND.",
    "   Layers:",
    "     0. Calibrated CJK Virtual Fonts (Tabula Sans/Serif/Mono, 82%+18%=100%)",
    "     1. Primitive Scale (:root)",
    "     2. 10-Mode WCAG 2.2 AA Semantic Tokens (Washi/Sumi default + 4 paired themes)",
    "     3. Platform & Host Overrides ([data-platform], [data-surface-transparent=\"true\"])",
    "     4. Component Primitives (.gv-*, zero blue focus boxes, 100% logical RTL)",
    "   ========================================================================== */",
    "",
    fontFaces,
    "",
    "/* Layer 1 & 2: Primitive Scale + Washi (Light) Default Semantic Tokens */",
    ":root {",
    gvScaleDecls,
    "",
    formatGvThemeDecls(catalog.modes.washi, resolvedModes.washi, "  "),
    "}",
    "",
    "/* Sumi (Dark) Semantic Tokens — OS Automatic */",
    "@media (prefers-color-scheme: dark) {",
    '  :root:not([data-appearance="light"]):not([data-theme]) {',
    formatGvThemeDecls(catalog.modes.sumi, resolvedModes.sumi, "    "),
    "  }",
    "}",
    "",
    "/* Explicit Appearance Fallbacks */",
    ':root[data-appearance="light"]:not([data-theme]),',
    '[data-appearance="light"]:not([data-theme]) {',
    formatGvThemeDecls(catalog.modes.washi, resolvedModes.washi, "  "),
    "}",
    "",
    ':root[data-appearance="dark"]:not([data-theme]),',
    '[data-appearance="dark"]:not([data-theme]) {',
    formatGvThemeDecls(catalog.modes.sumi, resolvedModes.sumi, "  "),
    "}",
    "",
    ...namedModeBlocks.flatMap((b) => [b, ""]),
    "/* Explicit Light & Washi Theme Overrides */",
    ':root[data-theme="light"],',
    '[data-theme="light"],',
    ':root[data-theme="washi"],',
    '[data-theme="washi"] {',
    formatGvThemeDecls(catalog.modes.washi, resolvedModes.washi, "  "),
    "}",
    "",
    "/* Explicit Dark Theme Override (Sumi) */",
    ':root[data-theme="dark"],',
    '[data-theme="dark"] {',
    formatGvThemeDecls(catalog.modes.sumi, resolvedModes.sumi, "  "),
    "}",
    "",
    langRules,
    "",
    gvLayerCss.trim(),
    "",
  ].join("\n");

  const sha = createHash("sha256").update(body, "utf8").digest("hex");
  return `/* @tabula-ui/tokens gv-tokens.css sha256:${sha} */\n${body}`;
}

// --- Native Scale Extraction (zero drift across Web/Swift/Kotlin/WinUI) ---

function extractNativeScales(scales) {
  const pxNum = (v) => {
    const m = /^([0-9.]+)px$/.exec(String(v).trim());
    return m ? Number(m[1]) : null;
  };
  const msNum = (v) => {
    const m = /^([0-9.]+)ms$/.exec(String(v).trim());
    return m ? Number(m[1]) : null;
  };
  const radii = Object.fromEntries(
    Object.entries(scales.radii)
      .map(([k, v]) => [k.replace(/^radius-?/, "") || "base", pxNum(v)])
      .filter(([, v]) => v !== null)
  );
  const spacing = Object.fromEntries(
    Object.entries(scales.spacing)
      .map(([k, v]) => [k, pxNum(v)])
      .filter(([, v]) => v !== null)
  );
  const durationsMs = Object.fromEntries(
    Object.entries(scales.motion)
      .map(([k, v]) => [k, msNum(v)])
      .filter(([, v]) => v !== null)
  );
  const zIndex = Object.fromEntries(
    Object.entries(scales.zIndex).map(([k, v]) => [k, Number(v)])
  );
  return { radii, spacing, durationsMs, zIndex };
}

// --- Swift Output (dist/swift/TabulaTokens.swift) ---

function swiftRgbaExpr(hex) {
  const { r, g, b, a } = parseHexRGBA(hex);
  const f = (n) => `${n}.0 / 255.0`;
  return `TabulaRGBA(r: ${f(r)}, g: ${f(g)}, b: ${f(b)}, a: ${f(a)}, hex: "${hex}")`;
}

export function generateSwift(catalog, scales, contrast, resolvedModes, tokenKeys) {
  const nativeScales = extractNativeScales(scales);
  const fields = tokenKeys.map((k) => `    public let ${toCamel(k)}: TabulaRGBA`).join("\n");
  const initParams = tokenKeys.map((k) => `        ${toCamel(k)}: TabulaRGBA`).join(",\n");
  const initAssign = tokenKeys.map((k) => `        self.${toCamel(k)} = ${toCamel(k)}`).join("\n");
  const lookupCases = tokenKeys.map((k) => `        case "${k}": return ${toCamel(k)}`).join("\n");

  const paletteLiteral = (palette, extraIndent = "") => {
    const args = tokenKeys
      .map((k) => `${extraIndent}        ${toCamel(k)}: ${swiftRgbaExpr(palette[k])}`)
      .join(",\n");
    return `TabulaPalette(\n${args}\n${extraIndent}    )`;
  };

  const modeDefs = CANONICAL_MODE_IDS.map((id) => {
    const mode = catalog.modes[id];
    return (
      `    public static let ${toCamel(id)} = TabulaMode(\n` +
      `        id: "${id}",\n` +
      `        name: ${JSON.stringify(mode.name)},\n` +
      `        scheme: .${mode.scheme},\n` +
      `        pairId: "${mode.pairId}",\n` +
      `        palette: ${paletteLiteral(resolvedModes[id], "    ")}\n` +
      `    )`
    );
  }).join("\n\n");

  const modeNamesList = CANONICAL_MODE_IDS.map((id) => toCamel(id)).join(", ");

  const schemeDefs = catalog.schemes
    .map(
      (s) =>
        `    public static let ${toCamel(s.id)} = TabulaScheme(\n` +
        `        id: "${s.id}",\n` +
        `        name: ${JSON.stringify(s.name)},\n` +
        `        summary: ${JSON.stringify(s.summary)},\n` +
        `        light: ${toCamel(s.lightMode)},\n` +
        `        dark: ${toCamel(s.darkMode)}\n` +
        `    )`
    )
    .join("\n\n");

  const schemeNamesList = catalog.schemes.map((s) => toCamel(s.id)).join(", ");

  const aliasCases = CANONICAL_MODE_IDS.flatMap((id) =>
    (catalog.modes[id].aliases ?? []).map((a) => `        case "${a}": return ${toCamel(id)}`)
  ).join("\n");

  const terminalDefs = Object.entries(catalog.terminal)
    .map(([k, v]) => `    public static let ${k} = ${swiftRgbaExpr(v)}`)
    .join("\n");

  const radiiDefs = Object.entries(nativeScales.radii)
    .map(([k, v]) => `    public static let radius${toPascal(k)}: Double = ${v}.0`)
    .join("\n");
  const spacingDefs = Object.entries(nativeScales.spacing)
    .map(([k, v]) => `    public static let ${toCamel(k)}: Double = ${v}.0`)
    .join("\n");
  const durationDefs = Object.entries(nativeScales.durationsMs)
    .map(([k, v]) => `    public static let ${toCamel(k)}Ms: Int = ${v}`)
    .join("\n");
  const zDefs = Object.entries(nativeScales.zIndex)
    .map(([k, v]) => `    public static let ${toCamel(k)}: Int = ${v}`)
    .join("\n");

  const swiftPairs = (pairs) =>
    pairs
      .map(
        (p) =>
          `        TabulaContrastPair(on: "${p.on}", over: ${p.over ? `"${p.over}"` : "nil"}, ground: "${p.ground}")`
      )
      .join(",\n");

  return `// AUTO-GENERATED by @tabula-ui/tokens (src/compile.mjs) — DO NOT EDIT BY HAND.
// Source: packages/tokens/src/{catalog.json,scales.json}

import Foundation

public enum TabulaColorScheme: String, Sendable, Hashable, Codable {
    case light
    case dark
}

public struct TabulaRGBA: Sendable, Hashable, Codable {
    public let r: Double
    public let g: Double
    public let b: Double
    public let a: Double
    public let hex: String

    public init(r: Double, g: Double, b: Double, a: Double, hex: String) {
        self.r = r
        self.g = g
        self.b = b
        self.a = a
        self.hex = hex
    }
}

public struct TabulaPalette: Sendable, Hashable, Codable {
${fields}

    public init(
${initParams}
    ) {
${initAssign}
    }

    public subscript(token: String) -> TabulaRGBA? {
        switch token {
${lookupCases}
        default: return nil
        }
    }
}

public struct TabulaMode: Sendable, Hashable, Codable {
    public let id: String
    public let name: String
    public let scheme: TabulaColorScheme
    public let pairId: String
    public let palette: TabulaPalette

    public init(id: String, name: String, scheme: TabulaColorScheme, pairId: String, palette: TabulaPalette) {
        self.id = id
        self.name = name
        self.scheme = scheme
        self.pairId = pairId
        self.palette = palette
    }
}

public struct TabulaScheme: Sendable, Hashable, Codable {
    public let id: String
    public let name: String
    public let summary: String
    public let light: TabulaMode
    public let dark: TabulaMode

    public init(id: String, name: String, summary: String, light: TabulaMode, dark: TabulaMode) {
        self.id = id
        self.name = name
        self.summary = summary
        self.light = light
        self.dark = dark
    }
}

public enum TabulaScales {
${radiiDefs}
${spacingDefs}
${durationDefs}
${zDefs}
}

public enum TabulaTokens {
${modeDefs}

    public static let modes: [TabulaMode] = [${modeNamesList}]

${schemeDefs}

    public static let schemes: [TabulaScheme] = [${schemeNamesList}]

    public static let defaultScheme: TabulaScheme = ${toCamel(catalog.defaultScheme)}

    public static func scheme(id: String) -> TabulaScheme? {
        schemes.first { $0.id == id }
    }

    public static func mode(id: String) -> TabulaMode? {
        if let direct = modes.first(where: { $0.id == id }) {
            return direct
        }
        switch id {
${aliasCases}
        default: return nil
        }
    }
}

public enum TabulaTerminalInk {
${terminalDefs}
}

public struct TabulaContrastPair: Sendable, Hashable, Codable {
    public let on: String
    public let over: String?
    public let ground: String

    public init(on: String, over: String? = nil, ground: String) {
        self.on = on
        self.over = over
        self.ground = ground
    }
}

public enum TabulaContrastPairs {
    public static let textMinRatio: Double = 4.5
    public static let badgeMinRatio: Double = 4.5
    public static let focusBloomMinRatio: Double = 3.0
    public static let switchMinRatio: Double = 3.0
    public static let partMinRatio: Double = 3.0

    public static let textPairs: [TabulaContrastPair] = [
${swiftPairs(contrast.groups.textPairs.pairs)}
    ]

    public static let badgePairs: [TabulaContrastPair] = [
${swiftPairs(contrast.groups.badgePairs.pairs)}
    ]

    public static let focusBloomPairs: [TabulaContrastPair] = [
${swiftPairs(contrast.groups.focusBloomPairs.pairs)}
    ]

    public static let switchPairs: [TabulaContrastPair] = [
${swiftPairs(contrast.groups.switchPairs.pairs)}
    ]
}
`;
}

// --- Kotlin Output (dist/kotlin/TabulaTokens.kt) ---

export function generateKotlin(catalog, scales, contrast, resolvedModes, tokenKeys) {
  const nativeScales = extractNativeScales(scales);
  const fields = tokenKeys.map((k) => `    val ${toCamel(k)}: Long`).join(",\n");
  const lookupMap = tokenKeys.map((k) => `        "${k}" to ${toCamel(k)}`).join(",\n");

  const paletteLiteral = (palette, extraIndent = "") => {
    const args = tokenKeys
      .map((k) => `${extraIndent}        ${toCamel(k)} = ${toKotlinArgbLiteral(palette[k])}`)
      .join(",\n");
    return `TabulaPalette(\n${args}\n${extraIndent}    )`;
  };

  const modeDefs = CANONICAL_MODE_IDS.map((id) => {
    const mode = catalog.modes[id];
    const schemeEnum = mode.scheme === "dark" ? "TabulaColorScheme.Dark" : "TabulaColorScheme.Light";
    return (
      `    val ${toCamel(id)} = TabulaMode(\n` +
      `        id = "${id}",\n` +
      `        name = ${JSON.stringify(mode.name)},\n` +
      `        scheme = ${schemeEnum},\n` +
      `        pairId = "${mode.pairId}",\n` +
      `        palette = ${paletteLiteral(resolvedModes[id], "    ")}\n` +
      `    )`
    );
  }).join("\n\n");

  const modeNamesList = CANONICAL_MODE_IDS.map((id) => toCamel(id)).join(", ");

  const schemeDefs = catalog.schemes
    .map(
      (s) =>
        `    val ${toCamel(s.id)} = TabulaScheme(\n` +
        `        id = "${s.id}",\n` +
        `        name = ${JSON.stringify(s.name)},\n` +
        `        summary = ${JSON.stringify(s.summary)},\n` +
        `        light = ${toCamel(s.lightMode)},\n` +
        `        dark = ${toCamel(s.darkMode)}\n` +
        `    )`
    )
    .join("\n\n");

  const schemeNamesList = catalog.schemes.map((s) => toCamel(s.id)).join(", ");

  const aliasCases = CANONICAL_MODE_IDS.flatMap((id) =>
    (catalog.modes[id].aliases ?? []).map((a) => `            "${a}" -> ${toCamel(id)}`)
  ).join("\n");

  const terminalDefs = Object.entries(catalog.terminal)
    .map(([k, v]) => `    const val ${k}: Long = ${toKotlinArgbLiteral(v)}`)
    .join("\n");

  const radiiDefs = Object.entries(nativeScales.radii)
    .map(([k, v]) => `    const val radius${toPascal(k)}Dp: Float = ${v}f`)
    .join("\n");
  const spacingDefs = Object.entries(nativeScales.spacing)
    .map(([k, v]) => `    const val ${toCamel(k)}Dp: Float = ${v}f`)
    .join("\n");
  const durationDefs = Object.entries(nativeScales.durationsMs)
    .map(([k, v]) => `    const val ${toCamel(k)}Ms: Int = ${v}`)
    .join("\n");
  const zDefs = Object.entries(nativeScales.zIndex)
    .map(([k, v]) => `    const val ${toCamel(k)}: Int = ${v}`)
    .join("\n");

  const ktPairs = (pairs) =>
    pairs
      .map(
        (p) =>
          `        TabulaContrastPair(on = "${p.on}", over = ${p.over ? `"${p.over}"` : "null"}, ground = "${p.ground}")`
      )
      .join(",\n");

  return `// AUTO-GENERATED by @tabula-ui/tokens (src/compile.mjs) — DO NOT EDIT BY HAND.
// Source: packages/tokens/src/{catalog.json,scales.json}
// Color ordering: 0xAARRGGBBL (converted strictly from source #RRGGBB / #RRGGBBAA).

package dev.tabulaui.tokens

enum class TabulaColorScheme {
    Light,
    Dark,
}

data class TabulaPalette(
${fields}
) {
    fun byName(): Map<String, Long> = mapOf(
${lookupMap}
    )
}

data class TabulaMode(
    val id: String,
    val name: String,
    val scheme: TabulaColorScheme,
    val pairId: String,
    val palette: TabulaPalette,
)

data class TabulaScheme(
    val id: String,
    val name: String,
    val summary: String,
    val light: TabulaMode,
    val dark: TabulaMode,
)

object TabulaScales {
${radiiDefs}
${spacingDefs}
${durationDefs}
${zDefs}
}

object TabulaTokens {
${modeDefs}

    val modes: List<TabulaMode> = listOf(${modeNamesList})

${schemeDefs}

    val schemes: List<TabulaScheme> = listOf(${schemeNamesList})

    val defaultScheme: TabulaScheme = ${toCamel(catalog.defaultScheme)}

    fun scheme(id: String): TabulaScheme? = schemes.firstOrNull { it.id == id }

    fun mode(id: String): TabulaMode? =
        modes.firstOrNull { it.id == id } ?: when (id) {
${aliasCases}
            else -> null
        }
}

object TabulaTerminalInk {
${terminalDefs}
}

data class TabulaContrastPair(val on: String, val over: String? = null, val ground: String)

object TabulaContrastPairs {
    const val TEXT_MIN_RATIO: Double = 4.5
    const val BADGE_MIN_RATIO: Double = 4.5
    const val FOCUS_BLOOM_MIN_RATIO: Double = 3.0
    const val SWITCH_MIN_RATIO: Double = 3.0
    const val PART_MIN_RATIO: Double = 3.0

    val textPairs: List<TabulaContrastPair> = listOf(
${ktPairs(contrast.groups.textPairs.pairs)}
    )

    val badgePairs: List<TabulaContrastPair> = listOf(
${ktPairs(contrast.groups.badgePairs.pairs)}
    )

    val focusBloomPairs: List<TabulaContrastPair> = listOf(
${ktPairs(contrast.groups.focusBloomPairs.pairs)}
    )

    val switchPairs: List<TabulaContrastPair> = listOf(
${ktPairs(contrast.groups.switchPairs.pairs)}
    )
}
`;
}

// --- WinUI XAML Output (dist/winui/TabulaThemes.xaml) ---

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function generateWinuiXaml(catalog, scales, resolvedModes, tokenKeys) {
  const nativeScales = extractNativeScales(scales);

  const colorAndBrushLines = (palette, indent) =>
    tokenKeys
      .map((k) => {
        const pascal = toPascal(k);
        const argb = toArgbHex(palette[k]);
        return (
          `${indent}<Color x:Key="Tabula${pascal}Color">${argb}</Color>\n` +
          `${indent}<SolidColorBrush x:Key="Tabula${pascal}Brush" Color="{StaticResource Tabula${pascal}Color}" />`
        );
      })
      .join("\n");

  const highContrastMapping = {
    background: "SystemColorWindowColor",
    foreground: "SystemColorWindowTextColor",
    surface: "SystemColorWindowColor",
    "surface-subtle": "SystemColorWindowColor",
    "surface-elevated": "SystemColorWindowColor",
    "surface-code": "SystemColorWindowColor",
    card: "SystemColorWindowColor",
    "card-foreground": "SystemColorWindowTextColor",
    popover: "SystemColorWindowColor",
    "popover-foreground": "SystemColorWindowTextColor",
    composer: "SystemColorWindowColor",
    "field-bg": "SystemColorWindowColor",
    secondary: "SystemColorButtonFaceColor",
    "secondary-foreground": "SystemColorButtonTextColor",
    muted: "SystemColorWindowColor",
    "muted-foreground": "SystemColorGrayTextColor",
    accent: "SystemColorWindowColor",
    "accent-foreground": "SystemColorWindowTextColor",
    border: "SystemColorWindowTextColor",
    "border-subtle": "SystemColorWindowTextColor",
    "border-hover": "SystemColorWindowTextColor",
    "border-strong": "SystemColorWindowTextColor",
    "border-focus": "SystemColorHighlightColor",
    "border-field": "SystemColorWindowTextColor",
    "border-field-hover": "SystemColorWindowTextColor",
    "border-field-focus": "SystemColorHighlightColor",
    "border-control": "SystemColorWindowTextColor",
    "border-control-hover": "SystemColorHighlightColor",
    field: "SystemColorWindowTextColor",
    "focus-ring": "SystemColorHighlightColor",
    "focus-bloom-accent": "SystemColorHighlightColor",
    "focus-bloom-destructive": "SystemColorHighlightColor",
    "focus-bloom-neutral": "SystemColorHighlightColor",
    "switch-track-off": "SystemColorWindowTextColor",
    "switch-track-on": "SystemColorHighlightColor",
    "switch-thumb": "SystemColorHighlightTextColor",
    input: "SystemColorWindowTextColor",
    ring: "SystemColorHighlightColor",
    primary: "SystemColorHighlightColor",
    "primary-foreground": "SystemColorHighlightTextColor",
    "primary-busy": "SystemColorHighlightColor",
    "link-fg": "SystemColorHotlightColor",
    "link-hover-fg": "SystemColorHotlightColor",
    destructive: "SystemColorHotlightColor",
    "destructive-fill": "SystemColorHighlightColor",
    "destructive-foreground": "SystemColorHighlightTextColor",
    "danger-fg": "SystemColorHotlightColor",
    "danger-soft": "SystemColorWindowColor",
    "danger-hover": "SystemColorWindowColor",
    ok: "SystemColorWindowTextColor",
    "ok-soft": "SystemColorWindowColor",
    warn: "SystemColorWindowTextColor",
    "warn-soft": "SystemColorWindowColor",
    info: "SystemColorHotlightColor",
    "info-soft": "SystemColorWindowColor",
    "badge-ok-fg": "SystemColorWindowTextColor",
    "badge-ok-bg": "SystemColorWindowColor",
    "badge-warn-fg": "SystemColorWindowTextColor",
    "badge-warn-bg": "SystemColorWindowColor",
    "badge-danger-fg": "SystemColorHotlightColor",
    "badge-danger-bg": "SystemColorWindowColor",
    "badge-info-fg": "SystemColorHotlightColor",
    "badge-info-bg": "SystemColorWindowColor",
    "badge-purple-fg": "SystemColorHotlightColor",
    "badge-purple-bg": "SystemColorWindowColor",
    "btn-tonal-bg": "SystemColorButtonFaceColor",
    "btn-tonal-hover": "SystemColorWindowColor",
    "btn-tonal-fg": "SystemColorButtonTextColor",
    "btn-secondary-bg": "SystemColorButtonFaceColor",
    "btn-secondary-hover": "SystemColorWindowColor",
    "btn-secondary-fg": "SystemColorButtonTextColor",
    "btn-ghost-hover": "SystemColorWindowColor",
    "btn-danger-bg": "SystemColorButtonFaceColor",
    "btn-danger-hover": "SystemColorWindowColor",
    "btn-danger-fg": "SystemColorHotlightColor",
    "btn-chip-bg": "SystemColorButtonFaceColor",
    "btn-chip-hover-bg": "SystemColorHighlightColor",
    "btn-chip-hover-border": "SystemColorHighlightColor",
    "btn-chip-hover-fg": "SystemColorHighlightTextColor",
    "chip-selected-bg": "SystemColorHighlightColor",
    "chip-selected-border": "SystemColorHighlightColor",
    "chip-selected-fg": "SystemColorHighlightTextColor",
    "disabled-foreground": "SystemColorGrayTextColor",
    overlay: "SystemColorWindowColor",
    "tooltip-bg": "SystemColorWindowColor",
    "tooltip-fg": "SystemColorWindowTextColor",
    "skeleton-base": "SystemColorButtonFaceColor",
    "skeleton-shine": "SystemColorWindowColor",
    "chart-1": "SystemColorHighlightColor",
    "chart-2": "SystemColorHotlightColor",
    "chart-3": "SystemColorWindowTextColor",
    "chart-4": "SystemColorHighlightColor",
    "chart-5": "SystemColorHotlightColor",
    sidebar: "SystemColorWindowColor",
    "sidebar-foreground": "SystemColorWindowTextColor",
    "sidebar-primary": "SystemColorHighlightColor",
    "sidebar-primary-foreground": "SystemColorHighlightTextColor",
    "sidebar-accent": "SystemColorHighlightColor",
    "sidebar-accent-foreground": "SystemColorHighlightTextColor",
    "sidebar-border": "SystemColorWindowTextColor",
    "sidebar-ring": "SystemColorHighlightColor",
    "status-ready": "SystemColorWindowTextColor",
    "status-starting": "SystemColorHotlightColor",
    "status-stopped": "SystemColorGrayTextColor",
    "status-error": "SystemColorHotlightColor",
    "pencil-paper": "SystemColorWindowColor",
    "pencil-stroke": "SystemColorWindowTextColor",
    "pencil-stroke-muted": "SystemColorGrayTextColor",
    "pencil-hatch": "SystemColorGrayTextColor",
    "pencil-text": "SystemColorWindowTextColor",
  };

  const hcLines = tokenKeys
    .map((k) => {
      const pascal = toPascal(k);
      const sysColor = highContrastMapping[k];
      if (!sysColor) {
        throw new Error(`WinUI HighContrast mapping missing explicit entry for token "${k}"`);
      }
      return (
        `      <StaticResource x:Key="Tabula${pascal}Color" ResourceKey="${sysColor}" />\n` +
        `      <SolidColorBrush x:Key="Tabula${pascal}Brush" Color="{ThemeResource ${sysColor}}" />`
      );
    })
    .join("\n");

  const modeDicts = CANONICAL_MODE_IDS.map((id) => {
    const mode = catalog.modes[id];
    const pascalId = toPascal(id);
    return (
      `  <!-- Canonical Mode: ${escapeXml(mode.name)} (${mode.scheme}) -->\n` +
      `  <ResourceDictionary x:Key="TabulaMode${pascalId}">\n` +
      `    <x:String x:Key="TabulaThemeId">${id}</x:String>\n` +
      `    <x:String x:Key="TabulaThemeName">${escapeXml(mode.name)}</x:String>\n` +
      `    <x:String x:Key="TabulaThemeScheme">${mode.scheme}</x:String>\n` +
      `${colorAndBrushLines(resolvedModes[id], "    ")}\n` +
      `  </ResourceDictionary>`
    );
  }).join("\n\n");

  const scaleLines = [
    ...Object.entries(nativeScales.radii).map(
      ([k, v]) => `  <x:Double x:Key="TabulaRadius${toPascal(k)}">${v}</x:Double>`
    ),
    ...Object.entries(nativeScales.spacing).map(
      ([k, v]) => `  <x:Double x:Key="Tabula${toPascal(k)}">${v}</x:Double>`
    ),
    ...Object.entries(nativeScales.durationsMs).map(
      ([k, v]) => `  <x:Int32 x:Key="Tabula${toPascal(k)}Ms">${v}</x:Int32>`
    ),
  ].join("\n");

  const terminalLines = Object.entries(catalog.terminal)
    .map(([k, v]) => {
      const pascal = k.charAt(0).toUpperCase() + k.slice(1);
      const argb = toArgbHex(v);
      return (
        `  <Color x:Key="TabulaTerminal${pascal}Color">${argb}</Color>\n` +
        `  <SolidColorBrush x:Key="TabulaTerminal${pascal}Brush" Color="{StaticResource TabulaTerminal${pascal}Color}" />`
      );
    })
    .join("\n");

  return `<?xml version="1.0" encoding="utf-8"?>
<!-- AUTO-GENERATED by @tabula-ui/tokens (src/compile.mjs) — DO NOT EDIT BY HAND. -->
<!-- Color ordering: #AARRGGBB (converted strictly from source #RRGGBB / #RRGGBBAA). -->
<ResourceDictionary
    xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml">
  <ResourceDictionary.ThemeDictionaries>
    <ResourceDictionary x:Key="Light">
      <x:String x:Key="TabulaThemeId">washi</x:String>
      <x:String x:Key="TabulaThemeScheme">light</x:String>
${colorAndBrushLines(resolvedModes.washi, "      ")}
    </ResourceDictionary>

    <ResourceDictionary x:Key="Dark">
      <x:String x:Key="TabulaThemeId">sumi</x:String>
      <x:String x:Key="TabulaThemeScheme">dark</x:String>
${colorAndBrushLines(resolvedModes.sumi, "      ")}
    </ResourceDictionary>

    <ResourceDictionary x:Key="HighContrast">
      <x:String x:Key="TabulaThemeId">high-contrast</x:String>
      <x:String x:Key="TabulaThemeScheme">high-contrast</x:String>
      <!-- WinUI 3 HighContrast aliases Windows.UI.Color keys to SystemColor*Color via StaticResource -->
${hcLines}
    </ResourceDictionary>
  </ResourceDictionary.ThemeDictionaries>

${modeDicts}

  <!-- Shared Scales (radii, spacing, motion durations) -->
${scaleLines}

  <!-- TerminalInk (constant across all themes and appearances) -->
${terminalLines}
</ResourceDictionary>
`;
}

// --- Full In-Memory Build (used by both CLI and unit tests for zero-drift verification) ---

export function compileAll() {
  const catalog = readJson(path.join(SRC_DIR, "catalog.json"));
  const scales = readJson(path.join(SRC_DIR, "scales.json"));
  const fontsCss = readFileSync(path.join(SRC_DIR, "fonts.css"), "utf8");
  const gvLayerCss = readFileSync(path.join(SRC_DIR, "gv-layer.css"), "utf8");

  const { resolvedModes, tokenKeys } = validateCatalog(catalog);
  const contrastJson = generateContrastPairsJson(catalog, resolvedModes);
  const webPalettes = generateWebPalettesJson(catalog, resolvedModes);
  const webCss = generateWebCss(catalog, scales, fontsCss, resolvedModes, tokenKeys);
  const gvTokensCss = generateGvTokensCss(catalog, scales, fontsCss, gvLayerCss, resolvedModes);
  const swiftCode = generateSwift(catalog, scales, contrastJson, resolvedModes, tokenKeys);
  const kotlinCode = generateKotlin(catalog, scales, contrastJson, resolvedModes, tokenKeys);
  const winuiXaml = generateWinuiXaml(catalog, scales, resolvedModes, tokenKeys);

  return {
    meta: {
      modeCount: CANONICAL_MODE_IDS.length,
      tokenKeyCount: tokenKeys.length,
      terminalCount: Object.keys(catalog.terminal).length,
      contrastCounts: {
        text: contrastJson.groups.textPairs.pairs.length,
        badge: contrastJson.groups.badgePairs.pairs.length,
        focusBloom: contrastJson.groups.focusBloomPairs.pairs.length,
        switch: contrastJson.groups.switchPairs.pairs.length,
        part: contrastJson.groups.partPairs.pairs.length,
      },
    },
    files: {
      "contrast-pairs.json": `${JSON.stringify(contrastJson, null, 2)}\n`,
      "web/tokens.css": webCss,
      "web/fonts.css": fontsCss,
      "web/palettes.json": `${JSON.stringify(webPalettes, null, 2)}\n`,
      "sidecar/gv-tokens.css": gvTokensCss,
      "swift/TabulaTokens.swift": swiftCode,
      "kotlin/TabulaTokens.kt": kotlinCode,
      "winui/TabulaThemes.xaml": winuiXaml,
    },
  };
}

function main() {
  const { meta, files } = compileAll();
  for (const [relPath, content] of Object.entries(files)) {
    writeText(path.join(DIST_DIR, relPath), content);
  }
  console.log(
    `Compiled @tabula-ui/tokens: ${meta.modeCount} modes, ${meta.tokenKeyCount} color tokens/mode, ` +
      `${meta.terminalCount} terminal tokens, ` +
      `contrast pairs=${meta.contrastCounts.text}/${meta.contrastCounts.badge}/${meta.contrastCounts.focusBloom}/${meta.contrastCounts.switch}/${meta.contrastCounts.part}`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
