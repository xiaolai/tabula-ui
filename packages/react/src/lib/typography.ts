import { clampEffectiveFontScale, isSinglePaneForced } from "./fonts.ts";

export type TabulaFontFamilyPreset = "sans" | "serif" | "kai" | "system";
export type TabulaCjkTrackingPreset = "tight" | "normal" | "relaxed" | "wide";
export type TabulaCjkLineHeightPreset = "auto" | "1.5" | "1.65" | "1.8";

export interface TabulaTypographyPrefs {
  readonly fontSizePx?: number;
  readonly fontScale?: number;
  readonly fontFamily?: TabulaFontFamilyPreset;
  readonly cjkTracking?: TabulaCjkTrackingPreset;
  readonly cjkLineHeight?: TabulaCjkLineHeightPreset;
}

export const TABULA_BASE_FONT_SIZE_PX = 16;
export const TABULA_FONT_SIZE_PRESETS = [14, 16, 18, 20] as const;

export const TABULA_CJK_TRACKING_VALUES: Record<TabulaCjkTrackingPreset, string> = {
  tight: "0em",
  normal: "0.02em",
  relaxed: "0.04em",
  wide: "0.06em",
};

export const TABULA_FONT_FAMILY_STACKS: Record<TabulaFontFamilyPreset, string | null> = {
  sans: null,
  serif: "var(--tb-font-serif)",
  kai: "var(--tb-font-kai)",
  system: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

export interface TabulaFontFamilyPresetMeta {
  readonly id: TabulaFontFamilyPreset;
  readonly label: string;
  readonly labelZh: string;
  readonly sample: string;
  readonly previewFont: string;
}

export const TABULA_FONT_FAMILY_PRESETS: readonly TabulaFontFamilyPresetMeta[] = [
  {
    id: "sans",
    label: "Sans",
    labelZh: "黑体 · 无衬线",
    sample: "素纸清音 Aa",
    previewFont: "var(--tb-font-sans)",
  },
  {
    id: "serif",
    label: "Serif",
    labelZh: "宋体 · 衬线",
    sample: "素纸清音 Aa",
    previewFont: "var(--tb-font-serif)",
  },
  {
    id: "kai",
    label: "Kai",
    labelZh: "楷体 · 雅韵",
    sample: "素纸清音 Aa",
    previewFont: "var(--tb-font-kai)",
  },
  {
    id: "system",
    label: "System",
    labelZh: "系统默认",
    sample: "素纸清音 Aa",
    previewFont: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
];

export interface TabulaCjkTrackingPresetMeta {
  readonly id: TabulaCjkTrackingPreset;
  readonly label: string;
  readonly labelZh: string;
  readonly value: string;
}

export const TABULA_CJK_TRACKING_PRESETS: readonly TabulaCjkTrackingPresetMeta[] = [
  { id: "tight", label: "Tight (0em)", labelZh: "紧密 0em", value: "0em" },
  { id: "normal", label: "Standard (+0.02em)", labelZh: "标准 +0.02em", value: "0.02em" },
  { id: "relaxed", label: "Relaxed (+0.04em)", labelZh: "舒展 +0.04em", value: "0.04em" },
  { id: "wide", label: "Wide (+0.06em)", labelZh: "宽松 +0.06em", value: "0.06em" },
];

export interface TabulaCjkLineHeightPresetMeta {
  readonly id: TabulaCjkLineHeightPreset;
  readonly label: string;
  readonly labelZh: string;
  readonly value: string | null;
}

export const TABULA_CJK_LINE_HEIGHT_PRESETS: readonly TabulaCjkLineHeightPresetMeta[] = [
  { id: "auto", label: "Auto (1.5)", labelZh: "标准 1.5", value: null },
  { id: "1.65", label: "Comfortable (1.65)", labelZh: "舒适 1.65", value: "1.65" },
  { id: "1.8", label: "Airy (1.8)", labelZh: "舒展 1.8", value: "1.8" },
  { id: "1.5", label: "Compact (1.5)", labelZh: "紧凑 1.5", value: "1.5" },
];

export function resolveTypographyScale(prefs: Pick<TabulaTypographyPrefs, "fontSizePx" | "fontScale">): number {
  if (typeof prefs.fontSizePx === "number" && Number.isFinite(prefs.fontSizePx)) {
    const clampedPx = Math.max(12, Math.min(28, prefs.fontSizePx));
    const exact = Math.round((clampedPx / TABULA_BASE_FONT_SIZE_PX) * 10000) / 10000;
    return Math.max(0.85, Math.min(2.0, exact));
  }
  if (typeof prefs.fontScale === "number" && Number.isFinite(prefs.fontScale)) {
    return clampEffectiveFontScale(1, prefs.fontScale);
  }
  return 1;
}

export function applyTypographyToDocument(
  prefs: TabulaTypographyPrefs,
  rootEl?: HTMLElement | null,
): boolean {
  const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!target) return false;

  const scale = resolveTypographyScale(prefs);
  target.style.setProperty("--tb-font-scale", String(scale));
  if (isSinglePaneForced(scale)) {
    target.setAttribute("data-single-pane", "true");
    if (!target.hasAttribute("data-single-pane-explicit")) {
      target.setAttribute("data-single-pane-forced", "true");
    }
  } else if (
    target.getAttribute("data-single-pane-forced") === "true" &&
    !target.hasAttribute("data-single-pane-explicit")
  ) {
    target.removeAttribute("data-single-pane");
    target.removeAttribute("data-single-pane-forced");
  }

  const fontFamily: TabulaFontFamilyPreset =
    prefs.fontFamily && prefs.fontFamily in TABULA_FONT_FAMILY_STACKS
      ? prefs.fontFamily
      : "sans";
  const fontStack = TABULA_FONT_FAMILY_STACKS[fontFamily];
  if (fontStack) {
    target.style.setProperty("--tb-font-sans", fontStack);
    target.style.setProperty("--font-sans", fontStack);
  } else {
    target.style.removeProperty("--tb-font-sans");
    target.style.removeProperty("--font-sans");
  }
  target.setAttribute("data-font-family", fontFamily);

  const cjkTracking: TabulaCjkTrackingPreset =
    prefs.cjkTracking && prefs.cjkTracking in TABULA_CJK_TRACKING_VALUES
      ? prefs.cjkTracking
      : "normal";
  target.style.setProperty("--tb-tracking-cjk", TABULA_CJK_TRACKING_VALUES[cjkTracking]);
  target.setAttribute("data-cjk-tracking", cjkTracking);

  const lineHeight = prefs.cjkLineHeight ?? "auto";
  if (lineHeight === "auto") {
    target.style.removeProperty("--leading-normal");
    target.style.removeProperty("--tb-lh-cjk");
    target.style.removeProperty("--tb-lh-mixed");
  } else {
    target.style.setProperty("--leading-normal", lineHeight);
    target.style.setProperty("--tb-lh-cjk", lineHeight);
    target.style.setProperty("--tb-lh-mixed", lineHeight);
  }

  return true;
}
