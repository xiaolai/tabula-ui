import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  BookOpen,
  Brain,
  ChevronDown,
  Command,
  Compass,
  FileEdit,
  FormInput,
  Layers,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Search,
  SearchX,
  Sparkles,
  Sun,
  Table2,
  TerminalSquare,
  Type,
} from "lucide-react";
import { ErrorBoundary } from "../components/ErrorBoundary.tsx";
import { PairedThemeMenuItems } from "../components/ThemeMenu.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { Button } from "../components/ui/button.tsx";
import { CommandPalette, type CommandPaletteItem } from "../components/ui/command-palette.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.tsx";
import { EmptyState } from "../components/ui/empty-state.tsx";
import { IconButton } from "../components/ui/icon-button.tsx";
import { Surface } from "../components/ui/surface.tsx";
import { NavRow } from "../components/ui/nav-row.tsx";
import { SearchInput } from "../components/ui/search-input.tsx";
import { SegmentedControl } from "../components/ui/segmented-control.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../components/ui/sheet.tsx";
import { Toaster, toast } from "../components/ui/toast.tsx";
import { TooltipProvider } from "../components/ui/tooltip.tsx";
import { isCjkLocale, loadCjkFonts } from "../lib/fonts.ts";
import {
  getPairedThemeForMode,
  getPairedThemeId,
  getRegisteredPairedThemes,
  getThemeMeta,
  isDocumentDark,
  resolveCanonicalThemeId,
  type CanonicalThemeId,
  type PairedThemeId,
  type ThemeId,
} from "../lib/theme.ts";
import { useThemePacks } from "../provider/TabulaProvider.tsx";
import { cn } from "../lib/utils.ts";
import { ActionsSection } from "./sections/ActionsSection.tsx";
import { AgenticSection } from "./sections/AgenticSection.tsx";
import { DataDisplaySection } from "./sections/DataDisplaySection.tsx";
import { FormsSection } from "./sections/FormsSection.tsx";
import { FoundationsSection } from "./sections/FoundationsSection.tsx";
import { MediaEditorSection } from "./sections/MediaEditorSection.tsx";
import { NavigationSection } from "./sections/NavigationSection.tsx";
import { OverlaysSection } from "./sections/OverlaysSection.tsx";
import { ShellsUniversalSection } from "./sections/ShellsUniversalSection.tsx";

export interface UiGalleryPageProps {
  /**
   * Optional charts & Mermaid showcase section (import `ChartsSection` from
   * `@tabula-ui/react/gallery-charts` when optional peers `recharts` and `mermaid` are installed).
   */
  chartsSection?: ReactNode | ((showItem: (name: string, keywords: string) => boolean) => ReactNode);
}

interface GallerySpecEntry {
  id: string;
  label: string;
  keywords: readonly string[];
}

interface GalleryCategoryEntry {
  id: string;
  label: string;
  group: string;
  icon: typeof Palette;
  specs: readonly GallerySpecEntry[];
}

interface GalleryGroupEntry {
  id: string;
  label: string;
  categories: readonly GalleryCategoryEntry[];
}

/** Single canonical 4-group Design System registry driving TOC, ⌘K CommandPalette, and search empty state. */
const GALLERY_GROUPS: readonly GalleryGroupEntry[] = [
  {
    id: "grp-foundations",
    label: "Foundations",
    categories: [
      {
        id: "cat-colors-tokens",
        label: "Colors & Tokens",
        group: "Foundations",
        icon: Palette,
        specs: [
          {
            id: "spec-color-tokens",
            label: "Surface & Semantic Color Tokens",
            keywords: ["color", "tokens", "white", "background", "washi", "sumi", "nord", "dracula", "gruvbox", "solarized", "theme"],
          },
          {
            id: "spec-palette-lab",
            label: "12-Palette Contrast Lab & Display Studio",
            keywords: ["catalog", "contrast", "oklch", "display", "studio"],
          },
        ],
      },
      {
        id: "cat-typography-cjk",
        label: "Typography & CJK",
        group: "Foundations",
        icon: Type,
        specs: [
          {
            id: "spec-typography-radii",
            label: "Typography, 4-Tier Radii & Elevation",
            keywords: ["font", "geist", "mono", "typography", "radius", "shadow"],
          },
          {
            id: "spec-cjk-typography",
            label: "CJK / Latin Mixed Typography & Font Stack",
            keywords: ["cjk", "latin", "mixed", "typography", "font", "stack", "chinese", "japanese", "korean", "serif", "kinsoku", "autospace"],
          },
        ],
      },
    ],
  },
  {
    id: "grp-core-ui",
    label: "Core UI",
    categories: [
      {
        id: "cat-actions",
        label: "Actions & Controls",
        group: "Core UI",
        icon: Sparkles,
        specs: [
          { id: "spec-buttons", label: "Capsule Button & State Matrix", keywords: ["button", "primary", "tonal", "pill", "swiftui", "m3"] },
          { id: "spec-icon-button", label: "IconButton (Circular Icon-Only)", keywords: ["icon", "circular", "back", "send"] },
          { id: "spec-segmented-split", label: "SegmentedControl & SplitButton", keywords: ["segmented", "split", "picker"] },
          { id: "spec-chips-badges", label: "Chips, Badges & StatusDots", keywords: ["chip", "filter", "badge", "status"] },
        ],
      },
      {
        id: "cat-forms",
        label: "Forms & Inputs",
        group: "Core UI",
        icon: FormInput,
        specs: [
          { id: "spec-text-inputs", label: "Input, SearchInput, SecretInput & Textarea", keywords: ["input", "search", "secret", "password", "textarea"] },
          { id: "spec-pickers-toggles", label: "Select, Combobox, Switch, Checkbox, Radio & Slider", keywords: ["select", "combobox", "switch", "checkbox", "radio", "slider"] },
          { id: "spec-file-dropzone", label: "FileDropzone & FileChip Queue", keywords: ["file", "upload", "dropzone"] },
        ],
      },
      {
        id: "cat-navigation",
        label: "Navigation & Chrome",
        group: "Core UI",
        icon: Compass,
        specs: [
          { id: "spec-header-tabs", label: "TopHeader, Tabs & Breadcrumbs", keywords: ["header", "tabs", "breadcrumbs"] },
          { id: "spec-pagination-chrome", label: "Pagination, MobileBottomNav & ContactRow", keywords: ["pagination", "mobile", "contacts"] },
          { id: "spec-accordion", label: "Accordion", keywords: ["accordion", "collapsible"] },
        ],
      },
      {
        id: "cat-data",
        label: "Data & Feedback",
        group: "Core UI",
        icon: Table2,
        specs: [
          { id: "spec-cards-kpi", label: "StatCard KPIs, Cards & KeyValueList", keywords: ["card", "stat", "kpi", "keyvalue", "sparkline"] },
          { id: "spec-data-table", label: "DataTable (Sort, Select, Skeleton)", keywords: ["table", "sort", "checkbox"] },
          { id: "spec-avatars-progress", label: "Avatar, ProgressBar, Spinner & Skeletons", keywords: ["avatar", "progress", "spinner", "skeleton"] },
          { id: "spec-alerts-toasts", label: "Alert, EmptyState & Toasts", keywords: ["alert", "empty", "toast"] },
        ],
      },
      {
        id: "cat-shells-universal",
        label: "Shells & Universal",
        group: "Core Components",
        icon: Layers,
        specs: [
          {
            id: "spec-application-shells",
            label: "Application Shells (AppShell, SplitShell, AuthShell, PageHeader, SettingsSection)",
            keywords: ["shell", "app", "split", "auth", "page", "header", "settings"],
          },
          {
            id: "spec-universal-primitives",
            label: "Universal Primitives (DatePicker, MultiSelect, FileDropzone, Stepper, Breadcrumb, Pagination)",
            keywords: ["date", "picker", "range", "multi", "select", "tags", "stepper", "breadcrumb", "pagination"],
          },
        ],
      },
      {
        id: "cat-overlays",
        label: "Overlays & Menus",
        group: "Core UI",
        icon: Layers,
        specs: [
          { id: "spec-dialogs-sheets", label: "Dialog, ConfirmDialog & Sheet Drawers", keywords: ["dialog", "modal", "confirm", "sheet"] },
          { id: "spec-menus-palette", label: "Popover, Dropdown, ContextMenu, ⌘K & Tooltip", keywords: ["popover", "dropdown", "context", "command", "tooltip"] },
        ],
      },
    ],
  },
  {
    id: "grp-media-viz",
    label: "Media & Viz",
    categories: [
      {
        id: "cat-media-editor",
        label: "Media & Editor",
        group: "Media & Viz",
        icon: FileEdit,
        specs: [
          { id: "spec-audio-player", label: "Audio Player (Waveform & Synth)", keywords: ["audio", "player", "waveform", "sound", "voice", "scrub", "speed"] },
          { id: "spec-video-player", label: "Video Player (16:9, CC & PiP)", keywords: ["video", "player", "media", "captions", "cc", "pip", "fullscreen"] },
          { id: "spec-markdown-editor", label: "Markdown Editor (Write / Split / Preview)", keywords: ["markdown", "editor", "gfm", "preview", "split", "toolbar", "mermaid"] },
        ],
      },
      {
        id: "cat-charts",
        label: "Charts & Diagrams",
        group: "Media & Viz",
        icon: BarChart3,
        specs: [
          { id: "spec-mermaid", label: "MermaidDiagram (Clean & Pencil Sketch)", keywords: ["mermaid", "handdrawn", "pencil", "sketch", "patrick", "flowchart", "diagram"] },
          { id: "spec-chart-area", label: "Area Chart — Daily Token Volume", keywords: ["area", "chart", "recharts"] },
          { id: "spec-chart-line", label: "Multi-Line Chart — Stream Latency", keywords: ["line", "chart", "recharts"] },
          { id: "spec-chart-bar", label: "Bar Chart — Tasks by Agent", keywords: ["bar", "chart", "recharts"] },
          { id: "spec-chart-donut", label: "Donut Chart — Model Mix", keywords: ["donut", "pie", "chart"] },
          { id: "spec-chart-radar", label: "Radar Chart — Capability Profile", keywords: ["radar", "chart"] },
          { id: "spec-chart-radial", label: "Radial Bar — SLA Gauges", keywords: ["radial", "ring", "gauge"] },
        ],
      },
    ],
  },
  {
    id: "grp-ai-elements",
    label: "AI Elements",
    categories: [
      {
        id: "cat-ai-conversation",
        label: "Composer & Chat",
        group: "AI Elements",
        icon: MessageSquare,
        specs: [
          { id: "spec-flagship-composer", label: "Flagship Composer", keywords: ["flagship", "composer", "prototype", "voice", "tap to talk", "steer", "stop", "tag", "sticky", "mobile"] },
          { id: "spec-ai-conversation", label: "Conversation, Message, MessageBranch, Shimmer & Loader", keywords: ["conversation", "message", "branch", "shimmer", "loader", "tag"] },
          { id: "spec-ai-composer-kit", label: "PromptInput, Attachments, Suggestion, ModelSelector & Context", keywords: ["prompt", "composer", "attachments", "suggestion", "model", "context", "tokens"] },
        ],
      },
      {
        id: "cat-ai-reasoning",
        label: "Reasoning & Agents",
        group: "AI Elements",
        icon: Brain,
        specs: [
          { id: "spec-ai-reasoning-plan", label: "Reasoning, ChainOfThought, Plan, Task & TerminalInk", keywords: ["reasoning", "chain", "thought", "plan", "task", "terminal"] },
          { id: "spec-ai-multi-agent", label: "Agent, Queue, Checkpoint, Confirmation & Question", keywords: ["agent", "subagent", "queue", "checkpoint", "confirmation", "approval", "question"] },
        ],
      },
      {
        id: "cat-ai-devops",
        label: "Code & DevOps",
        group: "AI Elements",
        icon: TerminalSquare,
        specs: [
          { id: "spec-ai-tool-code", label: "Tool (4-State), CodeBlock, Terminal & Sandbox", keywords: ["tool", "code", "terminal", "sandbox"] },
          { id: "spec-ai-git-tests", label: "FileTree, Commit, TestResults & StackTrace", keywords: ["file", "tree", "commit", "test", "results", "stack", "trace"] },
        ],
      },
      {
        id: "cat-ai-knowledge",
        label: "Knowledge & Flows",
        group: "AI Elements",
        icon: BookOpen,
        specs: [
          { id: "spec-ai-citations-artifact", label: "Sources, InlineCitation & Artifact", keywords: ["sources", "citation", "artifact"] },
          { id: "spec-ai-media-workflow", label: "WebPreview, AIImage & WorkflowCanvas", keywords: ["web", "preview", "image", "workflow", "canvas"] },
        ],
      },
    ],
  },
];

const FLAT_SPECS = GALLERY_GROUPS.flatMap((grp) =>
  grp.categories.flatMap((cat) =>
    cat.specs.map((spec) => ({ ...spec, group: `${grp.label} · ${cat.label}` })),
  ),
);

/**
 * Zero-API-call Interactive Tabula Web Design System Gallery organized in 4 clean groups.
 * Zero eager or dynamic `recharts`/`mermaid` dependency — pass `chartsSection={<ChartsSection />}`
 * from `@tabula-ui/react/gallery-charts` (with optional peers `recharts` and `mermaid` installed)
 * to enable the interactive charts & Mermaid showcase.
 */
export function UiGalleryPage({ chartsSection }: UiGalleryPageProps = {}) {
  // Wave F: Inherit host document theme without ever mutating document.documentElement;
  // user theme selections inside the gallery are scoped strictly to the gallery root container.
  const [localThemeOverride, setLocalThemeOverride] = useState<CanonicalThemeId | null>(null);
  const themePacks = useThemePacks();
  const pairedThemes = useMemo(() => getRegisteredPairedThemes(themePacks), [themePacks]);
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>("washi");
  const [activePaired, setActivePaired] = useState<PairedThemeId>("washi-sumi");
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>("cat-colors-tokens");
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncFromHostDocument = (clearLocalOverride: boolean) => {
      const html = document.documentElement;
      const rawTheme = html.getAttribute("data-theme");
      const dark = isDocumentDark(html, themePacks);
      const canonical = resolveCanonicalThemeId(rawTheme, themePacks) ?? (dark ? "sumi" : "washi");
      setSelectedTheme(canonical);
      setActivePaired(getPairedThemeForMode(canonical, themePacks));
      setMode(getThemeMeta(canonical, themePacks).scheme);
      if (clearLocalOverride) {
        setLocalThemeOverride(null);
      }
    };
    syncFromHostDocument(false);
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => syncFromHostDocument(true));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-appearance", "class"],
    });
    return () => observer.disconnect();
  }, [themePacks]);

  useEffect(() => {
    if (typeof navigator !== "undefined" && isCjkLocale(navigator.language)) {
      loadCjkFonts(navigator.language);
    }
  }, []);

  // Global keyboard shortcuts: ⌘K / Ctrl+K opens CommandPalette; "/" focuses gallery search
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (
        ev.key === "/" &&
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        !(ev.target instanceof HTMLInputElement) &&
        !(ev.target instanceof HTMLTextAreaElement) &&
        !(ev.target instanceof HTMLSelectElement)
      ) {
        ev.preventDefault();
        setMobileSearchOpen(true);
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: "light" | "dark") => {
      const nextCanonical = getPairedThemeId(activePaired, nextMode === "dark", themePacks);
      setMode(nextMode);
      setSelectedTheme(nextCanonical);
      setLocalThemeOverride(nextCanonical);
    },
    [activePaired, themePacks],
  );

  const handleSelectPaired = useCallback(
    (nextPaired: PairedThemeId) => {
      const nextCanonical = getPairedThemeId(nextPaired, mode === "dark", themePacks);
      setActivePaired(nextPaired);
      setSelectedTheme(nextCanonical);
      setLocalThemeOverride(nextCanonical);
    },
    [mode, themePacks],
  );

  const handleSelectLegacyTheme = useCallback(
    (nextTheme: ThemeId) => {
      const canonical = resolveCanonicalThemeId(nextTheme, themePacks) ?? "washi";
      const meta = getThemeMeta(canonical, themePacks);
      setSelectedTheme(canonical);
      setLocalThemeOverride(canonical);
      setMode(meta.scheme);
      setActivePaired(getPairedThemeForMode(canonical, themePacks));
    },
    [themePacks],
  );

  const activePairedMeta =
    pairedThemes.find((t) => t.id === activePaired) ?? pairedThemes[0]!;

  const scrollToSection = useCallback((id: string) => {
    setMobileTocOpen(false);
    if (id.startsWith("cat-")) setActiveCategory(id);
    const target = typeof document !== "undefined" ? document.getElementById(id) : null;
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const showItem = useCallback(
    (name: string, keywords: string): boolean => {
      if (!normalizedQuery) return true;
      return `${name} ${keywords}`.toLowerCase().includes(normalizedQuery);
    },
    [normalizedQuery],
  );

  const anyMatch = useMemo(() => {
    if (!normalizedQuery) return true;
    return FLAT_SPECS.some((spec) =>
      `${spec.label} ${spec.group} ${spec.keywords.join(" ")}`.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const commandItems = useMemo<CommandPaletteItem[]>(() => {
    const jumps: CommandPaletteItem[] = FLAT_SPECS.map((spec) => ({
      id: spec.id,
      label: spec.label,
      group: spec.group,
      keywords: spec.keywords,
      onSelect: () => {
        setSearchQuery("");
        scrollToSection(spec.id);
      },
    }));

    const themeCommands: CommandPaletteItem[] = pairedThemes.map((theme) => ({
      id: `cmd-theme-${theme.id}`,
      label: `Theme: ${theme.label}`,
      group: "Appearance",
      keywords: ["theme", "color", "palette", theme.id, theme.label.toLowerCase()],
      icon: (
        <span
          data-swatch="true"
          className="inline-block size-3 rounded-full border border-border-strong"
          style={{ backgroundColor: theme.swatchVar }}
          aria-hidden="true"
        />
      ),
      onSelect: () => handleSelectPaired(theme.id),
    }));

    return [
      {
        id: "cmd-toggle-mode",
        label: mode === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        group: "Appearance",
        keywords: ["theme", "dark", "light", "mode"],
        icon: mode === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />,
        shortcut: "L/D",
        onSelect: () => handleModeChange(mode === "dark" ? "light" : "dark"),
      },
      ...themeCommands,
      {
        id: "cmd-toast",
        label: "Fire Test Notification Toast",
        group: "Quick Actions",
        keywords: ["toast", "notification", "test"],
        onSelect: () =>
          toast({
            title: "Command Palette triggered",
            description: "Zero-millisecond spotlight execution confirmed.",
            tone: "success",
          }),
      },
      ...jumps,
    ];
  }, [mode, pairedThemes, handleModeChange, handleSelectPaired, scrollToSection]);

  const tocContent = (
    <nav aria-label="Gallery categories" className="flex flex-col gap-4">
      {GALLERY_GROUPS.map((grp) => (
        <div key={grp.id} className="flex flex-col gap-0.5">
          <div className="tb-group-label px-2.5 pb-1">
            {grp.label}
          </div>
          {grp.categories.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <NavRow
                key={cat.id}
                density="compact"
                active={isActive}
                onClick={() => scrollToSection(cat.id)}
                leading={<Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                trailing={
                  <span className="font-mono text-micro text-muted-foreground tb-tabular">
                    {cat.specs.length}
                  </span>
                }
                className={[
                  "px-2.5 py-1.5 text-compact",
                  isActive
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                ].join(" ")}
              >
                {cat.label}
              </NavRow>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const localOverrideAppearance = localThemeOverride
    ? getThemeMeta(localThemeOverride, themePacks).scheme
    : undefined;

  return (
    <TooltipProvider delayDuration={250}>
      <div
        data-testid="tabula-gallery-root"
        data-theme={localThemeOverride ?? undefined}
        data-appearance={localOverrideAppearance}
        className={cn(
          "flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground",
          localOverrideAppearance === "dark" && "dark",
        )}
      >
        {/* Strict Single-Row 48px Sticky Top Utility Bar across 390px / 768px / 1440px */}
        <header className="sticky top-0 z-[var(--z-sticky)] flex h-[var(--layout-header-h)] flex-nowrap items-center justify-between gap-2 bg-background/95 px-3 backdrop-blur-sm md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <IconButton
            size="sm"
            ariaLabel="Open component categories"
            tooltip="Categories"
            className="lg:hidden"
            onClick={() => setMobileTocOpen(true)}
          >
            <Menu aria-hidden="true" />
          </IconButton>
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold tracking-[var(--tracking-tight)] text-foreground">
            <Layers className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate sm:hidden">Tabula UI</span>
            <span className="hidden truncate sm:inline">Tabula UI Components Showcase</span>
          </span>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          {/* Desktop / Tablet inline filter */}
          <div className="hidden md:block md:w-44 lg:w-56">
            <SearchInput
              ref={searchInputRef}
              inputSize="sm"
              value={searchQuery}
              onValueChange={setSearchQuery}
              shortcutHint="/"
              placeholder="Filter components..."
              aria-label="Filter gallery components"
            />
          </div>

          {/* Mobile search toggle icon */}
          <IconButton
            size="sm"
            variant={mobileSearchOpen || searchQuery ? "tonal" : "standard"}
            ariaLabel="Toggle component filter"
            tooltip="Filter components"
            className="md:hidden"
            aria-expanded={mobileSearchOpen}
            onClick={() => setMobileSearchOpen((open) => !open)}
          >
            <Search aria-hidden="true" />
          </IconButton>

          {/* Command palette trigger: circular icon on < md, pill with ⌘K on md+ */}
          <IconButton
            size="sm"
            variant="standard"
            ariaLabel="Open command palette"
            tooltip="Command Palette (⌘K)"
            className="md:hidden"
            onClick={() => setPaletteOpen(true)}
          >
            <Command aria-hidden="true" />
          </IconButton>
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={<Command className="size-3.5" />}
            className="hidden md:inline-flex"
            onClick={() => setPaletteOpen(true)}
          >
            <span className="sr-only">Open command </span>
            <span className="hidden lg:inline">Palette</span>
            <kbd className="font-mono text-micro text-muted-foreground">⌘K</kbd>
          </Button>

          {/* Global Paired Theme Selector */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Color theme: ${activePairedMeta.label}`}
                data-testid="global-theme-selector"
                className="gap-1.5 px-2.5 sm:gap-2 sm:px-3"
              >
                <span
                  data-swatch="true"
                  className="inline-block size-2.5 shrink-0 rounded-full border border-border-strong"
                  style={{ backgroundColor: activePairedMeta.swatchVar }}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">{activePairedMeta.shortLabel}</span>
                <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <PairedThemeMenuItems
                value={activePaired}
                onValueChange={handleSelectPaired}
                label="Color Theme (Light & Dark)"
                optionTestIdPrefix="global-theme-option-"
              />
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Mobile Light/Dark IconButton (< sm) & Tablet/Desktop SegmentedControl (sm+) */}
          <IconButton
            size="sm"
            variant="standard"
            ariaLabel={mode === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            tooltip={mode === "dark" ? "Light Mode" : "Dark Mode"}
            className="sm:hidden"
            onClick={() => handleModeChange(mode === "dark" ? "light" : "dark")}
          >
            {mode === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </IconButton>
          <div className="hidden sm:flex">
            <SegmentedControl
              size="sm"
              ariaLabel="Color appearance"
              value={mode}
              onValueChange={handleModeChange}
              options={[
                { value: "light", label: "Light", icon: <Sun aria-hidden="true" /> },
                { value: "dark", label: "Dark", icon: <Moon aria-hidden="true" /> },
              ]}
            />
          </div>

          <div className="hidden xl:flex">
            <Badge variant="outline">v1.0.0</Badge>
          </div>
        </div>
      </header>

      {/* Collapsible Mobile Filter Bar (< md) — sits outside sticky header so header stays <= 48px */}
      {mobileSearchOpen ? (
        <div className="border-b border-border bg-surface-subtle px-3 py-2 md:hidden">
          <SearchInput
            inputSize="sm"
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder="Filter components..."
            aria-label="Filter gallery components"
          />
        </div>
      ) : null}

      {/* Mobile TOC Sheet */}
      <Sheet open={mobileTocOpen} onOpenChange={setMobileTocOpen}>
        <SheetContent side="left" className="w-64 bg-sidebar p-4 text-sidebar-foreground">
          <SheetHeader className="pb-2">
            <SheetTitle>Design System</SheetTitle>
          </SheetHeader>
          {tocContent}
        </SheetContent>
      </Sheet>

      {/* Main Split Shell: Sticky Left 4-Group TOC + Gallery Canvas */}
      <div className="mx-auto flex w-full min-w-0 max-w-[var(--layout-gallery-max-w)] flex-1 gap-6 px-3 py-5 sm:px-4 md:px-6 md:py-6">
        <aside
          aria-label="Gallery table of contents"
          className="hidden w-60 shrink-0 lg:block"
        >
          <Surface
            tone="card"
            className="tb-scroll-thin sticky top-[var(--layout-toc-top)] flex max-h-[var(--layout-toc-max-h)] flex-col gap-4 overflow-y-auto border-sidebar-border bg-sidebar p-3 text-sidebar-foreground"
          >
            {tocContent}
          </Surface>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col gap-8">
          {!anyMatch ? (
            <EmptyState
              icon={<SearchX />}
              title={`No components match "${searchQuery}"`}
              description="Try searching by component name (e.g. Dialog, Chart, Mermaid, Markdown, Video, Audio, Composer, Button) or clear the filter."
              primaryAction={
                <Button size="sm" variant="primary" onClick={() => setSearchQuery("")}>
                  Clear Filter
                </Button>
              }
            />
          ) : (
            <>
              <FoundationsSection
                selectedTheme={selectedTheme}
                onSelectLegacyTheme={handleSelectLegacyTheme}
                showItem={showItem}
              />

              <ActionsSection showItem={showItem} />

              <FormsSection showItem={showItem} />

              <NavigationSection showItem={showItem} />

              <DataDisplaySection showItem={showItem} />

              <OverlaysSection
                onOpenCommandPalette={() => setPaletteOpen(true)}
                showItem={showItem}
              />

              <ShellsUniversalSection showItem={showItem} />

              <MediaEditorSection showItem={showItem} />

              {chartsSection ? (
                <ErrorBoundary
                  fallback={
                    <Surface
                      id="cat-charts"
                      tone="subtle"
                      padding="md"
                      className="text-xs text-muted-foreground"
                    >
                      Charts &amp; Mermaid preview requires the optional{" "}
                      <code className="font-mono">recharts</code> and{" "}
                      <code className="font-mono">mermaid</code> peer dependencies.
                    </Surface>
                  }
                >
                  {typeof chartsSection === "function" ? chartsSection(showItem) : chartsSection}
                </ErrorBoundary>
              ) : showItem(
                "Charts & Diagrams (Recharts & Mermaid)",
                "charts recharts mermaid area line bar donut pie radar radial visualization diagrams",
              ) ? (
                <Surface
                  id="cat-charts"
                  tone="subtle"
                  padding="md"
                  className="scroll-mt-16 flex flex-col gap-1.5 text-xs text-muted-foreground"
                >
                  <h2 className="m-0 text-sm font-semibold text-foreground">
                    Charts &amp; Diagrams (Optional Peers)
                  </h2>
                  <p className="m-0">
                    Install optional peers <code className="font-mono">recharts</code> and{" "}
                    <code className="font-mono">mermaid</code>, then pass{" "}
                    <code className="font-mono">chartsSection=&#123;&lt;ChartsSection /&gt;&#125;</code>{" "}
                    from <code className="font-mono">@tabula-ui/react/gallery-charts</code> to render the
                    interactive charts &amp; Mermaid showcase.
                  </p>
                </Surface>
              ) : null}

              <AgenticSection
                selectedTheme={selectedTheme}
                showItem={showItem}
              />
            </>
          )}
        </main>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-subtle px-4 py-3 text-xs text-muted-foreground md:px-6">
        <span>/__ui-components · @tabula-ui/react/gallery</span>
        <Badge variant="outline">v1.0.0</Badge>
      </footer>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={commandItems}
      />

      <Toaster />
      </div>
    </TooltipProvider>
  );
}
