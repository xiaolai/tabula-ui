import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button.tsx";
import { Card } from "../../components/Card.tsx";
import { DisplayProfileStudio } from "../../components/DisplayProfileStudio.tsx";
import { InlineCodeCopy } from "../../components/ai/code-block.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { SegmentedControl } from "../../components/ui/segmented-control.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select.tsx";
import { StatusDot } from "../../components/ui/status-dot.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table.tsx";
import { getThemeContrastSummary } from "../../lib/display-profile.ts";
import { isCjkLocale, loadCjkFonts } from "../../lib/fonts.ts";
import {
  THEME_CATALOG,
  type ThemeId,
} from "../../lib/theme.ts";
import { ComponentSpec } from "../Specimen.tsx";

const COLOR_SWATCHES: ReadonlyArray<{
  token: string;
  label: string;
  bgClass: string;
  fgClass: string;
}> = [
  { token: "--background", label: "Canvas", bgClass: "bg-background", fgClass: "text-foreground" },
  { token: "--sidebar", label: "Sidebar", bgClass: "bg-sidebar", fgClass: "text-sidebar-foreground" },
  { token: "--surface-subtle", label: "Surface Subtle", bgClass: "bg-surface-subtle", fgClass: "text-foreground" },
  { token: "--muted", label: "Secondary / Muted", bgClass: "bg-muted", fgClass: "text-foreground" },
  { token: "--card", label: "Card", bgClass: "bg-card", fgClass: "text-card-foreground" },
  { token: "--surface-code", label: "Code Surface", bgClass: "bg-surface-code", fgClass: "text-foreground" },
  { token: "--primary", label: "Primary CTA", bgClass: "bg-primary", fgClass: "text-primary-foreground" },
  { token: "--destructive-fill", label: "Destructive", bgClass: "bg-destructive-fill", fgClass: "text-destructive-foreground" },
];

const RADIUS_SAMPLES: ReadonlyArray<{ name: string; token: string; className: string }> = [
  { name: "control (8px)", token: "--radius-control", className: "rounded-[var(--radius-control)]" },
  { name: "surface (14px)", token: "--radius-surface", className: "rounded-[var(--radius-surface)]" },
  { name: "composer (20px)", token: "--radius-composer", className: "rounded-[var(--radius-composer)]" },
  { name: "pill (9999px)", token: "--radius-pill", className: "rounded-full" },
];

const PLATFORM_FONT_MATRIX: ReadonlyArray<{
  role: string;
  web: string;
  apple: string;
  android: string;
  windows: string;
  harmony: string;
}> = [
  {
    role: "Sans",
    web: "Geist + Tabula Sans (94%)",
    apple: "SF Pro + PingFang / Hiragino",
    android: "SansSerif + LocaleList",
    windows: "Segoe UI Variable + YaHei UI",
    harmony: "HarmonyOS Sans (fp)",
  },
  {
    role: "Serif",
    web: "Newsreader / Georgia + Tabula Serif",
    apple: "New York + Songti SC/TC",
    android: "FontFamily.Serif + Noto Serif CJK",
    windows: "Georgia / Sitka + SimSun",
    harmony: "System Serif (Noto Serif CJK)",
  },
  {
    role: "Mono",
    web: "Geist Mono + Tabula Mono (92%)",
    apple: "SF Mono + PingFang / Hiragino",
    android: "Monospace + Noto Sans Mono CJK",
    windows: "Cascadia Mono + YaHei UI",
    harmony: "Monospace (fp)",
  },
  {
    role: "Numeric",
    web: "tabular-nums (.tb-tabular)",
    apple: ".monospacedDigit()",
    android: 'fontFeatureSettings = "tnum"',
    windows: 'NumeralAlignment="Tabular"',
    harmony: 'fontFeature: "tnum"',
  },
  {
    role: "Sketch",
    web: "Patrick Hand + Tabula Sans",
    apple: "Patrick Hand / .rounded",
    android: "Patrick Hand / SansSerif",
    windows: "Patrick Hand / Segoe Print",
    harmony: "Patrick Hand / System",
  },
];

type ScriptSampleMode = "mixed" | "latin" | "cjk";
type FontRoleMode = "sans" | "serif" | "mono";
type SpecimenLocale = "zh-CN" | "zh-TW" | "zh-HK" | "ja" | "ko" | "en";

const SPECIMEN_COPY: Record<
  ScriptSampleMode,
  { heading: string; lead: string; tail: string; metric: string; proseClass: string }
> = {
  mixed: {
    heading: "中英混排 Typography 与跨平台字体栈基准",
    lead: "在 Tabula Web Next 中，Geist 拉丁字体与经过 94% 光学缩放校准的本地 CJK 系统字体协同渲染；执行",
    tail: "或调用",
    metric: "直・骨・角・語 · 「标点悬挂与严格避头尾」 · 2026-12-07 · 184ms · 99.94%",
    proseClass: "prose-mixed",
  },
  latin: {
    heading: "Balanced Headings & Calm Latin Reading Measure",
    lead: "Geist variable sans pairs with line-height 1.60 and a 65ch reading measure. Run",
    tail: "or send",
    metric: "0123456789 · Tabular KPIs · 2026-12-07 · 184ms · 99.94%",
    proseClass: "prose-latin",
  },
  cjk: {
    heading: "全中文长文排版：严格避头尾与行框高度隔离",
    lead: "正文采用宽松的 1.80 行高与 36ic 行宽基准，绝不向剪贴板注入物理空格；即使在中文句子中穿插",
    tail: "或者接口路径",
    metric: "直・骨・角・語 · 《排版规范》「零额外字库下载」 · 2026-12-07 · 99.94%",
    proseClass: "prose-cjk",
  },
};

export interface FoundationsSectionProps {
  selectedTheme: ThemeId;
  onSelectLegacyTheme: (theme: ThemeId) => void;
  showItem: (name: string, keywords: string) => boolean;
}

export function FoundationsSection({
  selectedTheme,
  onSelectLegacyTheme,
  showItem,
}: FoundationsSectionProps) {
  const [scriptMode, setScriptMode] = useState<ScriptSampleMode>("mixed");
  const [fontRole, setFontRole] = useState<FontRoleMode>("sans");
  const [specimenLocale, setSpecimenLocale] = useState<SpecimenLocale>("zh-CN");

  useEffect(() => {
    if (isCjkLocale(specimenLocale)) {
      loadCjkFonts(specimenLocale);
    }
  }, [specimenLocale]);

  const showTokens = showItem("Surface Tokens & Palette", "color tokens white dark surface border primary washi sumi nord dracula gruvbox solarized theme");
  const showType = showItem("Typography, Radii & Elevation", "font geist mono typography radius shadow scale");
  const showCjk = showItem(
    "CJK/Latin Mixed Typography & Cross-Platform Font Stack",
    "cjk latin mixed typography font stack chinese japanese korean zh ja ko serif mono sans size-adjust kinsoku autospace apple android windows harmony",
  );
  const showCatalog = showItem(
    "Paired Theme Contrast & Display Studio",
    "paired themes washi sumi nord dracula gruvbox solarized display studio oklch contrast",
  );

  if (!showTokens && !showType && !showCjk && !showCatalog) return null;

  const activeSample = SPECIMEN_COPY[scriptMode];
  const roleFontClass =
    fontRole === "serif" ? "font-serif" : fontRole === "mono" ? "font-mono" : "font-sans";

  const showColorsSection = showTokens || showCatalog;
  const showTypographySection = showType || showCjk;

  return (
    <div id="cat-foundations" className="flex min-w-0 max-w-full flex-col gap-8">
      {showColorsSection ? (
        <div id="cat-colors-tokens" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
              Colors &amp; Tokens
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Default Washi (crisp white light) and Sumi (deep charcoal dark) tokens, 5 paired Light + Dark themes via the header switcher, WCAG AA contrast validation, and Display Profile Studio.
            </p>
          </div>

          {showTokens ? (
            <ComponentSpec
              id="spec-color-tokens"
              title="Surface & Semantic Color Tokens"
              status="Upgraded"
              description="100% CSS custom properties mapped via Tailwind v4 @theme inline. Zero raw hex literals in components."
              importSnippet='import "@tabula-ui/tokens/tokens.css";'
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {COLOR_SWATCHES.map((swatch) => (
                  <Surface
                    key={swatch.token}
                    tone="card"
                    radius="control"
                    padding="sm"
                    className={`flex flex-col justify-between gap-3 ${swatch.bgClass} ${swatch.fgClass}`}
                  >
                    <span className="text-xs font-medium">{swatch.label}</span>
                    <span className="font-mono text-micro">{swatch.token}</span>
                  </Surface>
                ))}
              </div>
            </ComponentSpec>
          ) : null}

          {showCatalog ? (
            <div className="flex flex-col gap-4">
              <ComponentSpec
                id="spec-palette-lab"
                title="Paired Theme Contrast (5 Themes × Light & Dark)"
                status="Upgraded"
                description="Live DOM contrast inspection across all 10 canonical paired theme modes (Washi & Sumi, Nord, Dracula, Gruvbox, Solarized — Light & Dark)."
                importSnippet='import { PAIRED_THEMES, THEME_CATALOG, applyThemeToDocument } from "@tabula-ui/react";'
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview themes">
                    {THEME_CATALOG.map((theme) => (
                      <Button
                        key={theme.id}
                        size="sm"
                        variant={selectedTheme === theme.id ? "primary" : "secondary"}
                        active={selectedTheme === theme.id}
                        aria-pressed={selectedTheme === theme.id}
                        onClick={() => onSelectLegacyTheme(theme.id)}
                      >
                        {theme.label}
                      </Button>
                    ))}
                  </div>

                  <div className="tb-grid">
                    {THEME_CATALOG.map((theme) => {
                      const contrast = getThemeContrastSummary(theme.id);
                      return (
                        <div
                          key={theme.id}
                          data-theme={theme.cardTheme}
                          {...(theme.dataAppearance ? { "data-appearance": theme.dataAppearance } : {})}
                        >
                          <Card title={theme.label} subtitle={theme.summary}>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button size="sm" variant="primary">
                                Primary
                              </Button>
                              <Button size="sm" variant="secondary">
                                Secondary
                              </Button>
                              <StatusDot
                                tone={contrast.grade === "Fail" ? "error" : "ready"}
                                label={contrast.label}
                                className="font-mono"
                              />
                            </div>
                          </Card>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </ComponentSpec>

              <DisplayProfileStudio />
            </div>
          ) : null}
        </div>
      ) : null}

      {showTypographySection ? (
        <div id="cat-typography-cjk" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
              Typography &amp; CJK
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Self-hosted Geist &amp; Geist Mono, calibrated local() CJK fallbacks, 4-tier radii, elevation shadows, and 5-platform font stack parity.
            </p>
          </div>

          {showType ? (
        <ComponentSpec
          id="spec-typography-radii"
          title="Typography, 4-Tier Radii & Elevation"
          status="Existing"
          description="Self-hosted Geist & Geist Mono with tabular numerals (.tb-tabular), 4 semantic radius tiers, and subtle Apple/Google elevation."
          importSnippet='import { getProseMetrics, loadCjkFonts } from "@tabula-ui/react";'
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-[var(--radius-surface)] bg-surface-subtle p-4">
              <span className="text-xs font-medium text-muted-foreground">
                Typography Scale (Geist &amp; Geist Mono)
              </span>
              <p className="m-0 text-2xl font-semibold tracking-[var(--tracking-tight)] text-foreground">
                Heading 2XL — Crisp Neutral
              </p>
              <p className="m-0 text-lg font-medium text-foreground">Heading LG — Calm Hierarchy</p>
              <p className="m-0 text-[length:var(--text-chat)] leading-[var(--leading-chat)] text-foreground">
                Chat prose (16px / 1.65) designed for sustained reading on pure white and cool graphite canvases.
              </p>
              <p className="m-0 font-mono text-xs text-muted-foreground tb-tabular">
                Geist Mono · 0123456789 · tabular-nums
              </p>
            </div>

            <div className="flex flex-col gap-3 rounded-[var(--radius-surface)] bg-surface-subtle p-4">
              <span className="text-xs font-medium text-muted-foreground">4-Tier Radii &amp; Elevation</span>
              <div className="flex flex-wrap gap-2">
                {RADIUS_SAMPLES.map((r) => (
                  <span
                    key={r.name}
                    className={`inline-flex items-center border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground ${r.className}`}
                    title={r.token}
                  >
                    {r.name}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Surface tone="card" className="p-2.5 text-center font-mono text-xs shadow-[var(--shadow-card)]">
                  shadow-card
                </Surface>
                <Surface
                  tone="card"
                  radius="composer"
                  className="p-2.5 text-center font-mono text-xs shadow-[var(--shadow-composer)]"
                >
                  shadow-composer
                </Surface>
              </div>
            </div>
          </div>
        </ComponentSpec>
      ) : null}

      {showCjk ? (
        <ComponentSpec
          id="spec-cjk-typography"
          title="CJK / Latin Mixed Typography & Cross-Platform Font Stack"
          status="New"
          description="Latin-only Geist + zero-download calibrated local() CJK faces (94% optical size-adjust), CSS Text 4 text-autospace & line-break: strict, line-box-isolated inline code, and 5-platform stack parity."
          importSnippet='import { detectProseClass, loadCjkFonts, getProseMetrics } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-4" data-testid="cjk-typography-specimen">
            {/* Interactive Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  size="sm"
                  ariaLabel="Script sample mode"
                  value={scriptMode}
                  onValueChange={(v) => setScriptMode(v as ScriptSampleMode)}
                  options={[
                    { value: "mixed", label: "Mixed CN/EN" },
                    { value: "latin", label: "Pure EN" },
                    { value: "cjk", label: "Pure ZH" },
                  ]}
                />
                <SegmentedControl
                  size="sm"
                  ariaLabel="Font role"
                  value={fontRole}
                  onValueChange={(v) => setFontRole(v as FontRoleMode)}
                  options={[
                    { value: "sans", label: "Sans" },
                    { value: "serif", label: "Serif" },
                    { value: "mono", label: "Mono" },
                  ]}
                />
              </div>

              <div className="w-36">
                <Select
                  value={specimenLocale}
                  onValueChange={(v) => setSpecimenLocale(v as SpecimenLocale)}
                >
                  <SelectTrigger aria-label="Regional CJK locale">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="zh-CN">zh-CN (SC)</SelectItem>
                    <SelectItem value="zh-TW">zh-TW (TC)</SelectItem>
                    <SelectItem value="zh-HK">zh-HK (HK)</SelectItem>
                    <SelectItem value="ja">ja (JP)</SelectItem>
                    <SelectItem value="ko">ko (KR)</SelectItem>
                    <SelectItem value="en">en (Latin)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Live Specimen Stage */}
            <Surface
              tone="subtle"
              padding="md"
              lang={specimenLocale}
              data-script-mode={scriptMode}
              data-font-role={fontRole}
              className={`flex flex-col gap-3 text-foreground ${roleFontClass}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="tonal" className="font-mono">
                  lang={specimenLocale}
                </Badge>
                <Badge variant="secondary" className="font-mono">
                  .{activeSample.proseClass}
                </Badge>
                <Badge variant="outline" className="font-mono">
                  font-{fontRole}
                </Badge>
              </div>

              <h3 className="tb-heading m-0 text-base font-semibold tracking-[var(--tracking-tight)] text-foreground">
                {activeSample.heading}
              </h3>

              <p className={`tb-prose m-0 text-foreground ${activeSample.proseClass}`}>
                {activeSample.lead}{" "}
                <InlineCodeCopy code="pnpm -r run typecheck" />{" "}
                {activeSample.tail}{" "}
                <InlineCodeCopy code="POST /v1/agent/tasks" />{" "}
                时，行高保持稳定且支持快捷键{" "}
                <kbd className="tb-kbd-inline">⌘K</kbd>{" "}
                快速跳转，避免「孤立标点」与中英基线错位。
              </p>

              <p className="m-0 font-mono text-xs text-muted-foreground tb-tabular">
                {activeSample.metric}
              </p>
            </Surface>

            {/* Cross-Platform 5-OS Font Stack Matrix — Stacked cards < sm, table sm+ */}
            <div className="flex flex-col gap-2 sm:hidden">
              {PLATFORM_FONT_MATRIX.map((row) => (
                <Surface
                  key={row.role}
                  tone="card"
                  radius="control"
                  padding="sm"
                  className="flex flex-col gap-1 text-xs"
                >
                  <strong className="text-foreground">{row.role}</strong>
                  <span className="text-muted-foreground">Web: {row.web}</span>
                  <span className="text-muted-foreground">Apple: {row.apple}</span>
                  <span className="text-muted-foreground">Android: {row.android}</span>
                  <span className="text-muted-foreground">Windows: {row.windows}</span>
                  <span className="text-muted-foreground">HarmonyOS: {row.harmony}</span>
                </Surface>
              ))}
            </div>

            <Surface tone="card" radius="control" className="hidden overflow-hidden sm:block">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    <TableHead>Role</TableHead>
                    <TableHead>Web (@tabula-ui/react)</TableHead>
                    <TableHead>Apple</TableHead>
                    <TableHead>Android</TableHead>
                    <TableHead>Windows</TableHead>
                    <TableHead>HarmonyOS</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="bg-card">
                  {PLATFORM_FONT_MATRIX.map((row) => (
                    <TableRow key={row.role}>
                      <TableCell className="text-xs font-medium text-foreground">{row.role}</TableCell>
                      <TableCell className="font-mono text-micro text-foreground">{row.web}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.apple}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.android}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.windows}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.harmony}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Surface>
          </div>
        </ComponentSpec>
      ) : null}
        </div>
      ) : null}
    </div>
  );
}
