/**
 * CJK & Latin typography helpers:
 * - Regional local() system-face routing for zh-CN/SG, zh-TW, zh-HK, ja, ko via browser FontFace API
 * - 36em / 1.8 line-height for CJK vs 37em / 1.6 for Latin
 * - Effective font scale clamping (0.85..2.0) forcing single-pane at >= 1.5
 */

export const CJK_RANGE =
  "U+2E80-2FDF, U+2FF0-303F, U+3040-30FF, U+3100-312F, U+3190-31FF, U+3200-33FF, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FFFF";

export type CjkLocale = "zh-CN" | "zh-SG" | "zh-TW" | "zh-HK" | "ja" | "ko";
export type TypographyLocale = "en" | "es" | CjkLocale;
export type ProseVariant = "auto" | "latin" | "mixed" | "cjk";

export interface SystemFaces {
  regular: readonly string[];
  bold: readonly string[];
}

export interface PageFace {
  family: string;
  weight: string;
  sources: readonly string[];
  unicodeRange: string;
}

const SIMPLIFIED: SystemFaces = {
  regular: [
    "PingFangSC-Regular",
    "PingFang SC Regular",
    "Noto Sans CJK SC Regular",
    "NotoSansCJKsc-Regular",
    "Source Han Sans SC Regular",
    "SourceHanSansSC-Regular",
    "Microsoft YaHei",
    "MicrosoftYaHei",
  ],
  bold: [
    "PingFangSC-Semibold",
    "PingFang SC Semibold",
    "Noto Sans CJK SC Bold",
    "NotoSansCJKsc-Bold",
    "Source Han Sans SC Bold",
    "SourceHanSansSC-Bold",
    "Microsoft YaHei Bold",
    "MicrosoftYaHei-Bold",
  ],
};

const TAIWAN: SystemFaces = {
  regular: [
    "PingFangTC-Regular",
    "PingFang TC Regular",
    "Noto Sans CJK TC Regular",
    "NotoSansCJKtc-Regular",
    "Source Han Sans TC Regular",
    "SourceHanSansTC-Regular",
    "Microsoft JhengHei",
    "MicrosoftJhengHeiRegular",
  ],
  bold: [
    "PingFangTC-Semibold",
    "PingFang TC Semibold",
    "Noto Sans CJK TC Bold",
    "NotoSansCJKtc-Bold",
    "Source Han Sans TC Bold",
    "SourceHanSansTC-Bold",
    "Microsoft JhengHei Bold",
    "MicrosoftJhengHeiBold",
  ],
};

const HONG_KONG: SystemFaces = {
  regular: [
    "PingFangHK-Regular",
    "PingFang HK Regular",
    "Noto Sans CJK HK Regular",
    "NotoSansCJKhk-Regular",
    "Source Han Sans HC Regular",
    "SourceHanSansHC-Regular",
    "Microsoft JhengHei",
    "MicrosoftJhengHeiRegular",
  ],
  bold: [
    "PingFangHK-Semibold",
    "PingFang HK Semibold",
    "Noto Sans CJK HK Bold",
    "NotoSansCJKhk-Bold",
    "Source Han Sans HC Bold",
    "SourceHanSansHC-Bold",
    "Microsoft JhengHei Bold",
    "MicrosoftJhengHeiBold",
  ],
};

const JAPANESE: SystemFaces = {
  regular: [
    "HiraginoSans-W3",
    "Hiragino Sans W3",
    "HiraKakuProN-W3",
    "Noto Sans CJK JP Regular",
    "NotoSansCJKjp-Regular",
    "Source Han Sans JP Regular",
    "SourceHanSansJP-Regular",
    "Yu Gothic Regular",
    "YuGothic-Regular",
    "Meiryo",
  ],
  bold: [
    "HiraginoSans-W6",
    "Hiragino Sans W6",
    "HiraKakuProN-W6",
    "Noto Sans CJK JP Bold",
    "NotoSansCJKjp-Bold",
    "Source Han Sans JP Bold",
    "SourceHanSansJP-Bold",
    "Yu Gothic Bold",
    "YuGothic-Bold",
    "Meiryo Bold",
  ],
};

const KOREAN: SystemFaces = {
  regular: [
    "Apple SD Gothic Neo Regular",
    "AppleSDGothicNeo-Regular",
    "Malgun Gothic",
    "Noto Sans CJK KR Regular",
    "NotoSansCJKkr-Regular",
    "Source Han Sans K Regular",
  ],
  bold: [
    "Apple SD Gothic Neo SemiBold",
    "AppleSDGothicNeo-SemiBold",
    "Malgun Gothic Bold",
    "Noto Sans CJK KR Bold",
    "NotoSansCJKkr-Bold",
    "Source Han Sans K Bold",
  ],
};

export const LANGUAGE_FACES: Record<TypographyLocale, SystemFaces | null> = {
  en: null,
  es: null,
  "zh-CN": SIMPLIFIED,
  "zh-SG": SIMPLIFIED,
  "zh-TW": TAIWAN,
  "zh-HK": HONG_KONG,
  ja: JAPANESE,
  ko: KOREAN,
};

export const CJK_WEIGHT_RANGES = {
  regular: "100 549",
  bold: "550 900",
} as const;

export function normalizeCjkLocale(locale?: string | null): CjkLocale | null {
  if (!locale) return null;
  const norm = locale.trim().replace(/_/g, "-").toLowerCase();
  if (!norm) return null;
  if (norm === "ja" || norm.startsWith("ja-")) return "ja";
  if (norm === "ko" || norm.startsWith("ko-")) return "ko";
  if (norm === "zh-hk" || norm === "zh-mo" || norm.includes("-hk") || norm.includes("-mo")) return "zh-HK";
  if (norm === "zh-tw" || norm.includes("-tw") || norm.includes("hant")) return "zh-TW";
  if (norm === "zh-sg" || norm.includes("-sg")) return "zh-SG";
  if (norm === "zh" || norm.startsWith("zh-")) return "zh-CN";
  return null;
}

export function getCjkFontFamily(locale?: string | null): string {
  const norm = normalizeCjkLocale(locale);
  if (norm === "ja") return "Tabula Sans JP";
  if (norm === "ko") return "Tabula Sans KR";
  if (norm === "zh-TW") return "Tabula Sans TC";
  if (norm === "zh-HK") return "Tabula Sans HK";
  return "Tabula Sans";
}

export function isCjkLocale(locale?: string | null): boolean {
  return normalizeCjkLocale(locale) !== null;
}

const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/;
const HANGUL_RE = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
const KANA_RE = /[\u3040-\u30ff]/;

/** Detects dominant CJK script tag for per-message :lang(...) font routing. */
export function detectScriptLang(text: string): CjkLocale | null {
  if (!CJK_CHAR_RE.test(text)) return null;
  if (HANGUL_RE.test(text)) return "ko";
  if (KANA_RE.test(text)) return "ja";
  return "zh-CN";
}

/**
 * Classifies prose text into script-aware density classes:
 * - "prose-latin" when zero CJK characters are present
 * - "prose-cjk" when CJK characters dominate (>= 55% of non-whitespace)
 * - "prose-mixed" for bilingual EN + CJK technical prose
 */
export function detectProseClass(text: string): "prose-latin" | "prose-mixed" | "prose-cjk" {
  let cjkCount = 0;
  let totalCount = 0;
  for (const ch of text) {
    if (ch <= " ") continue;
    totalCount += 1;
    if (CJK_CHAR_RE.test(ch)) cjkCount += 1;
  }
  if (cjkCount === 0 || totalCount === 0) return "prose-latin";
  return cjkCount / totalCount >= 0.55 ? "prose-cjk" : "prose-mixed";
}

export function pageFaces(language: string, family?: string): PageFace[] {
  const normalized = normalizeCjkLocale(language);
  const faces = normalized ? LANGUAGE_FACES[normalized] : null;
  if (!faces) return [];
  const targetFamily = family ?? getCjkFontFamily(normalized);
  return [
    {
      family: targetFamily,
      weight: CJK_WEIGHT_RANGES.regular,
      sources: faces.regular,
      unicodeRange: CJK_RANGE,
    },
    {
      family: targetFamily,
      weight: CJK_WEIGHT_RANGES.bold,
      sources: [...faces.bold, ...faces.regular],
      unicodeRange: CJK_RANGE,
    },
  ];
}

const injectedFacesByFamily = new Map<string, FontFace[]>();

/**
 * Registers regional CJK local() FontFaces on document.fonts using normalized BCP-47 tags
 * and matching virtual family names (Tabula Sans JP / TC / HK / KR / Sans).
 */
export function loadCjkFonts(language: string, family?: string): PageFace[] {
  const faces = pageFaces(language, family);
  if (typeof document === "undefined" || typeof FontFace === "undefined" || !document.fonts || faces.length === 0) {
    return faces;
  }
  const targetFamily = faces[0]!.family;
  const previous = injectedFacesByFamily.get(targetFamily) ?? [];
  for (const prev of previous) {
    try {
      document.fonts.delete(prev);
    } catch {
      // Ignore FontFaceSet removal failures in partial DOM implementations.
    }
  }
  const added: FontFace[] = [];

  for (const spec of faces) {
    const src = spec.sources.map((s) => `local("${s.replace(/"/g, "")}")`).join(", ");
    try {
      const face = new FontFace(spec.family, src, {
        weight: spec.weight,
        unicodeRange: spec.unicodeRange,
      });
      document.fonts.add(face);
      added.push(face);
    } catch {
      // Graceful no-op when FontFace descriptors are unsupported.
    }
  }
  injectedFacesByFamily.set(targetFamily, added);
  return faces;
}

export interface ProseMetrics {
  measureEm: number;
  measure: string;
  lineHeight: number;
}

export function getProseMetrics(
  locale: string | null | undefined,
  proseMeasure: "compact" | "editorial" | "full" = "editorial",
  cjkLineHeight: "auto" | "1.625" | "1.75" | "1.8" = "auto",
): ProseMetrics {
  const cjk = isCjkLocale(locale);
  const baseEm = cjk ? 36 : 37;
  const measureEm = proseMeasure === "compact" ? baseEm - 4 : proseMeasure === "full" ? 64 : baseEm;
  const lineHeight =
    cjkLineHeight === "1.8"
      ? 1.8
      : cjkLineHeight === "1.75"
        ? 1.75
        : cjkLineHeight === "1.625"
          ? 1.625
          : cjk
            ? 1.8
            : 1.6;
  return {
    measureEm,
    measure: `${measureEm}em`,
    lineHeight,
  };
}

export function clampEffectiveFontScale(systemFontScale: number, profileFontScale = 1.0): number {
  const product = systemFontScale * profileFontScale;
  return Math.max(0.85, Math.min(2.0, Math.round(product * 100) / 100));
}

export function isSinglePaneForced(effectiveFontScale: number): boolean {
  return effectiveFontScale >= 1.5;
}
