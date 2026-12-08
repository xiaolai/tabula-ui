export const DISPLAY_PROFILE_MAX_BYTES: number;
export const DISPLAY_PROFILE_MAX_NODES: number;
export const MAX_DEPTH: number;
export const FONT_SCALE_MIN: number;
export const FONT_SCALE_MAX: number;
export const EFFECTIVE_FONT_SCALE_MIN: number;
export const EFFECTIVE_FONT_SCALE_MAX: number;
export const CODE_SCALE_MIN: number;
export const CODE_SCALE_MAX: number;
export const GROUND_TOKENS: Set<string>;

export interface RgbaBytes {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface OklchColor {
  L: number;
  C: number;
  H: number;
}

export interface ContrastPair {
  on: string;
  ground: string;
  over?: string;
}

export interface ContrastGroup {
  minRatio: number;
  wcag?: string;
  pairs: ContrastPair[];
}

export interface ContrastPairsConfig {
  groups: Record<string, ContrastGroup>;
}

export interface ContrastFailure {
  group: string;
  on: string;
  over: string | null;
  ground: string;
  onHex?: string;
  groundHex?: string;
  ratio: number;
  minRatio: number;
  reason?: string;
}

export interface ValidationResult {
  ok: boolean;
  failures: ContrastFailure[];
}

export interface ProfileValidationResult {
  ok: boolean;
  errors: string[];
  bytes: number;
}

export function isValidHexColor(hex: unknown, options?: { allowAlpha?: boolean }): hex is string;
export function parseHex(hex: string): RgbaBytes;
export function relativeLuminance(hex6: string): number;
export function contrastRatio(a: string, b: string): number;
export function over(top: string, ground: string): string;
export function srgbToOklch(hex6: string): OklchColor;
export function oklchToSrgbHex(L: number, C: number, H: number): string;
export function evaluatePairContrast(
  palette: Record<string, string>,
  pair: ContrastPair
): {
  ok: boolean;
  ratio: number;
  reason?: string;
  effectiveOn?: string;
  effectiveGround?: string;
};
export function validatePaletteContrast(
  palette: Record<string, string>,
  contrastPairs: ContrastPairsConfig
): ValidationResult;
export function remediatePaletteContrast(
  inputPalette: Record<string, string>,
  contrastPairs: ContrastPairsConfig,
  options?: { clampSurfaceDelta?: boolean; maxSurfaceDeltaL?: number; steps?: number }
): {
  palette: Record<string, string>;
  adjusted: Array<{ token: string; from: string; to: string }>;
  beforeFailures: ContrastFailure[];
  afterFailures: ContrastFailure[];
};
export function hasDisallowedUrl(str: string): boolean;
export function validateDisplayProfile(
  input: unknown,
  schema: Record<string, unknown>
): ProfileValidationResult;
export function clampFontScale(value: number): number;
export function clampCodeScale(value: number): number;
export function clampEffectiveFontScale(systemFontScale: number, profileFontScale?: number): number;
export function isSinglePaneForced(effectiveScale: number): boolean;
