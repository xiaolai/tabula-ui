export interface ViewportSpec {
  width: number;
  height: number;
  label: string;
  isMobile: boolean;
  hasTouch: boolean;
}

export interface ZoomReflowPass {
  label: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export interface ZoomConfig {
  zoomPercent: number;
  enabled: boolean;
  themes: string[];
  reflowPasses: ZoomReflowPass[];
}

export interface DomViolation {
  rule: string;
  url?: string;
  theme?: string;
  viewport?: string;
  hasTouch?: boolean;
  selector?: string;
  message: string;
  ratio?: number;
  minRatio?: number;
  impact?: string;
}

export interface ThemePaletteSignature {
  background?: string;
  foreground?: string;
  primary?: string;
  card?: string;
  accent?: string;
}

export interface DomCheckOptions {
  urls: string[];
  allThemes?: boolean;
  themes?: string[];
  themeRoot?: string | null;
  viewports?: string | string[];
  zoom?: number;
  snapshotsDir?: string | null;
  skipAxe?: boolean;
  minControls?: number;
  maxTabStops?: number;
  waitUntil?: "load" | "domcontentloaded" | "networkidle" | "commit";
  readySelector?: string | null;
  navigationTimeoutMs?: number;
  networkIdleTimeoutMs?: number;
  expectedSignatures?: Record<string, ThemePaletteSignature> | false | null;
}

export interface DomCheckResult {
  ok: boolean;
  urls: string[];
  themes: string[];
  viewports: string[];
  zoom: number;
  zoomEnabled: boolean;
  skipAxe: boolean;
  snapshots: string[];
  stats: {
    runs: number;
    controlsChecked: number;
    probesExecuted: number;
    violationsCount: number;
  };
  violations: DomViolation[];
}

export interface TabTraversalCoverageInput {
  totalTabbable?: number;
  expectedReachable?: number;
  visitedCount?: number;
  evaluatedCount?: number;
  cycled?: boolean;
  hitCap?: boolean;
  abortedOnNulls?: boolean;
  maxTabStops?: number;
  nullSkips?: number;
  droppedNullSteps?: number;
}

export const ALL_THEMES: readonly string[];
export const ALL_THEMES_SET: Set<string>;
export const DARK_THEMES: Set<string>;
export const KNOWN_PRIMITIVE_WRAPPER_SLOTS: Record<string, Set<string>>;

export function validateThemes(themes: string[]): string[];
export function parseViewports(spec?: string | string[]): ViewportSpec[];
export function resolveZoomConfig(
  options?: { zoom?: number | null },
  themes?: string[]
): ZoomConfig;
export function loadCanonicalThemeSignatures(): Record<string, ThemePaletteSignature> | null;
export function assertThemeRootResolved(themeRoot: string | null | undefined, matchedCount: number): void;
export function evaluateColorScheme(theme: string, computedColorScheme: string): DomViolation[];
export function evaluateThemePaletteSignature(
  theme: string,
  rawSignature: ThemePaletteSignature,
  seenSignatures?: Map<string, string> | null,
  expectedSignatures?: Record<string, ThemePaletteSignature> | null
): DomViolation[];
export function evaluateNestedThemeOverride(
  requestedTheme: string,
  nestedScopes?: Array<{
    selector: string;
    theme: string;
    controlShare?: number;
    wrapsMain?: boolean;
  }>
): DomViolation[];
export function evaluateRuntimeDataSlots(controls: unknown[], minControls?: number): DomViolation[];
export function sanitizeAuditUrl(urlStr: string): string;
export function isSensitiveAutocompleteValue(autocompleteAttr: string | null | undefined): boolean;
export function redactSensitiveSampleText(sample: unknown): string;
export function selectTextSamplePoints(
  rangeRects?: Array<{ left: number; top: number; right: number; bottom: number; width: number; height: number }>,
  fallbackRect?: { left: number; top: number; right: number; bottom: number; width: number; height: number } | null,
  maxPoints?: number
): Array<{ x: number; y: number; rect: { left: number; top: number; right: number; bottom: number; width: number; height: number } }>;
export function resolvePointerNoneBackdropOverlap(
  point: { x: number; y: number },
  candidates?: unknown[],
  isSvgText?: boolean
): { overlappingBackdrop: string | null; solidLayers: Array<{ color: string; opacity: number; backgroundImage: string }> };
export function evaluateTextContrastSamples(
  samples: unknown[],
  fallbackCanvas?: string
): DomViolation[];
export function evaluateTabTraversalCoverage(
  coverage: TabTraversalCoverageInput
): DomViolation[];
export function evaluateFocusProbeSample(sample: unknown, fallbackCanvas?: string): DomViolation[];
export function evaluateHoverProbeSample(sample: unknown, fallbackCanvas?: string): DomViolation[];
export function evaluateSwitchProbeSample(sample: unknown, fallbackCanvas?: string): DomViolation[];
export function evaluateInvalidFocusSample(sample: unknown, fallbackCanvas?: string): DomViolation[];
export function evaluateDestructiveMenuSample(
  sample: unknown,
  fallbackCanvas?: string
): DomViolation[];
export function evaluateMenuProbeResults(
  probeRuns: unknown[],
  fallbackCanvas?: string
): DomViolation[];
export function computeTouchHitRect(
  rect: { left: number; top: number; right: number; bottom: number; width?: number; height?: number },
  afterStyle?: {
    content?: string;
    display?: string;
    visibility?: string;
    pointerEvents?: string;
    width?: string | number;
    height?: string | number;
  } | null
): { left: number; top: number; right: number; bottom: number };
export function selectVisibleHoverCandidates<T extends { visible?: boolean }>(
  candidates: T[],
  limit?: number
): T[];
export const CALENDAR_OPEN_POPUP_SELECTOR: string;
export const CALENDAR_IN_OPEN_POPUP_SELECTOR: string;
export function resolveCalendarPopupScope<T = unknown>(
  root: { querySelector?: (selector: string) => T | null } | null | undefined
): T | null;
export function evaluateTouchTargetsAndOverlap(targets: unknown[]): DomViolation[];
export function evaluateCalendarProbeResult(probeResult: unknown): DomViolation[];
export const REFLOW_EXEMPT_CONTAINER_SELECTOR: string;
export function evaluateOverflowAndClipping(layoutSample: unknown): DomViolation[];
export function navigateWithFallback(
  page: {
    goto: (url: string, opts?: Record<string, unknown>) => Promise<unknown>;
    waitForLoadState?: (state: string, opts?: Record<string, unknown>) => Promise<unknown>;
    waitForTimeout?: (ms: number) => Promise<unknown>;
    waitForSelector?: (sel: string, opts?: Record<string, unknown>) => Promise<unknown>;
  },
  url: string,
  options?: {
    waitUntil?: "load" | "domcontentloaded" | "networkidle" | "commit";
    navigationTimeoutMs?: number;
    networkIdleTimeoutMs?: number;
    settleAfterTimeoutMs?: number;
    readySelector?: string | null;
  }
): Promise<{ ok: boolean; response: unknown; networkIdleTimedOut: boolean; error: string | null }>;
export function runDomCheck(options: DomCheckOptions): Promise<DomCheckResult>;
