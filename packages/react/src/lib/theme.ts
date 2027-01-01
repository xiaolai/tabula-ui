export type BuiltInPairedThemeId =
  | "washi-sumi"
  | "nord"
  | "dracula"
  | "gruvbox"
  | "solarized";

export type PairedThemeId = BuiltInPairedThemeId | (string & {});

export type BuiltInCanonicalThemeId =
  | "washi"
  | "sumi"
  | "nord-light"
  | "nord-dark"
  | "dracula-light"
  | "dracula-dark"
  | "gruvbox-light"
  | "gruvbox-dark"
  | "solarized-light"
  | "solarized-dark";

export type CanonicalThemeId = BuiltInCanonicalThemeId | (string & {});

/** @deprecated Legacy classic/OKLCH IDs accepted only by the read-only migration decoder. */
export type LegacyThemeId =
  | "alabaster-cobalt-light"
  | "alabaster-cobalt-dark"
  | "limestone-terracotta-light"
  | "limestone-terracotta-dark"
  | "stone-pine-light"
  | "stone-pine-dark"
  | "neutral-light"
  | "neutral-dark"
  | "imperium"
  | "tessera"
  | "vexillum"
  | "laurel";

export type ThemeId = CanonicalThemeId | LegacyThemeId;
export type ThemeSelection = ThemeId | "system";

export interface ThemePack {
  readonly id?: string;
  readonly pairedThemes: readonly PairedThemeMeta[];
  readonly modes: readonly ThemeMeta[];
}

export interface PairedThemeMeta {
  id: PairedThemeId;
  label: string;
  shortLabel: string;
  summary: string;
  swatchVar: string;
  lightThemeId: CanonicalThemeId;
  darkThemeId: CanonicalThemeId;
}

export const PAIRED_THEMES: readonly PairedThemeMeta[] = [
  {
    id: "washi-sumi",
    label: "Washi & Sumi",
    shortLabel: "Washi & Sumi",
    summary: "Default crisp white Washi light & deep charcoal Sumi dark",
    swatchVar: "var(--swatch-washi-sumi)",
    lightThemeId: "washi",
    darkThemeId: "sumi",
  },
  {
    id: "nord",
    label: "Nord",
    shortLabel: "Nord",
    summary: "Arctic Snow Storm light and Polar Night dark with Frost accents",
    swatchVar: "var(--swatch-nord)",
    lightThemeId: "nord-light",
    darkThemeId: "nord-dark",
  },
  {
    id: "dracula",
    label: "Dracula",
    shortLabel: "Dracula",
    summary: "Crisp Alucard light and classic Dracula dark with vivid violet accents",
    swatchVar: "var(--swatch-dracula)",
    lightThemeId: "dracula-light",
    darkThemeId: "dracula-dark",
  },
  {
    id: "gruvbox",
    label: "Gruvbox",
    shortLabel: "Gruvbox",
    summary: "Warm parchment light and retro groove dark with terracotta-amber accents",
    swatchVar: "var(--swatch-gruvbox)",
    lightThemeId: "gruvbox-light",
    darkThemeId: "gruvbox-dark",
  },
  {
    id: "solarized",
    label: "Solarized",
    shortLabel: "Solarized",
    summary: "Precision low-glare Solarized light and deep teal Solarized dark",
    swatchVar: "var(--swatch-solarized)",
    lightThemeId: "solarized-light",
    darkThemeId: "solarized-dark",
  },
];

export interface ThemeMeta {
  id: CanonicalThemeId;
  pairedTheme: PairedThemeId;
  label: string;
  shortLabel: string;
  group: "paired";
  scheme: "light" | "dark";
  dataTheme: CanonicalThemeId;
  dataAppearance: "light" | "dark";
  cardTheme: CanonicalThemeId;
  summary: string;
}

export const QUICK_THEME_STORAGE_KEY = "tabula.quick_theme.v1";

/** Canonical 10-mode theme catalog: 5 Paired Themes × Light & Dark. */
export const THEME_CATALOG: readonly ThemeMeta[] = [
  {
    id: "washi",
    pairedTheme: "washi-sumi",
    label: "Washi (Light)",
    shortLabel: "Washi",
    group: "paired",
    scheme: "light",
    dataTheme: "washi",
    dataAppearance: "light",
    cardTheme: "washi",
    summary: "Crisp pure white canvas with cool-neutral surfaces and electric blue",
  },
  {
    id: "sumi",
    pairedTheme: "washi-sumi",
    label: "Sumi (Dark)",
    shortLabel: "Sumi",
    group: "paired",
    scheme: "dark",
    dataTheme: "sumi",
    dataAppearance: "dark",
    cardTheme: "sumi",
    summary: "Deep charcoal ink canvas with luminous blue accents",
  },
  {
    id: "nord-light",
    pairedTheme: "nord",
    label: "Nord (Light)",
    shortLabel: "Nord Light",
    group: "paired",
    scheme: "light",
    dataTheme: "nord-light",
    dataAppearance: "light",
    cardTheme: "nord-light",
    summary: "Arctic Snow Storm canvas with Frost blue-slate accents",
  },
  {
    id: "nord-dark",
    pairedTheme: "nord",
    label: "Nord (Dark)",
    shortLabel: "Nord Dark",
    group: "paired",
    scheme: "dark",
    dataTheme: "nord-dark",
    dataAppearance: "dark",
    cardTheme: "nord-dark",
    summary: "Polar Night slate dark with crisp Frost cyan highlights",
  },
  {
    id: "dracula-light",
    pairedTheme: "dracula",
    label: "Dracula (Light)",
    shortLabel: "Dracula Light",
    group: "paired",
    scheme: "light",
    dataTheme: "dracula-light",
    dataAppearance: "light",
    cardTheme: "dracula-light",
    summary: "Crisp Alucard light surface with vivid violet primary",
  },
  {
    id: "dracula-dark",
    pairedTheme: "dracula",
    label: "Dracula (Dark)",
    shortLabel: "Dracula Dark",
    group: "paired",
    scheme: "dark",
    dataTheme: "dracula-dark",
    dataAppearance: "dark",
    cardTheme: "dracula-dark",
    summary: "Classic Dracula dark indigo with luminous lavender primary",
  },
  {
    id: "gruvbox-light",
    pairedTheme: "gruvbox",
    label: "Gruvbox (Light)",
    shortLabel: "Gruvbox Light",
    group: "paired",
    scheme: "light",
    dataTheme: "gruvbox-light",
    dataAppearance: "light",
    cardTheme: "gruvbox-light",
    summary: "Warm parchment canvas with fired terracotta-amber accents",
  },
  {
    id: "gruvbox-dark",
    pairedTheme: "gruvbox",
    label: "Gruvbox (Dark)",
    shortLabel: "Gruvbox Dark",
    group: "paired",
    scheme: "dark",
    dataTheme: "gruvbox-dark",
    dataAppearance: "dark",
    cardTheme: "gruvbox-dark",
    summary: "Retro groove dark espresso with warm sunlit orange accents",
  },
  {
    id: "solarized-light",
    pairedTheme: "solarized",
    label: "Solarized (Light)",
    shortLabel: "Solarized Light",
    group: "paired",
    scheme: "light",
    dataTheme: "solarized-light",
    dataAppearance: "light",
    cardTheme: "solarized-light",
    summary: "Precision low-glare cream canvas with cobalt blue accents",
  },
  {
    id: "solarized-dark",
    pairedTheme: "solarized",
    label: "Solarized (Dark)",
    shortLabel: "Solarized Dark",
    group: "paired",
    scheme: "dark",
    dataTheme: "solarized-dark",
    dataAppearance: "dark",
    cardTheme: "solarized-dark",
    summary: "Deep oceanic teal dark with crisp sky-blue highlights",
  },
];

/** Read-only migration map from retired classic/OKLCH server or storage IDs to canonical paired modes. */
export const LEGACY_THEME_TO_PAIRED: Readonly<Record<LegacyThemeId, CanonicalThemeId>> = {
  "alabaster-cobalt-light": "washi",
  "alabaster-cobalt-dark": "sumi",
  "limestone-terracotta-light": "washi",
  "limestone-terracotta-dark": "sumi",
  "stone-pine-light": "washi",
  "stone-pine-dark": "sumi",
  "neutral-light": "washi",
  "neutral-dark": "sumi",
  imperium: "washi",
  tessera: "washi",
  vexillum: "washi",
  laurel: "sumi",
};

const CANONICAL_THEME_BY_ID = new Map<string, ThemeMeta>(THEME_CATALOG.map((m) => [m.id, m]));
const BUILTIN_PAIRED_BY_ID = new Map<string, PairedThemeMeta>(PAIRED_THEMES.map((p) => [p.id, p]));

const DARK_THEME_IDS = new Set<string>(
  THEME_CATALOG.filter((m) => m.scheme === "dark").map((m) => m.id),
);

const LIGHT_THEME_IDS = new Set<string>(
  THEME_CATALOG.filter((m) => m.scheme === "light").map((m) => m.id),
);

const SAFE_PACK_ID_RE = /^[a-z][a-z0-9-]*$/;
const RESERVED_THEME_IDS = new Set<string>([
  "system",
  "light",
  "dark",
  ...CANONICAL_THEME_BY_ID.keys(),
  ...BUILTIN_PAIRED_BY_ID.keys(),
  ...(Object.keys(LEGACY_THEME_TO_PAIRED) as LegacyThemeId[]),
]);

const customPairedRegistry = new Map<string, Map<symbol, PairedThemeMeta>>();
const customModeRegistry = new Map<string, Map<symbol, ThemeMeta>>();

function getLatestEntry<T>(entries: Map<symbol, T> | undefined): T | undefined {
  if (!entries || entries.size === 0) return undefined;
  let latest: T | undefined;
  for (const value of entries.values()) {
    latest = value;
  }
  return latest;
}

function findScopedMode(id: string, themePacks?: readonly ThemePack[]): ThemeMeta | undefined {
  if (themePacks) {
    for (let i = themePacks.length - 1; i >= 0; i -= 1) {
      const pack = themePacks[i]!;
      for (let j = pack.modes.length - 1; j >= 0; j -= 1) {
        const mode = pack.modes[j]!;
        if (mode.id === id) return mode;
      }
    }
  }
  return getLatestEntry(customModeRegistry.get(id));
}

function findScopedPaired(
  id: string,
  themePacks?: readonly ThemePack[],
): PairedThemeMeta | undefined {
  if (themePacks) {
    for (let i = themePacks.length - 1; i >= 0; i -= 1) {
      const pack = themePacks[i]!;
      for (let j = pack.pairedThemes.length - 1; j >= 0; j -= 1) {
        const paired = pack.pairedThemes[j]!;
        if (paired.id === id) return paired;
      }
    }
  }
  return getLatestEntry(customPairedRegistry.get(id));
}

function assertSafeCustomId(id: string, kind: string): void {
  if (typeof id !== "string" || !SAFE_PACK_ID_RE.test(id)) {
    throw new Error(`Invalid custom ${kind} theme id "${String(id)}"`);
  }
  if (RESERVED_THEME_IDS.has(id)) {
    throw new Error(`Custom ${kind} theme id "${id}" cannot override built-in or reserved id`);
  }
}

export function validateThemePack(pack: ThemePack): void {
  if (!pack || !Array.isArray(pack.pairedThemes) || !Array.isArray(pack.modes)) {
    throw new Error("ThemePack must provide pairedThemes and modes arrays");
  }
  for (const p of pack.pairedThemes) {
    assertSafeCustomId(p.id, "paired");
    assertSafeCustomId(p.lightThemeId, "light mode");
    assertSafeCustomId(p.darkThemeId, "dark mode");
  }
  for (const m of pack.modes) {
    assertSafeCustomId(m.id, "mode");
    if (m.scheme !== "light" && m.scheme !== "dark") {
      throw new Error(`Custom mode "${m.id}" has invalid scheme "${String(m.scheme)}"`);
    }
  }
}

export function registerThemePack(pack: ThemePack): () => void {
  validateThemePack(pack);
  const token = Symbol();
  const pairedIds: string[] = [];
  const modeIds: string[] = [];

  for (const p of pack.pairedThemes) {
    let entries = customPairedRegistry.get(p.id);
    if (!entries) {
      entries = new Map<symbol, PairedThemeMeta>();
      customPairedRegistry.set(p.id, entries);
    }
    entries.set(token, p);
    pairedIds.push(p.id);
  }
  for (const m of pack.modes) {
    let entries = customModeRegistry.get(m.id);
    if (!entries) {
      entries = new Map<symbol, ThemeMeta>();
      customModeRegistry.set(m.id, entries);
    }
    entries.set(token, m);
    modeIds.push(m.id);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const id of pairedIds) {
      const entries = customPairedRegistry.get(id);
      if (!entries) continue;
      entries.delete(token);
      if (entries.size === 0) customPairedRegistry.delete(id);
    }
    for (const id of modeIds) {
      const entries = customModeRegistry.get(id);
      if (!entries) continue;
      entries.delete(token);
      if (entries.size === 0) customModeRegistry.delete(id);
    }
  };
}

export function getRegisteredPairedThemes(
  themePacks?: readonly ThemePack[],
): readonly PairedThemeMeta[] {
  const hasContext = Boolean(themePacks && themePacks.length > 0);
  if (customPairedRegistry.size === 0 && !hasContext) return PAIRED_THEMES;
  const merged = new Map<string, PairedThemeMeta>();
  for (const [id, entries] of customPairedRegistry) {
    const latest = getLatestEntry(entries);
    if (latest) merged.set(id, latest);
  }
  if (themePacks) {
    for (const pack of themePacks) {
      for (const p of pack.pairedThemes) {
        merged.set(p.id, p);
      }
    }
  }
  return merged.size === 0 ? PAIRED_THEMES : [...PAIRED_THEMES, ...merged.values()];
}

export function getRegisteredThemeCatalog(
  themePacks?: readonly ThemePack[],
): readonly ThemeMeta[] {
  const hasContext = Boolean(themePacks && themePacks.length > 0);
  if (customModeRegistry.size === 0 && !hasContext) return THEME_CATALOG;
  const merged = new Map<string, ThemeMeta>();
  for (const [id, entries] of customModeRegistry) {
    const latest = getLatestEntry(entries);
    if (latest) merged.set(id, latest);
  }
  if (themePacks) {
    for (const pack of themePacks) {
      for (const m of pack.modes) {
        merged.set(m.id, m);
      }
    }
  }
  return merged.size === 0 ? THEME_CATALOG : [...THEME_CATALOG, ...merged.values()];
}

/** Resolves any canonical, custom registered/scoped, or legacy theme ID to a canonical mode id. */
export function resolveCanonicalThemeId(
  raw: string | null | undefined,
  themePacks?: readonly ThemePack[],
): CanonicalThemeId | null {
  if (!raw) return null;
  if (CANONICAL_THEME_BY_ID.has(raw) || findScopedMode(raw, themePacks)) {
    return raw as CanonicalThemeId;
  }
  if (Object.hasOwn(LEGACY_THEME_TO_PAIRED, raw)) {
    return LEGACY_THEME_TO_PAIRED[raw as LegacyThemeId];
  }
  return null;
}

export function getThemeMeta(id: ThemeId, themePacks?: readonly ThemePack[]): ThemeMeta {
  const canonical = resolveCanonicalThemeId(id, themePacks);
  if (!canonical) {
    throw new Error(`Unknown Tabula theme id: "${String(id)}"`);
  }
  return CANONICAL_THEME_BY_ID.get(canonical) ?? findScopedMode(canonical, themePacks)!;
}

export function getPairedThemeId(
  theme: PairedThemeId,
  dark: boolean,
  themePacks?: readonly ThemePack[],
): CanonicalThemeId {
  const meta =
    BUILTIN_PAIRED_BY_ID.get(theme) ??
    findScopedPaired(theme, themePacks) ??
    PAIRED_THEMES[0]!;
  return dark ? meta.darkThemeId : meta.lightThemeId;
}

export function getPairedThemeForMode(
  themeId: string | null | undefined,
  themePacks?: readonly ThemePack[],
): PairedThemeId {
  const canonical = resolveCanonicalThemeId(themeId, themePacks);
  if (!canonical) return "washi-sumi";
  const meta = CANONICAL_THEME_BY_ID.get(canonical) ?? findScopedMode(canonical, themePacks);
  return meta?.pairedTheme ?? "washi-sumi";
}

export function getActivePairedTheme(
  rootEl?: HTMLElement | null,
  themePacks?: readonly ThemePack[],
): PairedThemeId {
  if (typeof document === "undefined" && !rootEl) return "washi-sumi";
  const target = rootEl ?? document.documentElement;
  const theme = target.getAttribute("data-theme") ?? "";
  return getPairedThemeForMode(theme, themePacks);
}

export interface TabulaRootAttributesInput {
  theme?: ThemeSelection;
  appearance?: "system" | "light" | "dark";
  density?: "compact" | "balanced" | "comfortable";
  dir?: "ltr" | "rtl";
}

export interface TabulaRootAttributes {
  dir?: "ltr" | "rtl";
  className?: "dark";
  "data-theme"?: CanonicalThemeId;
  "data-appearance"?: "light" | "dark";
  "data-density"?: "compact" | "balanced" | "comfortable";
  style?: { "--tb-density-pad": string };
}

/**
 * Pure SSR-safe helper returning canonical HTML attributes (`data-theme`, `data-appearance`,
 * `className="dark"`, `dir`, `data-density`, and `--tb-density-pad`) for seeding `<html>`
 * or a scoped container on first paint before client hydration (Wave J).
 */
export function getTabulaRootAttributes(
  input: TabulaRootAttributesInput = {},
  themePacks?: readonly ThemePack[],
): TabulaRootAttributes {
  const attrs: TabulaRootAttributes = {};
  if (input.dir === "ltr" || input.dir === "rtl") {
    attrs.dir = input.dir;
  }
  if (input.theme !== undefined && input.theme !== "system") {
    const meta = getThemeMeta(input.theme, themePacks);
    attrs["data-theme"] = meta.dataTheme;
    attrs["data-appearance"] = meta.dataAppearance;
    if (meta.scheme === "dark") {
      attrs.className = "dark";
    }
  } else if (input.appearance === "light" || input.appearance === "dark") {
    attrs["data-appearance"] = input.appearance;
    if (input.appearance === "dark") {
      attrs.className = "dark";
    }
  }
  if (input.density) {
    attrs["data-density"] = input.density;
    const pad =
      input.density === "compact" ? "0.5rem" : input.density === "comfortable" ? "1rem" : "0.75rem";
    attrs.style = { "--tb-density-pad": pad };
  }
  return attrs;
}

export function applyThemeToDocument(
  selection: ThemeSelection,
  rootEl?: HTMLElement | null,
  appearance?: "system" | "light" | "dark",
  themePacks?: readonly ThemePack[],
): void {
  const root = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!root) return;
  if (selection === "system") {
    root.removeAttribute("data-theme");
    if (appearance === "light" || appearance === "dark") {
      root.setAttribute("data-appearance", appearance);
      root.classList.toggle("dark", appearance === "dark");
    } else {
      root.removeAttribute("data-appearance");
      root.classList.remove("dark");
    }
    return;
  }
  const meta = getThemeMeta(selection, themePacks);
  root.setAttribute("data-theme", meta.dataTheme);
  root.setAttribute("data-appearance", meta.dataAppearance);
  root.classList.toggle("dark", meta.scheme === "dark");
}

export function isDocumentDark(
  rootEl?: HTMLElement | null,
  themePacks?: readonly ThemePack[],
): boolean {
  if (typeof document === "undefined" && !rootEl) return false;
  const root = rootEl ?? document.documentElement;
  const theme = root.getAttribute("data-theme");
  const canonical = resolveCanonicalThemeId(theme, themePacks);
  if (canonical) {
    if (DARK_THEME_IDS.has(canonical)) return true;
    if (LIGHT_THEME_IDS.has(canonical)) return false;
    const custom = findScopedMode(canonical, themePacks);
    if (custom) return custom.scheme === "dark";
  }
  const app = root.getAttribute("data-appearance");
  if (app === "dark") return true;
  if (app === "light") return false;
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false;
  } catch {
    return false;
  }
}

export interface QuickThemeStorageOptions {
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  storageKey?: string;
  themePacks?: readonly ThemePack[];
}

export function loadStoredQuickTheme(
  storageOrOpts?: Pick<Storage, "getItem"> | QuickThemeStorageOptions | null,
  themePacks?: readonly ThemePack[],
): CanonicalThemeId | "system" | null {
  try {
    const isOpts =
      storageOrOpts !== null &&
      typeof storageOrOpts === "object" &&
      ("storage" in storageOrOpts ||
        "storageKey" in storageOrOpts ||
        "themePacks" in storageOrOpts);
    const store = isOpts
      ? (storageOrOpts as QuickThemeStorageOptions).storage === undefined
        ? globalThis.localStorage
        : (storageOrOpts as QuickThemeStorageOptions).storage
      : storageOrOpts === undefined
        ? globalThis.localStorage
        : (storageOrOpts as Pick<Storage, "getItem"> | null);
    const key = isOpts
      ? (storageOrOpts as QuickThemeStorageOptions).storageKey ?? QUICK_THEME_STORAGE_KEY
      : QUICK_THEME_STORAGE_KEY;
    const packs =
      themePacks ?? (isOpts ? (storageOrOpts as QuickThemeStorageOptions).themePacks : undefined);
    const raw = store?.getItem(key);
    if (!raw) return null;
    if (raw === "system") return "system";
    return resolveCanonicalThemeId(raw, packs);
  } catch {
    return null;
  }
}

export function saveStoredQuickTheme(
  selection: ThemeSelection,
  storageOrOpts?: Pick<Storage, "setItem"> | QuickThemeStorageOptions | null,
  themePacks?: readonly ThemePack[],
): void {
  try {
    const isOpts =
      storageOrOpts !== null &&
      typeof storageOrOpts === "object" &&
      ("storage" in storageOrOpts ||
        "storageKey" in storageOrOpts ||
        "themePacks" in storageOrOpts);
    const store = isOpts
      ? (storageOrOpts as QuickThemeStorageOptions).storage === undefined
        ? globalThis.localStorage
        : (storageOrOpts as QuickThemeStorageOptions).storage
      : storageOrOpts === undefined
        ? globalThis.localStorage
        : (storageOrOpts as Pick<Storage, "setItem"> | null);
    const key = isOpts
      ? (storageOrOpts as QuickThemeStorageOptions).storageKey ?? QUICK_THEME_STORAGE_KEY
      : QUICK_THEME_STORAGE_KEY;
    const packs =
      themePacks ?? (isOpts ? (storageOrOpts as QuickThemeStorageOptions).themePacks : undefined);
    if (!store) return;
    if (selection === "system") {
      store.setItem(key, "system");
      return;
    }
    const canonical = resolveCanonicalThemeId(selection, packs);
    if (canonical) {
      store.setItem(key, canonical);
    }
  } catch {
    // Ignore storage quota or SecurityError in restricted contexts.
  }
}

/** Subscribes to cross-tab storage updates for quick theme selection. */
export function subscribeQuickThemeStorage(
  onUpdate: (selection: CanonicalThemeId | "system" | null) => void,
  storageKey: string = QUICK_THEME_STORAGE_KEY,
  themePacks?: readonly ThemePack[],
): () => void {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return () => {};
  }
  const handler = (event: StorageEvent) => {
    if (event.key !== storageKey) return;
    if (!event.newValue) {
      onUpdate(null);
      return;
    }
    if (event.newValue === "system") {
      onUpdate("system");
      return;
    }
    onUpdate(resolveCanonicalThemeId(event.newValue, themePacks));
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
