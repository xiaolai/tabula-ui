import {
  DISPLAY_PROFILE_MAX_BYTES,
  MAX_DEPTH,
  clampCodeScale,
  clampEffectiveFontScale,
  contrastRatio,
  hasDisallowedUrl,
  isSinglePaneForced,
  isValidHexColor,
  oklchToSrgbHex,
  remediatePaletteContrast,
  srgbToOklch,
  validateDisplayProfile,
  validatePaletteContrast,
  type ContrastFailure,
  type ContrastPairsConfig,
} from "@tabula-ui/tokens/contrast-engine";
import contrastPairsJson from "@tabula-ui/tokens/contrast-pairs.json";
import webPalettesJson from "@tabula-ui/tokens/palettes.json";
import displayProfileSchema from "@tabula-ui/tokens/display-profile.schema.json";
import {
  TABULA_CJK_TRACKING_VALUES,
  TABULA_FONT_FAMILY_STACKS,
  type TabulaCjkTrackingPreset,
  type TabulaFontFamilyPreset,
} from "./typography.ts";
import {
  getThemeMeta,
  isDocumentDark,
  resolveCanonicalThemeId,
  type CanonicalThemeId,
} from "./theme.ts";

export const DISPLAY_PROFILE_STORAGE_KEY = "tabula.display-profile.v1";
export const MAX_DISPLAY_PROFILE_BYTES = DISPLAY_PROFILE_MAX_BYTES;
export const DISPLAY_PROFILE_MAX_DEPTH = MAX_DEPTH;
export const CONTRAST_PAIRS = contrastPairsJson as unknown as ContrastPairsConfig;
export const DEFAULT_CUSTOM_SEED = "#0071E3";
export const DEFAULT_CUSTOM_FG_LIGHT = "#111827";
export const DEFAULT_CUSTOM_FG_DARK = "#F3F4F6";
export const DEFAULT_CUSTOM_FG = DEFAULT_CUSTOM_FG_LIGHT;

export interface DisplayProfileV1 {
  schema: "tabula-display-profile.v1";
  name?: string;
  color?: {
    source?: "follow_account" | "platform_dynamic" | "custom";
    appearance?: "account" | "system" | "light" | "dark";
    custom?: {
      seed?: string;
      ground?: "paper" | "amoled_ink" | "sepia" | "custom";
      light?: Record<string, string>;
      dark?: Record<string, string>;
    };
  };
  typography?: {
    fontScale?: number;
    codeScale?: number;
    proseMeasure?: "compact" | "editorial" | "full";
    fontFamily?: TabulaFontFamilyPreset;
    cjkTracking?: TabulaCjkTrackingPreset;
    cjkLineHeight?: "auto" | "1.5" | "1.625" | "1.65" | "1.75" | "1.8";
  };
  density?: "compact" | "balanced" | "comfortable";
  layout?: {
    paneMode?: "auto" | "single" | "dual";
    splitRatio?: number;
    navigation?: "auto" | "bar" | "rail" | "none";
    coverMode?: "auto" | "compact_chat" | "voice_first";
    workbenchPlacement?: "auto" | "sheet" | "side" | "lower_deck";
  };
  composer?: {
    enterAction?: "auto" | "send" | "newline";
    showModelPill?: boolean;
    voicePrimary?: boolean;
  };
  motion?: "system" | "expressive" | "standard" | "reduced";
}

export const DEFAULT_DISPLAY_PROFILE: DisplayProfileV1 = {
  schema: "tabula-display-profile.v1",
  name: "Default",
  color: {
    source: "follow_account",
    appearance: "account",
  },
  typography: {
    fontScale: 1.0,
    codeScale: 0.9,
    proseMeasure: "editorial",
    cjkLineHeight: "auto",
  },
  density: "balanced",
  composer: {
    enterAction: "auto",
    showModelPill: true,
    voicePrimary: false,
  },
  motion: "system",
};

type WebPalettesShape = {
  light: Record<string, string>;
  dark: Record<string, string>;
  modes?: Record<string, Record<string, string>>;
};

const palettesData = webPalettesJson as unknown as WebPalettesShape;

const BASE_LIGHT_PALETTE: Record<string, string> = {
  ...palettesData.light,
};
const BASE_DARK_PALETTE: Record<string, string> = {
  ...palettesData.dark,
};

/** Exact foreground/background hex pairs sourced directly from @tabula-ui/tokens/palettes.json. */
function getCanonicalThemeContrastPair(id: CanonicalThemeId): { foreground: string; background: string } {
  const modeTokens = palettesData.modes?.[id];
  if (modeTokens?.["foreground"] && modeTokens?.["background"]) {
    return { foreground: modeTokens["foreground"], background: modeTokens["background"] };
  }
  const meta = getThemeMeta(id);
  const fallback = meta.scheme === "dark" ? BASE_DARK_PALETTE : BASE_LIGHT_PALETTE;
  return {
    foreground: fallback["foreground"] ?? (meta.scheme === "dark" ? "#F3F4F6" : "#111827"),
    background: fallback["background"] ?? (meta.scheme === "dark" ? "#111214" : "#FFFFFF"),
  };
}

export { hasDisallowedUrl, isValidHexColor };

function estimateUtf8BytesBounded(str: string, remaining: number): number {
  if (str.length > remaining) return remaining + 1;
  let bytes = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
    if (bytes > remaining) return bytes;
  }
  return bytes;
}

function checkObjectJsonBudget(
  input: unknown,
  maxBytes: number,
): { ok: true; bytes: number } | { ok: false; error: string; bytes: number } {
  let bytes = 0;
  const ancestors = new Set<object>();

  const addBytes = (n: number): boolean => {
    bytes += n;
    return bytes <= maxBytes;
  };

  const walk = (val: unknown, depth: number): string | null => {
    if (depth > DISPLAY_PROFILE_MAX_DEPTH) {
      return `Display profile exceeds maximum nesting depth (${DISPLAY_PROFILE_MAX_DEPTH})`;
    }
    if (val === null) {
      return addBytes(4) ? null : `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
    }
    const t = typeof val;
    if (t === "boolean") {
      return addBytes(val ? 4 : 5) ? null : `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
    }
    if (t === "number") {
      const len = Number.isFinite(val as number) ? String(val).length : 4;
      return addBytes(len) ? null : `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
    }
    if (t === "string") {
      const s = val as string;
      const needed = estimateUtf8BytesBounded(s, maxBytes - bytes - 2) + 2;
      return addBytes(needed) ? null : `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
    }
    if (t === "bigint") {
      return "Invalid JSON: BigInt values are not supported in DisplayProfile";
    }
    if (t !== "object") {
      return addBytes(4) ? null : `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
    }

    const obj = val as object;
    if (ancestors.has(obj)) {
      return "Invalid JSON: Circular reference detected";
    }
    const isArr = Array.isArray(obj);
    const proto = Object.getPrototypeOf(obj);
    if (
      (!isArr && proto !== null && proto !== Object.prototype) ||
      typeof (obj as { toJSON?: unknown }).toJSON === "function"
    ) {
      return "Invalid JSON: DisplayProfile must contain plain JSON values only";
    }

    ancestors.add(obj);
    try {
      if (isArr) {
        if (!addBytes(2)) return `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
        for (let i = 0; i < obj.length; i += 1) {
          if (i > 0 && !addBytes(1)) return `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
          const err = walk(obj[i], depth + 1);
          if (err) return err;
        }
        return null;
      }
      if (!addBytes(2)) return `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
      const keys = Object.keys(obj);
      if (keys.length > maxBytes) {
        return `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
      }
      const record = obj as Record<string, unknown>;
      let emitted = 0;
      for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i]!;
        const v = record[key];
        if (v === undefined || typeof v === "function" || typeof v === "symbol") continue;
        if (emitted > 0 && !addBytes(1)) return `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
        const keyBytes = estimateUtf8BytesBounded(key, maxBytes - bytes - 3) + 3;
        if (!addBytes(keyBytes)) return `Display profile exceeds 16 KiB limit (>${maxBytes} bytes)`;
        const err = walk(v, depth + 1);
        if (err) return err;
        emitted += 1;
      }
      return null;
    } finally {
      ancestors.delete(obj);
    }
  };

  const err = walk(input, 0);
  if (err) return { ok: false, error: err, bytes };
  return { ok: true, bytes };
}

/**
 * Browser-safe Display Profile v1 validator using @tabula-ui/tokens/contrast-engine:
 * - Enforces 16 KiB UTF-8 byte cap BEFORE unbounded `TextEncoder` or `JSON.stringify`
 * - Enforces recursion MAX_DEPTH = 16
 * - Enforces control-char-stripped URL denylist (url(, //, http/https/data/blob/file/javascript/vbscript)
 * - Enforces strict hex validation & schema constraints
 */
export function validateDisplayProfileBrowser(
  input: string | DisplayProfileV1,
): { ok: boolean; errors: string[]; bytes: number; profile?: DisplayProfileV1 } {
  let rawString: string;
  if (typeof input === "string") {
    // Wave O P1-15: Reject oversized strings in O(1) BEFORE TextEncoder/JSON.parse
    // (every UTF-16 code unit encodes to >= 1 UTF-8 byte).
    if (input.length > MAX_DISPLAY_PROFILE_BYTES) {
      return {
        ok: false,
        errors: [`Display profile exceeds 16 KiB limit (${input.length} > ${MAX_DISPLAY_PROFILE_BYTES} bytes)`],
        bytes: input.length,
      };
    }
    rawString = input;
  } else {
    // Wave O P1-15: Enforce bounded size/depth/cycle budget BEFORE invoking JSON.stringify.
    const budget = checkObjectJsonBudget(input, MAX_DISPLAY_PROFILE_BYTES);
    if (!budget.ok) {
      return {
        ok: false,
        errors: [budget.error],
        bytes: budget.bytes,
      };
    }
    try {
      rawString = JSON.stringify(input);
    } catch (err) {
      return {
        ok: false,
        errors: [`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`],
        bytes: 0,
      };
    }
  }
  const bytes = new TextEncoder().encode(rawString).length;
  if (bytes > MAX_DISPLAY_PROFILE_BYTES) {
    return {
      ok: false,
      errors: [`Display profile exceeds 16 KiB limit (${bytes} > ${MAX_DISPLAY_PROFILE_BYTES} bytes)`],
      bytes,
    };
  }

  let parsed: unknown;
  try {
    parsed = typeof input === "string" ? JSON.parse(input) : input;
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`],
      bytes,
    };
  }

  const res = validateDisplayProfile(parsed, displayProfileSchema as unknown as Record<string, unknown>);
  if (!res.ok) {
    return { ok: false, errors: res.errors, bytes: res.bytes };
  }
  return { ok: true, errors: [], bytes: res.bytes, profile: parsed as DisplayProfileV1 };
}

/** Derives a full palette from a validated seed hex + ground preset + dark/light mode. */
export function derivePaletteFromSeed(
  seedHex: string,
  ground: "paper" | "amoled_ink" | "sepia" | "custom",
  mode: "light" | "dark",
  overrides?: Record<string, string>,
): Record<string, string> {
  const base = mode === "dark" ? { ...BASE_DARK_PALETTE } : { ...BASE_LIGHT_PALETTE };
  const safeSeed = isValidHexColor(seedHex) ? seedHex : DEFAULT_CUSTOM_SEED;
  const seed = srgbToOklch(safeSeed);

  if (ground === "amoled_ink" && mode === "dark") {
    base["background"] = "#000000";
    base["surface"] = "#0A0A0A";
    base["surface-subtle"] = "#0A0A0A";
    base["surface-elevated"] = "#141414";
    base["card"] = "#121212";
    base["popover"] = "#121212";
    base["composer"] = "#161616";
    base["field-bg"] = "#161616";
    base["muted"] = "#1D1D1D";
    base["accent"] = "#1D1D1D";
    base["sidebar"] = "#0A0A0A";
  } else if (ground === "sepia" && mode === "light") {
    base["background"] = "#FAF5EB";
    base["surface"] = "#F2EBDD";
    base["surface-subtle"] = "#F2EBDD";
    base["surface-elevated"] = "#FFFDF8";
    base["card"] = "#FFFDF8";
    base["popover"] = "#FFFDF8";
    base["composer"] = "#EFE8D8";
    base["field-bg"] = "#FFFDF8";
    base["muted"] = "#E7DEC9";
    base["accent"] = "#EFE8D8";
    base["sidebar"] = "#F2EBDD";
  }

  const primaryHex = oklchToSrgbHex(mode === "dark" ? 0.78 : 0.34, Math.min(seed.C, 0.14), seed.H);
  base["primary"] = primaryHex;
  base["primary-busy"] = oklchToSrgbHex(mode === "dark" ? 0.68 : 0.42, Math.min(seed.C, 0.14), seed.H);
  base["ring"] = primaryHex;
  base["sidebar-primary"] = primaryHex;
  base["sidebar-ring"] = primaryHex;

  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (Object.hasOwn(base, key) && isValidHexColor(value)) {
        base[key] = value;
      }
    }
  }
  return base;
}

export function checkAndRemediatePalette(
  palette: Record<string, string>,
): {
  beforeOk: boolean;
  beforeFailures: ContrastFailure[];
  afterOk: boolean;
  afterFailures: ContrastFailure[];
  palette: Record<string, string>;
  adjusted: Array<{ token: string; from: string; to: string }>;
} {
  const before = validatePaletteContrast(palette, CONTRAST_PAIRS);
  const res = remediatePaletteContrast(palette, CONTRAST_PAIRS, { steps: 12 });
  return {
    beforeOk: before.ok,
    beforeFailures: res.beforeFailures,
    afterOk: res.afterFailures.length === 0,
    afterFailures: res.afterFailures,
    palette: res.palette,
    adjusted: res.adjusted,
  };
}

export interface DisplayProfileStorageOptions {
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  storageKey?: string;
}

export function loadStoredDisplayProfile(
  storageOrOpts?: Pick<Storage, "getItem"> | DisplayProfileStorageOptions | null,
): DisplayProfileV1 {
  try {
    const isOpts =
      storageOrOpts !== null &&
      typeof storageOrOpts === "object" &&
      ("storage" in storageOrOpts || "storageKey" in storageOrOpts);
    const store = isOpts
      ? (storageOrOpts as DisplayProfileStorageOptions).storage === undefined
        ? globalThis.localStorage
        : (storageOrOpts as DisplayProfileStorageOptions).storage
      : storageOrOpts === undefined
        ? globalThis.localStorage
        : (storageOrOpts as Pick<Storage, "getItem"> | null);
    const key = isOpts
      ? (storageOrOpts as DisplayProfileStorageOptions).storageKey ?? DISPLAY_PROFILE_STORAGE_KEY
      : DISPLAY_PROFILE_STORAGE_KEY;
    const raw = store?.getItem(key);
    if (!raw) return structuredClone(DEFAULT_DISPLAY_PROFILE);
    const check = validateDisplayProfileBrowser(raw);
    return check.ok && check.profile ? check.profile : structuredClone(DEFAULT_DISPLAY_PROFILE);
  } catch {
    return structuredClone(DEFAULT_DISPLAY_PROFILE);
  }
}

export function saveStoredDisplayProfile(
  profile: DisplayProfileV1,
  storageOrOpts?: Pick<Storage, "setItem"> | DisplayProfileStorageOptions | null,
): { ok: boolean; errors: string[] } {
  const check = validateDisplayProfileBrowser(profile);
  if (!check.ok) return { ok: false, errors: check.errors };
  try {
    const isOpts =
      storageOrOpts !== null &&
      typeof storageOrOpts === "object" &&
      ("storage" in storageOrOpts || "storageKey" in storageOrOpts);
    const store = isOpts
      ? (storageOrOpts as DisplayProfileStorageOptions).storage === undefined
        ? globalThis.localStorage
        : (storageOrOpts as DisplayProfileStorageOptions).storage
      : storageOrOpts === undefined
        ? globalThis.localStorage
        : (storageOrOpts as Pick<Storage, "setItem"> | null);
    const key = isOpts
      ? (storageOrOpts as DisplayProfileStorageOptions).storageKey ?? DISPLAY_PROFILE_STORAGE_KEY
      : DISPLAY_PROFILE_STORAGE_KEY;
    if (!store) return { ok: false, errors: ["Storage unavailable"] };
    store.setItem(key, JSON.stringify(profile));
  } catch {
    return { ok: false, errors: ["Storage unavailable"] };
  }
  return { ok: true, errors: [] };
}

/** Subscribes to cross-tab storage updates for display profile changes (P1-06). */
export function subscribeDisplayProfileStorage(
  onUpdate: (profile: DisplayProfileV1) => void,
  storageKey: string = DISPLAY_PROFILE_STORAGE_KEY,
): () => void {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return () => {};
  }
  const handler = (event: StorageEvent) => {
    if (event.key !== storageKey) return;
    if (!event.newValue) {
      onUpdate(structuredClone(DEFAULT_DISPLAY_PROFILE));
      return;
    }
    const check = validateDisplayProfileBrowser(event.newValue);
    if (check.ok && check.profile) {
      onUpdate(check.profile);
    }
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

export const PALETTE_TOKEN_NAMES: readonly string[] = Object.keys(BASE_LIGHT_PALETTE);

const rawOverrideEnum = (
  displayProfileSchema as {
    $defs?: { overrides?: { propertyNames?: { enum?: string[] } } };
  }
).$defs?.overrides?.propertyNames?.enum;

export const ALLOWED_OVERRIDE_KEYS: ReadonlySet<string> = new Set(
  Array.isArray(rawOverrideEnum) ? rawOverrideEnum : PALETTE_TOKEN_NAMES,
);

export function resolveEffectiveAppearance(
  appearance: "account" | "system" | "light" | "dark" | undefined,
  rootEl?: HTMLElement | null,
): "light" | "dark" {
  if (appearance === "dark" || appearance === "light") return appearance;
  const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (appearance === "account" || appearance === undefined) {
    if (target) {
      return isDocumentDark(target) ? "dark" : "light";
    }
  }
  try {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)")?.matches) {
      return "dark";
    }
  } catch {
    // Fallback to light when matchMedia is unavailable.
  }
  return "light";
}

export function validateProfileContrastGate(
  profile: DisplayProfileV1,
  rootEl?: HTMLElement | null,
): { ok: boolean; failures: ContrastFailure[] } {
  if (profile.color?.source !== "custom" || !profile.color.custom) {
    return { ok: true, failures: [] };
  }
  const custom = profile.color.custom;
  const seed = custom.seed ?? DEFAULT_CUSTOM_SEED;
  const ground = custom.ground ?? "paper";

  const modesToCheck: Array<"light" | "dark"> = [];
  if (custom.light && Object.keys(custom.light).length > 0) modesToCheck.push("light");
  if (custom.dark && Object.keys(custom.dark).length > 0) modesToCheck.push("dark");
  if (modesToCheck.length === 0) {
    modesToCheck.push(resolveEffectiveAppearance(profile.color.appearance, rootEl));
  }

  const failures: ContrastFailure[] = [];
  for (const mode of modesToCheck) {
    const overrides = mode === "dark" ? custom.dark : custom.light;
    const raw = derivePaletteFromSeed(seed, ground, mode, overrides);
    const res = checkAndRemediatePalette(raw);
    if (!res.afterOk) {
      failures.push(...res.afterFailures);
    }
  }
  return { ok: failures.length === 0, failures };
}

/** Tracks inline palette CSS variable names written by Tabula per target element so host-owned inline styles are never erased (Wave K). */
const OWNED_INLINE_PALETTE_TOKENS = new WeakMap<HTMLElement, Set<string>>();

function clearOwnedInlinePaletteTokens(target: HTMLElement): void {
  const owned = OWNED_INLINE_PALETTE_TOKENS.get(target);
  if (owned) {
    for (const token of owned) {
      target.style.removeProperty(`--${token}`);
    }
    OWNED_INLINE_PALETTE_TOKENS.delete(target);
    if (target.getAttribute("data-display-profile") === "custom") {
      target.removeAttribute("data-display-profile");
    }
  }
}

/**
 * Applies Display Profile overrides strictly to target root element CSS custom properties.
 * Validates and remediates the profile up-front BEFORE mutating target styles (P1-14, Wave K),
 * clamps fontScale and codeScale, and only clears inline palette tokens previously owned by Tabula.
 */
export function applyDisplayProfileToDocument(
  profile: DisplayProfileV1,
  rootEl?: HTMLElement | null,
): boolean {
  const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!target) return false;

  // Validate BEFORE mutating or clearing any existing inline styles on target
  const validated = validateDisplayProfileBrowser(profile);
  if (!validated.ok || !validated.profile) {
    return false;
  }
  const safeProfile = validated.profile;

  // If custom palette is requested, derive & verify WCAG AA remediation BEFORE mutating target styles
  let customPalette: Record<string, string> | null = null;
  if (safeProfile.color?.source === "custom" && safeProfile.color.custom) {
    const mode = resolveEffectiveAppearance(safeProfile.color.appearance, target);
    const overrides = mode === "dark" ? safeProfile.color.custom.dark : safeProfile.color.custom.light;
    const raw = derivePaletteFromSeed(
      safeProfile.color.custom.seed ?? DEFAULT_CUSTOM_SEED,
      safeProfile.color.custom.ground ?? "paper",
      mode,
      overrides,
    );
    const remediated = checkAndRemediatePalette(raw);
    if (!remediated.afterOk) {
      return false;
    }
    customPalette = remediated.palette;
  }

  const fontScale = safeProfile.typography?.fontScale ?? 1.0;
  const effectiveScale = clampEffectiveFontScale(1.0, fontScale);
  target.style.setProperty("--tb-font-scale", String(effectiveScale));
  const explicitSingle = safeProfile.layout?.paneMode === "single";
  if (explicitSingle) {
    target.setAttribute("data-single-pane", "true");
    target.setAttribute("data-single-pane-explicit", "true");
    target.removeAttribute("data-single-pane-forced");
  } else if (isSinglePaneForced(effectiveScale)) {
    target.setAttribute("data-single-pane", "true");
    target.removeAttribute("data-single-pane-explicit");
    target.setAttribute("data-single-pane-forced", "true");
  } else {
    target.removeAttribute("data-single-pane");
    target.removeAttribute("data-single-pane-explicit");
    target.removeAttribute("data-single-pane-forced");
  }

  const codeScale = clampCodeScale(safeProfile.typography?.codeScale ?? 0.9);
  target.style.setProperty("--code-scale", `${codeScale}em`);

  const fontFamily = safeProfile.typography?.fontFamily;
  if (fontFamily && fontFamily !== "sans") {
    const stack = TABULA_FONT_FAMILY_STACKS[fontFamily];
    if (stack) {
      target.style.setProperty("--tb-font-sans", stack);
      target.style.setProperty("--font-sans", stack);
    }
    target.setAttribute("data-font-family", fontFamily);
  } else {
    target.style.removeProperty("--tb-font-sans");
    target.style.removeProperty("--font-sans");
    if (fontFamily === "sans") target.setAttribute("data-font-family", "sans");
    else target.removeAttribute("data-font-family");
  }

  const cjkTracking = safeProfile.typography?.cjkTracking;
  if (cjkTracking) {
    target.style.setProperty("--tb-tracking-cjk", TABULA_CJK_TRACKING_VALUES[cjkTracking]);
    target.setAttribute("data-cjk-tracking", cjkTracking);
  } else {
    target.style.removeProperty("--tb-tracking-cjk");
    target.removeAttribute("data-cjk-tracking");
  }

  const cjkLineHeight = safeProfile.typography?.cjkLineHeight ?? "auto";
  if (cjkLineHeight === "auto") {
    target.style.removeProperty("--leading-normal");
    target.style.removeProperty("--tb-lh-cjk");
    target.style.removeProperty("--tb-lh-mixed");
  } else {
    target.style.setProperty("--leading-normal", cjkLineHeight);
    target.style.setProperty("--tb-lh-cjk", cjkLineHeight);
    target.style.setProperty("--tb-lh-mixed", cjkLineHeight);
  }

  const densityPad =
    safeProfile.density === "compact" ? "0.5rem" : safeProfile.density === "comfortable" ? "1rem" : "0.75rem";
  target.style.setProperty("--tb-density-pad", densityPad);

  if (customPalette) {
    const prevOwned = OWNED_INLINE_PALETTE_TOKENS.get(target);
    const nextOwned = new Set<string>();
    for (const [token, hex] of Object.entries(customPalette)) {
      if (isValidHexColor(hex, { allowAlpha: true })) {
        target.style.setProperty(`--${token}`, hex);
        nextOwned.add(token);
      }
    }
    if (prevOwned) {
      for (const token of prevOwned) {
        if (!nextOwned.has(token)) {
          target.style.removeProperty(`--${token}`);
        }
      }
    }
    OWNED_INLINE_PALETTE_TOKENS.set(target, nextOwned);
    target.setAttribute("data-display-profile", "custom");
    return true;
  }

  clearOwnedInlinePaletteTokens(target);
  return true;
}

export interface ThemeContrastSummary {
  ratio: number;
  grade: "AAA" | "AA" | "Fail";
  label: string;
}

/** Computes real WCAG 2.2 foreground-on-background contrast ratio for any canonical or legacy theme ID. */
export function getThemeContrastSummary(themeId: string): ThemeContrastSummary {
  const canonical = resolveCanonicalThemeId(themeId);
  if (!canonical) {
    throw new Error(`Unknown Tabula theme id for contrast summary: "${themeId}"`);
  }
  const pair = getCanonicalThemeContrastPair(canonical);
  const ratio = contrastRatio(pair.foreground, pair.background);
  const grade: "AAA" | "AA" | "Fail" = ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "Fail";
  return {
    ratio,
    grade,
    label: `${ratio.toFixed(1)}:1 ${grade}`,
  };
}
