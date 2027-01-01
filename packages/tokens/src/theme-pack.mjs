import { readFileSync } from "node:fs";
import {
  contrastRatio,
  isValidHexColor,
  oklchToSrgbHex,
  over,
  parseHex,
  remediatePaletteContrast,
  srgbToOklch,
  validatePaletteContrast,
} from "./contrast-engine.mjs";

const ID_RE = /^[a-z][a-z0-9-]*$/;
const HEX6_RE = /^#[0-9A-Fa-f]{6}$/;
const HEX68_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;

export const RESERVED_THEME_IDS = new Set([
  "system",
  "light",
  "dark",
  "washi",
  "sumi",
  "nord",
  "nord-light",
  "nord-dark",
  "dracula",
  "dracula-light",
  "dracula-dark",
  "gruvbox",
  "gruvbox-light",
  "gruvbox-dark",
  "solarized",
  "solarized-light",
  "solarized-dark",
  "washi-sumi",
  "alabaster-cobalt-light",
  "alabaster-cobalt-dark",
  "limestone-terracotta-light",
  "limestone-terracotta-dark",
  "stone-pine-light",
  "stone-pine-dark",
  "neutral-light",
  "neutral-dark",
  "imperium",
  "tessera",
  "vexillum",
  "laurel",
]);

const TRANSLUCENT_CHECK_SURFACES = ["background", "surface-subtle", "card", "popover"];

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

const REQUIRED_SEED_COLORS = [
  "background",
  "surface",
  "card",
  "foreground",
  "mutedForeground",
  "primary",
  "primaryForeground",
  "ok",
  "warn",
  "destructive",
];

let cachedContrastPairs = null;

function loadContrastPairs() {
  if (!cachedContrastPairs) {
    const url = new URL("../dist/contrast-pairs.json", import.meta.url);
    cachedContrastPairs = JSON.parse(readFileSync(url, "utf8"));
  }
  return cachedContrastPairs;
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function toHexByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .toUpperCase()
    .padStart(2, "0");
}

function parseBorderInk(triplet, context) {
  const parts = String(triplet ?? "").trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw new Error(`${context}: invalid borderInk "${String(triplet)}" (expected "R G B" 0..255 integers)`);
  }
  return { r: parts[0], g: parts[1], b: parts[2] };
}

function rgbToHex6(r, g, b) {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function hexWithAlpha(hex6, alpha01) {
  const { r, g, b } = parseHex(hex6);
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}${toHexByte(alpha01 * 255)}`;
}

function ensureAlphaContrast(inkHex, startAlpha, grounds, minRatio) {
  let alpha = clamp01(startAlpha);
  for (let i = 0; i < 30; i += 1) {
    const candidate = hexWithAlpha(inkHex, alpha);
    const passes = grounds.every((g) => contrastRatio(over(candidate, g), g) >= minRatio);
    if (passes || alpha >= 0.98) return candidate;
    alpha = Math.min(0.98, alpha + 0.02);
  }
  return hexWithAlpha(inkHex, alpha);
}

function hexToCssValue(hex) {
  const { r, g, b, a } = parseHex(hex);
  if (a === 255 && hex.length === 7) return hex.toUpperCase();
  const alphaStr = Number((a / 255).toFixed(4)).toString();
  return `rgba(${r}, ${g}, ${b}, ${alphaStr})`;
}

function shiftLightness(hex6, deltaL) {
  const { L, C, H } = srgbToOklch(hex6);
  return oklchToSrgbHex(clamp01(L + deltaL), C, H);
}

function mixHex(aHex6, bHex6, t) {
  const a = parseHex(aHex6);
  const b = parseHex(bHex6);
  const ratio = clamp01(t);
  return rgbToHex6(
    a.r + (b.r - a.r) * ratio,
    a.g + (b.g - a.g) * ratio,
    a.b + (b.b - a.b) * ratio,
  );
}

function buildDefaultShadows(scheme, borderInk, primaryHex, destructiveHex) {
  const { r, g, b } = borderInk;
  const ink = `${r}, ${g}, ${b}`;
  const p = parseHex(primaryHex);
  const d = parseHex(destructiveHex);
  if (scheme === "dark") {
    return {
      xs: "0 1px 2px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.03)",
      field: "1px 2px 3px rgba(0, 0, 0, 0.24)",
      fieldHover: "1.5px 3px 8px -2px rgba(0, 0, 0, 0.36), 1px 1px 4px -1px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.03)",
      fieldFocus: "2px 6px 16px -2px rgba(0, 0, 0, 0.48), 1px 2px 6px -1px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.05)",
      card: "0 2px 10px rgba(0, 0, 0, 0.34)",
      composer: "0 2px 14px rgba(0, 0, 0, 0.40)",
      popover: "0 10px 30px rgba(0, 0, 0, 0.48), 0 1px 4px rgba(0, 0, 0, 0.30)",
      modal: "0 20px 56px rgba(0, 0, 0, 0.58), 0 4px 12px rgba(0, 0, 0, 0.36)",
      control: "0 1px 2px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
      btnPrimary: `inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 1px 3px rgba(0, 0, 0, 0.40)`,
      btnDanger: "inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 1px 3px rgba(0, 0, 0, 0.40)",
    };
  }
  return {
    xs: `0 1px 2px rgba(${ink}, 0.035), 0 2px 6px -2px rgba(${ink}, 0.03)`,
    field: `1px 1px 2px rgba(${ink}, 0.04)`,
    fieldHover: `1.5px 2.5px 7px -2px rgba(${ink}, 0.075), 1px 1px 3px -1px rgba(${ink}, 0.045)`,
    fieldFocus: `2px 4px 12px -2px rgba(${ink}, 0.11), 1px 2px 4px -1px rgba(${ink}, 0.06)`,
    card: `0 1px 2px rgba(${ink}, 0.04), 0 4px 14px -4px rgba(${ink}, 0.06)`,
    composer: `0 1px 2px rgba(${ink}, 0.04), 0 8px 24px -8px rgba(${ink}, 0.09)`,
    popover: `0 8px 24px rgba(${ink}, 0.08), 0 1px 3px rgba(${ink}, 0.04)`,
    modal: `0 16px 48px rgba(${ink}, 0.14), 0 2px 8px rgba(${ink}, 0.06)`,
    control: `0 1px 2px rgba(${ink}, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.80)`,
    btnPrimary: `inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 1px 2px rgba(${p.r}, ${p.g}, ${p.b}, 0.24), 0 3px 10px -2px rgba(${p.r}, ${p.g}, ${p.b}, 0.28)`,
    btnDanger: `inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(${d.r}, ${d.g}, ${d.b}, 0.24), 0 3px 10px -2px rgba(${d.r}, ${d.g}, ${d.b}, 0.26)`,
  };
}

function validateId(id, context, seenIds) {
  if (typeof id !== "string" || !ID_RE.test(id)) {
    throw new Error(`${context}: invalid id "${String(id)}" (must match /^[a-z][a-z0-9-]*$/)`);
  }
  if (RESERVED_THEME_IDS.has(id)) {
    throw new Error(`${context}: id "${id}" is reserved`);
  }
  if (seenIds.has(id)) {
    throw new Error(`${context}: duplicate id "${id}" in theme pack`);
  }
  seenIds.add(id);
}

function validateModeSeed(seed, scheme, seenIds) {
  const ctx = `mode(${scheme})`;
  if (!seed || typeof seed !== "object") {
    throw new Error(`${ctx}: mode seed must be an object`);
  }
  validateId(seed.id, ctx, seenIds);
  if (typeof seed.label !== "string" || seed.label.trim().length === 0) {
    throw new Error(`Mode "${seed.id}": label must be a non-empty string`);
  }
  for (const field of REQUIRED_SEED_COLORS) {
    const val = seed[field];
    if (!isValidHexColor(val, { allowAlpha: false })) {
      throw new Error(`Mode "${seed.id}": "${field}" must be a valid #RRGGBB hex color (got ${String(val)})`);
    }
  }
  const borderInk = parseBorderInk(seed.borderInk, `Mode "${seed.id}"`);
  if (seed.colors !== undefined) {
    if (!seed.colors || typeof seed.colors !== "object" || Array.isArray(seed.colors)) {
      throw new Error(`Mode "${seed.id}": colors must be a flat object of hex values`);
    }
    for (const [k, v] of Object.entries(seed.colors)) {
      if (typeof v !== "string" || !HEX68_RE.test(v)) {
        throw new Error(`Mode "${seed.id}": colors["${k}"] invalid hex color "${String(v)}"`);
      }
    }
  }
  if (seed.shadows !== undefined && (!seed.shadows || typeof seed.shadows !== "object" || Array.isArray(seed.shadows))) {
    throw new Error(`Mode "${seed.id}": shadows must be an object`);
  }
  return borderInk;
}

export function validateThemePackInput(pack) {
  if (!pack || typeof pack !== "object") {
    throw new Error("Theme pack must be an object");
  }
  if (pack.schema !== "tabula-theme-pack.v1") {
    throw new Error(`Invalid theme pack schema "${String(pack.schema)}" (expected "tabula-theme-pack.v1")`);
  }
  if (pack.id !== undefined && (typeof pack.id !== "string" || !ID_RE.test(pack.id))) {
    throw new Error(`Invalid pack id "${String(pack.id)}"`);
  }
  if (!Array.isArray(pack.themes) || pack.themes.length === 0) {
    throw new Error("Theme pack must contain a non-empty themes array");
  }
  const seenIds = new Set();
  for (const pair of pack.themes) {
    if (!pair || typeof pair !== "object") {
      throw new Error("Theme pair entry must be an object");
    }
    validateId(pair.id, "theme pair", seenIds);
    if (typeof pair.label !== "string" || pair.label.trim().length === 0) {
      throw new Error(`Theme pair "${pair.id}": label must be a non-empty string`);
    }
    validateModeSeed(pair.light, "light", seenIds);
    validateModeSeed(pair.dark, "dark", seenIds);
  }
}

function deriveModePalette(seed, scheme, borderInk) {
  const isDark = scheme === "dark";
  const bg = seed.background.toUpperCase();
  const surface = seed.surface.toUpperCase();
  const card = seed.card.toUpperCase();
  const fg = seed.foreground.toUpperCase();
  const mutedFg = seed.mutedForeground.toUpperCase();
  const primary = seed.primary.toUpperCase();
  const primaryFg = seed.primaryForeground.toUpperCase();
  const ok = seed.ok.toUpperCase();
  const warn = seed.warn.toUpperCase();
  const destructive = seed.destructive.toUpperCase();

  const inkHex = rgbToHex6(borderInk.r, borderInk.g, borderInk.b);
  const popover = isDark ? shiftLightness(card, 0.03) : card;
  const secondary = isDark ? shiftLightness(card, 0.05) : shiftLightness(surface, -0.025);
  const muted = secondary;
  const accent = isDark ? shiftLightness(secondary, 0.04) : shiftLightness(surface, -0.055);
  const primaryBusy = shiftLightness(primary, isDark ? -0.05 : -0.06);
  const info = isDark ? shiftLightness(primary, 0.08) : shiftLightness(primary, -0.05);
  const destructiveFill = isDark ? shiftLightness(destructive, -0.22) : destructive;
  const destructiveFg = contrastRatio("#FFFFFF", destructiveFill) >= 4.5 ? "#FFFFFF" : "#111827";
  const purple = isDark ? "#C084FC" : "#6D28D9";

  const surfaceElevated = isDark ? card : shiftLightness(card, 0.02);
  const surfaceCode = isDark ? shiftLightness(bg, 0.015) : shiftLightness(surface, -0.01);
  const btnSecondaryHover = isDark ? shiftLightness(secondary, 0.05) : accent;
  const hostGrounds = [bg, surface, card, popover];
  const borderControl = ensureAlphaContrast(inkHex, isDark ? 0.35 : 0.48, hostGrounds, 3.1);
  const borderControlHover = ensureAlphaContrast(inkHex, isDark ? 0.45 : 0.58, hostGrounds, 3.2);
  const focusRing = ensureAlphaContrast(inkHex, isDark ? 0.55 : 0.58, hostGrounds, 3.2);

  const palette = {
    background: bg,
    foreground: fg,
    surface,
    "surface-subtle": surface,
    "surface-elevated": surfaceElevated,
    "surface-code": surfaceCode,
    card,
    "card-foreground": fg,
    popover,
    "popover-foreground": fg,
    composer: isDark ? card : surfaceElevated,
    "field-bg": isDark ? surface : surfaceElevated,
    secondary,
    "secondary-foreground": fg,
    muted,
    "muted-foreground": mutedFg,
    accent,
    "accent-foreground": fg,
    "border-control": borderControl,
    "border-control-hover": borderControlHover,
    "focus-ring": focusRing,
    input: mutedFg,
    ring: primary,
    "focus-bloom-accent": hexWithAlpha(primary, isDark ? 0.8 : 0.86),
    "focus-bloom-destructive": hexWithAlpha(destructive, isDark ? 0.8 : 0.86),
    "focus-bloom-neutral": hexWithAlpha(isDark ? fg : inkHex, isDark ? 0.65 : 0.52),
    "switch-track-off": mixHex(mutedFg, bg, 0.2),
    "switch-track-on": primary,
    "switch-thumb": isDark ? bg : "#FFFFFF",
    primary,
    "primary-foreground": primaryFg,
    "primary-busy": primaryBusy,
    "link-fg": isDark ? shiftLightness(primary, 0.05) : shiftLightness(primary, -0.06),
    "link-hover-fg": isDark ? shiftLightness(primary, 0.14) : shiftLightness(primary, -0.14),
    destructive,
    "destructive-fill": destructiveFill,
    "destructive-foreground": destructiveFg,
    "danger-fg": isDark ? shiftLightness(destructive, 0.05) : shiftLightness(destructive, -0.04),
    "danger-soft": hexWithAlpha(destructive, isDark ? 0.16 : 0.10),
    "danger-hover": hexWithAlpha(destructive, isDark ? 0.24 : 0.16),
    ok,
    "ok-soft": isDark ? hexWithAlpha(ok, 0.16) : over(hexWithAlpha(ok, 0.10), bg).toUpperCase(),
    warn,
    "warn-soft": isDark ? hexWithAlpha(warn, 0.16) : over(hexWithAlpha(warn, 0.10), bg).toUpperCase(),
    info,
    "info-soft": hexWithAlpha(primary, isDark ? 0.16 : 0.09),
    "badge-ok-fg": isDark ? shiftLightness(ok, 0.08) : shiftLightness(ok, -0.05),
    "badge-ok-bg": isDark ? hexWithAlpha(ok, 0.16) : over(hexWithAlpha(ok, 0.10), bg).toUpperCase(),
    "badge-warn-fg": isDark ? shiftLightness(warn, 0.08) : shiftLightness(warn, -0.04),
    "badge-warn-bg": isDark ? hexWithAlpha(warn, 0.16) : over(hexWithAlpha(warn, 0.10), bg).toUpperCase(),
    "badge-danger-fg": isDark ? shiftLightness(destructive, 0.05) : shiftLightness(destructive, -0.04),
    "badge-danger-bg": hexWithAlpha(destructive, isDark ? 0.16 : 0.10),
    "badge-info-fg": isDark ? shiftLightness(info, 0.06) : shiftLightness(info, -0.06),
    "badge-info-bg": hexWithAlpha(primary, isDark ? 0.16 : 0.09),
    "badge-purple-fg": isDark ? shiftLightness(purple, 0.1) : shiftLightness(purple, -0.06),
    "badge-purple-bg": hexWithAlpha(purple, isDark ? 0.16 : 0.09),
    "btn-tonal-bg": hexWithAlpha(primary, isDark ? 0.16 : 0.10),
    "btn-tonal-hover": hexWithAlpha(primary, isDark ? 0.22 : 0.16),
    "btn-tonal-fg": isDark ? shiftLightness(primary, 0.15) : shiftLightness(primary, -0.09),
    "btn-secondary-bg": secondary,
    "btn-secondary-hover": btnSecondaryHover,
    "btn-secondary-fg": fg,
    "btn-ghost-hover": hexWithAlpha(inkHex, isDark ? 0.09 : 0.06),
    "btn-danger-bg": hexWithAlpha(destructive, isDark ? 0.16 : 0.10),
    "btn-danger-hover": hexWithAlpha(destructive, isDark ? 0.22 : 0.16),
    "btn-danger-fg": isDark ? shiftLightness(destructive, 0.1) : shiftLightness(destructive, -0.08),
    "btn-chip-bg": isDark ? popover : surfaceCode,
    "btn-chip-hover-bg": hexWithAlpha(primary, isDark ? 0.16 : 0.08),
    "btn-chip-hover-border": hexWithAlpha(primary, isDark ? 0.4 : 0.28),
    "btn-chip-hover-fg": isDark ? shiftLightness(primary, 0.14) : shiftLightness(primary, -0.06),
    "chip-selected-bg": hexWithAlpha(primary, isDark ? 0.2 : 0.10),
    "chip-selected-border": hexWithAlpha(primary, isDark ? 0.44 : 0.34),
    "chip-selected-fg": isDark ? shiftLightness(primary, 0.16) : shiftLightness(primary, -0.09),
    "disabled-foreground": mixHex(mutedFg, bg, 0.12),
    overlay: isDark ? "#000000AD" : hexWithAlpha(inkHex, 0.35),
    "tooltip-bg": isDark ? secondary : fg,
    "tooltip-fg": isDark ? fg : bg,
    "skeleton-base": secondary,
    "skeleton-shine": isDark ? btnSecondaryHover : card,
    "chart-1": primary,
    "chart-2": ok,
    "chart-3": purple,
    "chart-4": warn,
    "chart-5": info,
    sidebar: surface,
    "sidebar-foreground": fg,
    "sidebar-primary": primary,
    "sidebar-primary-foreground": primaryFg,
    "sidebar-accent": isDark ? secondary : shiftLightness(surface, -0.045),
    "sidebar-accent-foreground": fg,
    "sidebar-ring": primary,
    "status-ready": ok,
    "status-starting": warn,
    "status-stopped": mutedFg,
    "status-error": destructive,
    "pencil-paper": isDark ? shiftLightness(bg, 0.02) : shiftLightness(bg, -0.015),
    "pencil-stroke": mixHex(fg, mutedFg, 0.2),
    "pencil-stroke-muted": mutedFg,
    "pencil-hatch": hexWithAlpha(fg, isDark ? 0.09 : 0.08),
    "pencil-text": fg,
  };

  for (const [k, alpha] of Object.entries(BORDER_RAMP_ALPHA[scheme])) {
    palette[k] = hexWithAlpha(inkHex, alpha);
  }

  if (seed.colors) {
    for (const [k, v] of Object.entries(seed.colors)) {
      palette[k] = v.toUpperCase();
    }
  }

  return palette;
}

function formatModeCssBlock(modeId, palette, shadows, scheme, pairsMeta) {
  const indent = "  ";
  const lines = [
    `:root[data-theme="${modeId}"],`,
    `[data-theme="${modeId}"] {`,
    `${indent}color-scheme: ${scheme};`,
  ];
  for (const k of Object.keys(palette).sort()) {
    lines.push(`${indent}--${k}: ${hexToCssValue(palette[k])};`);
  }

  lines.push(`${indent}--switch-track: var(--switch-track-off);`);
  lines.push(`${indent}--focus-halo: var(--focus-ring);`);
  lines.push(`${indent}--tb-focus-ring: var(--focus-ring);`);
  lines.push(`${indent}--tb-composer-border-focus: var(--border-focus);`);
  lines.push(`${indent}--btn-primary-bg: var(--primary);`);
  lines.push(`${indent}--btn-primary-hover: var(--primary-busy);`);
  lines.push(`${indent}--btn-primary-fg: var(--primary-foreground);`);
  lines.push(`${indent}--btn-chip-border: var(--border);`);
  lines.push(`${indent}--gv-surface-canvas: var(--background);`);

  lines.push(`${indent}--tb-shadow-xs: ${shadows.xs};`);
  lines.push(`${indent}--tb-shadow-field: ${shadows.field};`);
  lines.push(`${indent}--tb-shadow-field-hover: ${shadows.fieldHover};`);
  lines.push(`${indent}--tb-shadow-field-focus: ${shadows.fieldFocus};`);
  lines.push(`${indent}--tb-shadow-card: ${shadows.card};`);
  lines.push(`${indent}--tb-shadow-composer: ${shadows.composer};`);
  lines.push(`${indent}--tb-shadow-popover: ${shadows.popover};`);
  lines.push(`${indent}--tb-shadow-modal: ${shadows.modal};`);
  lines.push(`${indent}--tb-shadow-control: ${shadows.control};`);
  lines.push(`${indent}--shadow-xs: var(--tb-shadow-xs);`);
  lines.push(`${indent}--shadow-field: var(--tb-shadow-field);`);
  lines.push(`${indent}--shadow-field-hover: var(--tb-shadow-field-hover);`);
  lines.push(`${indent}--shadow-field-focus: var(--tb-shadow-field-focus);`);
  lines.push(`${indent}--shadow-card: var(--tb-shadow-card);`);
  lines.push(`${indent}--shadow-composer: var(--tb-shadow-composer);`);
  lines.push(`${indent}--shadow-popover: var(--tb-shadow-popover);`);
  lines.push(`${indent}--shadow-modal: var(--tb-shadow-modal);`);
  lines.push(`${indent}--shadow-control: var(--tb-shadow-control);`);
  lines.push(`${indent}--btn-primary-shadow: ${shadows.btnPrimary};`);
  lines.push(`${indent}--btn-danger-solid-shadow: ${shadows.btnDanger};`);

  const swatchSuffix = scheme === "dark" ? "dark" : "light";
  for (const p of pairsMeta) {
    lines.push(`${indent}--swatch-${p.id}: var(--swatch-${p.id}-${swatchSuffix});`);
  }
  lines.push("}");
  return lines.join("\n");
}

function validateTranslucentGrounds(palette, contrastPairs, existingFailures) {
  const seen = new Set(
    existingFailures.map((f) => `${f.group}|${f.on}|${f.over ?? ""}|${f.ground}`),
  );
  const failures = [];
  for (const [groupName, group] of Object.entries(contrastPairs.groups)) {
    for (const pair of group.pairs) {
      if (pair.over) continue;
      const groundVal = palette[pair.ground];
      const onVal = palette[pair.on];
      if (
        !isValidHexColor(groundVal, { allowAlpha: true }) ||
        !isValidHexColor(onVal, { allowAlpha: true })
      ) {
        continue;
      }
      if (parseHex(groundVal).a >= 255) continue;
      for (const surfaceKey of TRANSLUCENT_CHECK_SURFACES) {
        if (surfaceKey === pair.ground) continue;
        const base = palette[surfaceKey];
        if (!isValidHexColor(base, { allowAlpha: true }) || parseHex(base).a < 255) {
          const key = `${groupName}|${pair.on}|${pair.ground}|${surfaceKey}`;
          if (seen.has(key)) continue;
          seen.add(key);
          failures.push({
            group: groupName,
            on: pair.on,
            over: pair.ground,
            ground: surfaceKey,
            ratio: 0,
            minRatio: group.minRatio,
            reason: "non_opaque_ground",
          });
          continue;
        }
        const baseHex6 = base.length === 9 ? base.slice(0, 7) : base;
        const effectiveGround = over(groundVal, baseHex6);
        const effectiveOn = onVal.length === 9 ? over(onVal, effectiveGround) : onVal;
        const ratio = contrastRatio(effectiveOn, effectiveGround);
        if (ratio < group.minRatio) {
          const dupKey =
            surfaceKey === "background"
              ? `${groupName}|${pair.on}||${pair.ground}`
              : `${groupName}|${pair.on}|${pair.ground}|${surfaceKey}`;
          if (seen.has(dupKey)) continue;
          seen.add(dupKey);
          failures.push({
            group: groupName,
            on: pair.on,
            over: pair.ground,
            ground: surfaceKey,
            onHex: effectiveOn,
            groundHex: effectiveGround,
            ratio,
            minRatio: group.minRatio,
          });
        }
      }
    }
  }
  return failures;
}

function formatFailures(modeId, failures) {
  return failures
    .map((f) => {
      const via = f.over ? ` over ${f.over}` : "";
      const reason = f.reason ? ` (${f.reason})` : ` (${f.ratio.toFixed(2)}:1 < ${f.minRatio}:1)`;
      return `  - [${modeId}/${f.group}] ${f.on}${via} on ${f.ground}${reason}`;
    })
    .join("\n");
}

export function compileThemePack(pack, options = {}) {
  validateThemePackInput(pack);
  const strict = options.strict !== false;
  const contrastPairs = loadContrastPairs();

  const pairedThemes = [];
  const modes = [];
  const modeBlocks = [];
  const swatchLines = [":root {"];
  const darkSwatchLines = [':root[data-appearance="dark"],', '[data-appearance="dark"] {'];
  const modeReports = {};

  const pairMetaList = pack.themes.map((pair) => ({
    id: pair.id,
    label: pair.label,
    shortLabel: pair.shortLabel ?? pair.label,
    summary: pair.summary ?? `${pair.label} paired light and dark theme.`,
    swatchVar: `var(--swatch-${pair.id})`,
    lightThemeId: pair.light.id,
    darkThemeId: pair.dark.id,
  }));

  for (let idx = 0; idx < pack.themes.length; idx += 1) {
    const pair = pack.themes[idx];
    const pairMeta = pairMetaList[idx];
    pairedThemes.push(pairMeta);

    const processedModes = {};
    for (const scheme of ["light", "dark"]) {
      const seed = pair[scheme];
      const borderInk = parseBorderInk(seed.borderInk, `Mode "${seed.id}"`);
      const initialPalette = deriveModePalette(seed, scheme, borderInk);
      const remediation = remediatePaletteContrast(initialPalette, contrastPairs);
      const check = validatePaletteContrast(remediation.palette, contrastPairs);
      const translucentFailures = validateTranslucentGrounds(
        remediation.palette,
        contrastPairs,
        check.failures,
      );
      const allFailures = [...check.failures, ...translucentFailures];
      const ok = allFailures.length === 0;

      modeReports[seed.id] = {
        ok,
        adjustedCount: remediation.adjusted.length,
        adjusted: remediation.adjusted,
        failures: allFailures,
      };

      if (strict && !ok) {
        throw new Error(
          `Theme pack contrast check failed for mode "${seed.id}":\n${formatFailures(seed.id, allFailures)}`,
        );
      }

      const defaultShadows = buildDefaultShadows(
        scheme,
        borderInk,
        remediation.palette.primary,
        remediation.palette["destructive-fill"],
      );
      const shadows = { ...defaultShadows, ...(seed.shadows ?? {}) };
      processedModes[scheme] = { seed, palette: remediation.palette, shadows };

      modes.push({
        id: seed.id,
        pairedTheme: pair.id,
        label: seed.label,
        shortLabel: seed.shortLabel ?? seed.label,
        group: "paired",
        scheme,
        dataTheme: seed.id,
        dataAppearance: scheme,
        cardTheme: seed.id,
        summary: seed.summary ?? pairMeta.summary,
      });
    }

    swatchLines.push(
      `  --swatch-${pair.id}-light: ${processedModes.light.palette.primary};`,
      `  --swatch-${pair.id}-dark: ${processedModes.dark.palette.primary};`,
      `  --swatch-${pair.id}: var(--swatch-${pair.id}-light);`,
    );
    darkSwatchLines.push(
      `  --swatch-${pair.id}: var(--swatch-${pair.id}-dark);`,
    );

    modeBlocks.push(
      formatModeCssBlock(
        processedModes.light.seed.id,
        processedModes.light.palette,
        processedModes.light.shadows,
        "light",
        pairMetaList,
      ),
      formatModeCssBlock(
        processedModes.dark.seed.id,
        processedModes.dark.palette,
        processedModes.dark.shadows,
        "dark",
        pairMetaList,
      ),
    );
  }

  swatchLines.push("}");
  darkSwatchLines.push("}");

  const css = [
    "/* Generated by @tabula-ui/tokens theme-pack compiler. Do not edit manually. */",
    swatchLines.join("\n"),
    darkSwatchLines.join("\n"),
    ...modeBlocks,
    "",
  ].join("\n\n");

  const manifest = {
    ...(pack.id ? { id: pack.id } : {}),
    pairedThemes,
    modes,
  };

  return {
    css,
    manifest,
    report: {
      strict,
      modes: modeReports,
    },
  };
}
