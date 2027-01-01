export interface ThemePackPairedMeta {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly summary: string;
  readonly swatchVar: string;
  readonly lightThemeId: string;
  readonly darkThemeId: string;
}

export interface ThemePackModeMeta {
  readonly id: string;
  readonly pairedTheme: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly group: "paired";
  readonly scheme: "light" | "dark";
  readonly dataTheme: string;
  readonly dataAppearance: "light" | "dark";
  readonly cardTheme: string;
  readonly summary: string;
}

export interface ThemePackManifest {
  readonly id?: string;
  readonly pairedThemes: readonly ThemePackPairedMeta[];
  readonly modes: readonly ThemePackModeMeta[];
}

export interface ModeShadows {
  readonly xs: string;
  readonly field: string;
  readonly fieldHover: string;
  readonly fieldFocus: string;
  readonly card: string;
  readonly composer: string;
  readonly popover: string;
  readonly modal: string;
  readonly control: string;
  readonly btnPrimary: string;
  readonly btnDanger: string;
}

export interface ModeSeed {
  readonly id: string;
  readonly label: string;
  readonly shortLabel?: string;
  readonly summary?: string;
  readonly background: string;
  readonly surface: string;
  readonly card: string;
  readonly foreground: string;
  readonly mutedForeground: string;
  readonly primary: string;
  readonly primaryForeground: string;
  readonly ok: string;
  readonly warn: string;
  readonly destructive: string;
  readonly borderInk: string;
  readonly colors?: Readonly<Record<string, string>>;
  readonly shadows?: Partial<ModeShadows>;
}

export interface ThemePairSeed {
  readonly id: string;
  readonly label: string;
  readonly shortLabel?: string;
  readonly summary?: string;
  readonly light: ModeSeed;
  readonly dark: ModeSeed;
}

export interface ThemePackInput {
  readonly schema: "tabula-theme-pack.v1";
  readonly id?: string;
  readonly themes: readonly ThemePairSeed[];
}

export interface CompileThemePackOptions {
  readonly strict?: boolean;
}

export interface ContrastAdjustment {
  readonly token: string;
  readonly from: string;
  readonly to: string;
}

export interface ContrastFailure {
  readonly group: string;
  readonly on: string;
  readonly over: string | null;
  readonly ground: string;
  readonly ratio: number;
  readonly minRatio: number;
  readonly reason?: string;
}

export interface ModeCompileReport {
  readonly ok: boolean;
  readonly adjustedCount: number;
  readonly adjusted: readonly ContrastAdjustment[];
  readonly failures: readonly ContrastFailure[];
}

export interface CompiledThemePack {
  readonly css: string;
  readonly manifest: ThemePackManifest;
  readonly report: {
    readonly strict: boolean;
    readonly modes: Readonly<Record<string, ModeCompileReport>>;
  };
}

export declare const RESERVED_THEME_IDS: ReadonlySet<string>;
export declare function validateThemePackInput(pack: ThemePackInput): void;
export declare function compileThemePack(
  pack: ThemePackInput,
  options?: CompileThemePackOptions,
): CompiledThemePack;
