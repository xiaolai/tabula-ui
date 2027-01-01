import * as React from "react";
import { DirectionProvider } from "@radix-ui/react-direction";
import type { DisplayProfileV1 } from "../lib/display-profile.ts";
import {
  applyThemeToDocument,
  getTabulaRootAttributes,
  resolveCanonicalThemeId,
  validateThemePack,
  type ThemePack,
  type ThemeSelection,
} from "../lib/theme.ts";

/** Minimal structural props accepted by an injected Mermaid renderer (e.g. `MermaidDiagram` from `@tabula-ui/react/mermaid`). */
export interface MermaidRendererProps {
  source: string;
  preRenderedSvg?: string;
  look?: "classic" | "handDrawn";
  title?: string;
}

export interface TabulaMessages {
  close: string;
  cancel: string;
  confirm: string;
  copy: string;
  copied: string;
  searchPlaceholder: string;
  clearSearch: string;
  noResults: string;
  loading: string;
  selectAllRows: string;
  selectRow: (label: string) => string;
  scrollableTable: string;
  typePhraseToConfirm: (phrase: string) => string;
  showPassword: string;
  hidePassword: string;
  showSource: string;
  hideSource: string;
  showDetails: string;
  hideDetails: string;
  previousPage: string;
  nextPage: string;
  pageOf: (page: number, total: number) => string;
  dropFilesPrompt: string;
  browseFiles: string;
  removeItem: (label: string) => string;
  createOption: (value: string) => string;
  selectDate: string;
  selectDateRange: string;
  previousMonth: string;
  nextMonth: string;
  clearDate: string;
  approve: string;
  deny: string;
  expired: string;
  truncatedLines: (omitted: number) => string;
  omittedFindings: (omitted: number) => string;
  pinAction: string;
  breadcrumbNav: string;
  paginationNav: string;
  stepperNav: string;
  stepStatus?: (stepNumber: number, total: number, status: "completed" | "active" | "upcoming" | "error") => string;
  toggleSidebar: string;
  skipToContent: string;
}

export const DEFAULT_TABULA_MESSAGES: Readonly<TabulaMessages> = {
  close: "Close",
  cancel: "Cancel",
  confirm: "Confirm",
  copy: "Copy",
  copied: "Copied",
  searchPlaceholder: "Search...",
  clearSearch: "Clear search",
  noResults: "No matching results",
  loading: "Loading...",
  selectAllRows: "Select all rows",
  selectRow: (label: string) => `Select ${label}`,
  scrollableTable: "Scrollable data table",
  typePhraseToConfirm: (phrase: string) => `Type "${phrase}" to confirm`,
  showPassword: "Show password",
  hidePassword: "Hide password",
  showSource: "Show source",
  hideSource: "Hide source",
  showDetails: "Show details",
  hideDetails: "Hide details",
  previousPage: "Previous page",
  nextPage: "Next page",
  pageOf: (page: number, total: number) => `Page ${page} of ${total}`,
  dropFilesPrompt: "Drop files here or browse",
  browseFiles: "Browse files",
  removeItem: (label: string) => `Remove ${label}`,
  createOption: (value: string) => `Create "${value}"`,
  selectDate: "Select date",
  selectDateRange: "Select date range",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  clearDate: "Clear date",
  approve: "Allow",
  deny: "Deny",
  expired: "Expired",
  truncatedLines: (omitted: number) => `… ${omitted} lines omitted`,
  omittedFindings: (omitted: number) => `${omitted} additional findings omitted`,
  pinAction: "Pin option",
  breadcrumbNav: "Breadcrumb",
  paginationNav: "Pagination",
  stepperNav: "Progress steps",
  stepStatus: (stepNumber, total, status) => `Step ${stepNumber} of ${total} (${status})`,
  toggleSidebar: "Toggle navigation",
  skipToContent: "Skip to content",
};

export type TabulaDensity = "compact" | "balanced" | "comfortable";
export type TabulaAppearance = "system" | "light" | "dark";
export type TabulaDirection = "ltr" | "rtl";

export interface TabulaContextValue {
  theme: ThemeSelection | undefined;
  appearance: TabulaAppearance | undefined;
  density: TabulaDensity;
  dir: TabulaDirection;
  storagePrefix: string;
  storage: Storage | null | undefined;
  rootEl: HTMLElement | null | undefined;
  /** Active local scope wrapper element for nested auto-scoped providers (Wave N P1-7). */
  scopeEl?: HTMLElement | null;
  portalContainer: HTMLElement | null | undefined;
  urlBase: string | undefined;
  displayProfile: DisplayProfileV1 | undefined;
  mermaidRenderer: React.ComponentType<MermaidRendererProps> | undefined;
  messages: TabulaMessages;
}

export interface TabulaProviderProps {
  theme?: ThemeSelection;
  themePack?: ThemePack;
  appearance?: TabulaAppearance;
  density?: TabulaDensity;
  /** Explicit text direction (`"ltr" | "rtl"`). Auto-detects `document.documentElement.dir` when omitted. */
  dir?: TabulaDirection;
  storagePrefix?: string;
  storage?: Storage | null;
  rootEl?: HTMLElement | null;
  portalContainer?: HTMLElement | null;
  urlBase?: string;
  /** Optional local display profile (provides composer `enterAction` and typography defaults). */
  displayProfile?: DisplayProfileV1;
  /** Optional Mermaid diagram renderer (e.g. `MermaidDiagram` from `@tabula-ui/react/mermaid`). */
  mermaidRenderer?: React.ComponentType<MermaidRendererProps>;
  messages?: Partial<TabulaMessages>;
  children: React.ReactNode;
}

const TabulaContext = React.createContext<TabulaContextValue>({
  theme: undefined,
  appearance: undefined,
  density: "balanced",
  dir: "ltr",
  storagePrefix: "tabula",
  storage: undefined,
  rootEl: undefined,
  scopeEl: undefined,
  portalContainer: undefined,
  urlBase: undefined,
  displayProfile: undefined,
  mermaidRenderer: undefined,
  messages: DEFAULT_TABULA_MESSAGES as TabulaMessages,
});

const TabulaHasParentContext = React.createContext<boolean>(false);
const TabulaScopeRefContext = React.createContext<React.RefObject<HTMLElement | null> | null>(null);
const EMPTY_THEME_PACKS: readonly ThemePack[] = [];
export const ThemePackContext = React.createContext<readonly ThemePack[]>(EMPTY_THEME_PACKS);

export function useThemePacks(): readonly ThemePack[] {
  return React.useContext(ThemePackContext);
}

function detectDocumentDirection(rootEl?: HTMLElement | null): TabulaDirection {
  const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!target) return "ltr";
  const attr = (
    target.getAttribute("dir") ??
    (typeof document !== "undefined" ? (document.dir ?? "") : "")
  ).toLowerCase();
  return attr === "rtl" ? "rtl" : "ltr";
}

export function TabulaProvider({
  theme,
  themePack,
  appearance,
  density = "balanced",
  dir,
  storagePrefix = "tabula",
  storage,
  rootEl,
  portalContainer,
  urlBase,
  displayProfile,
  mermaidRenderer,
  messages,
  children,
}: TabulaProviderProps) {
  const hasParentProvider = React.useContext(TabulaHasParentContext);
  const parentContext = React.useContext(TabulaContext);
  // Wave K: Nested <TabulaProvider> without an explicit `rootEl` scopes strictly to its own local
  // wrapper element instead of mutating `document.documentElement` and clobbering the root provider.
  const isNestedAutoScoped = hasParentProvider && !rootEl;

  // Scope custom ThemePacks via React Context instead of mutating the module-global registry
  // so SSR requests never leak, StrictMode cleanups never race, and nested providers compose cleanly.
  const parentThemePacks = React.useContext(ThemePackContext);
  const contextPacks = React.useMemo<readonly ThemePack[]>(() => {
    if (!themePack) return parentThemePacks;
    validateThemePack(themePack);
    return parentThemePacks.length === 0 ? [themePack] : [...parentThemePacks, themePack];
  }, [parentThemePacks, themePack]);

  const mergedMessages = React.useMemo<TabulaMessages>(
    () => ({ ...DEFAULT_TABULA_MESSAGES, ...messages }),
    [messages],
  );
  const ownedThemeRef = React.useRef(false);
  const ownedAppearanceRef = React.useRef(false);
  const ownedDirRef = React.useRef(false);
  const ownedDensityRef = React.useRef(false);
  const [rootAttrsApplied, setRootAttrsApplied] = React.useState(false);
  const [localScopeEl, setLocalScopeEl] = React.useState<HTMLDivElement | null>(null);
  const snapshotRef = React.useRef<{
    target: HTMLElement;
    dir: string | null;
    theme: string | null;
    appearance: string | null;
    hadDarkClass: boolean;
    density: string | null;
    densityPad: string;
  } | null>(null);

  // Initialize deterministically from explicit `dir ?? parentContext.dir` (or `"ltr"` at root) so SSR and hydration never diverge;
  // `document.documentElement.dir` is synced inside the mount effect below for top-level providers.
  const [detectedDir, setDetectedDir] = React.useState<TabulaDirection>(
    dir ?? (isNestedAutoScoped ? parentContext.dir : "ltr"),
  );
  const resolvedDir: TabulaDirection = dir ?? (isNestedAutoScoped ? parentContext.dir : detectedDir);

  // Wave G & K: Snapshot prior target attributes per `target` BEFORE prop effects run,
  // and restore still-owned attributes cleanly on unmount or `rootEl` switch.
  // Skipped when nested without `rootEl` (those attributes live declaratively on the local scope wrapper).
  React.useEffect(() => {
    if (isNestedAutoScoped) return;
    const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
    if (!target) return;
    const snap = {
      target,
      dir: target.getAttribute("dir"),
      theme: target.getAttribute("data-theme"),
      appearance: target.getAttribute("data-appearance"),
      hadDarkClass: target.classList.contains("dark"),
      density: target.getAttribute("data-density"),
      densityPad: target.style.getPropertyValue("--tb-density-pad"),
    };
    snapshotRef.current = snap;

    return () => {
      if (ownedDirRef.current) {
        if (snap.dir === null) target.removeAttribute("dir");
        else target.setAttribute("dir", snap.dir);
        ownedDirRef.current = false;
      }
      if (ownedThemeRef.current || ownedAppearanceRef.current) {
        if (ownedThemeRef.current) {
          if (snap.theme === null) target.removeAttribute("data-theme");
          else target.setAttribute("data-theme", snap.theme);
          ownedThemeRef.current = false;
        }
        if (ownedAppearanceRef.current) {
          if (snap.appearance === null) target.removeAttribute("data-appearance");
          else target.setAttribute("data-appearance", snap.appearance);
          ownedAppearanceRef.current = false;
        }
        target.classList.toggle("dark", snap.hadDarkClass);
      }
      if (ownedDensityRef.current) {
        if (snap.density === null) target.removeAttribute("data-density");
        else target.setAttribute("data-density", snap.density);
        if (snap.densityPad) target.style.setProperty("--tb-density-pad", snap.densityPad);
        else target.style.removeProperty("--tb-density-pad");
        ownedDensityRef.current = false;
      }
      if (snapshotRef.current === snap) {
        snapshotRef.current = null;
      }
    };
  }, [rootEl, isNestedAutoScoped]);

  React.useEffect(() => {
    if (isNestedAutoScoped) return;
    const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
    if (!target) return;
    const snap = snapshotRef.current?.target === target ? snapshotRef.current : null;
    if (dir) {
      target.setAttribute("dir", dir);
      ownedDirRef.current = true;
      setDetectedDir(dir);
      return;
    }
    if (ownedDirRef.current) {
      if (snap?.dir === null || snap === null) target.removeAttribute("dir");
      else target.setAttribute("dir", snap.dir);
      ownedDirRef.current = false;
    }
    const syncDir = () => setDetectedDir(detectDocumentDirection(target));
    syncDir();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(syncDir);
    observer.observe(target, { attributes: true, attributeFilter: ["dir"] });
    return () => observer.disconnect();
  }, [dir, rootEl, isNestedAutoScoped]);

  React.useEffect(() => {
    if (isNestedAutoScoped) return;
    const target = rootEl ?? (typeof document !== "undefined" ? document.documentElement : null);
    if (!target) return;
    const snap = snapshotRef.current?.target === target ? snapshotRef.current : null;
    if (theme !== undefined) {
      applyThemeToDocument(theme, target, appearance, contextPacks);
      // Wave H & O: Removing host attrs via `theme="system"` IS a provider-owned mutation (and preserves
      // explicit `appearance="light"|"dark"` matching `getTabulaRootAttributes`), so keep ownership active
      // to restore the host snapshot on unmount, `rootEl` switch, or transition back to `undefined`.
      ownedThemeRef.current = true;
      ownedAppearanceRef.current = true;
    } else {
      // P1-14 & Wave D: Clear/restore BOTH provider-owned `data-theme` and `data-appearance` when explicit `theme` is cleared
      if (ownedThemeRef.current) {
        if (snap?.theme === null || snap === null) target.removeAttribute("data-theme");
        else target.setAttribute("data-theme", snap.theme);
        if (snap) target.classList.toggle("dark", snap.hadDarkClass);
        ownedThemeRef.current = false;
      }
      if (appearance && appearance !== "system") {
        target.setAttribute("data-appearance", appearance);
        target.classList.toggle("dark", appearance === "dark");
        ownedAppearanceRef.current = true;
      } else if (appearance === "system") {
        target.removeAttribute("data-appearance");
        target.classList.remove("dark");
        ownedAppearanceRef.current = true;
      } else if (ownedAppearanceRef.current) {
        if (snap?.appearance === null || snap === null) {
          target.removeAttribute("data-appearance");
        } else {
          target.setAttribute("data-appearance", snap.appearance);
        }
        if (snap) target.classList.toggle("dark", snap.hadDarkClass);
        ownedAppearanceRef.current = false;
      }
    }
    target.setAttribute("data-density", density);
    const pad = density === "compact" ? "0.5rem" : density === "comfortable" ? "1rem" : "0.75rem";
    target.style.setProperty("--tb-density-pad", pad);
    ownedDensityRef.current = true;
    // Wave N P1-7: Once top-level provider attributes are live on `target` (`<html>` or `rootEl`),
    // drop redundant preset `data-theme`/`data-appearance` from the inner wrapper so inline DisplayProfile
    // overrides written on `<html>`/`rootEl` are never shadowed by a nested `[data-theme]` rule.
    setRootAttrsApplied(true);
  }, [theme, appearance, density, rootEl, isNestedAutoScoped, contextPacks]);

  // Track global pointer vs keyboard input modality on <html> so clicked text inputs keep a quiet 1px
  // accent hairline while keyboard Tab navigation always paints the WCAG 2.2 AA 1.5px focus bloom.
  React.useEffect(() => {
    if (isNestedAutoScoped) return;
    const doc = rootEl?.ownerDocument ?? (typeof document !== "undefined" ? document : null);
    const htmlEl = doc?.documentElement;
    if (!doc || !htmlEl) return;
    const prevModality = htmlEl.getAttribute("data-tb-input-modality");

    const onPointerDown = () => {
      if (htmlEl.dataset.tbInputModality !== "pointer") {
        htmlEl.dataset.tbInputModality = "pointer";
      }
    };

    const isTextEditingElement = (el: EventTarget | null): boolean => {
      if (!el || typeof el !== "object") return false;
      const node = el as HTMLElement;
      const tag = node.tagName?.toUpperCase();
      if (tag === "TEXTAREA") return true;
      if (tag === "INPUT") {
        const type = ((node as HTMLInputElement).type || "text").toLowerCase();
        return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file"].includes(type);
      }
      return Boolean(node.isContentEditable);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      if (key === "Tab" || key === "Escape") {
        if (htmlEl.dataset.tbInputModality !== "keyboard") {
          htmlEl.dataset.tbInputModality = "keyboard";
        }
        return;
      }
      if ((key.startsWith("Arrow") || key === "Enter") && !isTextEditingElement(e.target)) {
        if (htmlEl.dataset.tbInputModality !== "keyboard") {
          htmlEl.dataset.tbInputModality = "keyboard";
        }
      }
    };

    doc.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    doc.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown, true);
      if (prevModality === null) htmlEl.removeAttribute("data-tb-input-modality");
      else htmlEl.setAttribute("data-tb-input-modality", prevModality);
    };
  }, [rootEl, isNestedAutoScoped]);

  const value = React.useMemo<TabulaContextValue>(
    () => ({
      theme,
      appearance,
      density,
      dir: resolvedDir,
      storagePrefix,
      storage,
      rootEl,
      scopeEl: isNestedAutoScoped ? localScopeEl : undefined,
      portalContainer,
      urlBase,
      displayProfile,
      mermaidRenderer,
      messages: mergedMessages,
    }),
    [
      theme,
      appearance,
      density,
      resolvedDir,
      storagePrefix,
      storage,
      rootEl,
      isNestedAutoScoped,
      localScopeEl,
      portalContainer,
      urlBase,
      displayProfile,
      mermaidRenderer,
      mergedMessages,
    ],
  );

  // Apply scope attributes on the wrapper for:
  // - Nested auto-scoped providers (which own their local `[data-tabula-scope]` instead of `<html>`)
  // - Top-level providers during SSR / before client mount so first paint matches `theme`/`dir` with zero flash
  const emitWrapperThemeAttrs = isNestedAutoScoped || !rootAttrsApplied;
  const hasScopeOverrides =
    emitWrapperThemeAttrs &&
    (isNestedAutoScoped ||
      (theme !== undefined && theme !== "system") ||
      dir !== undefined ||
      (appearance !== undefined && appearance !== "system") ||
      density !== "balanced");
  const scopeAttrs = hasScopeOverrides
    ? getTabulaRootAttributes({ theme, appearance, density, dir }, contextPacks)
    : null;
  // Nested providers without explicit `portalContainer` expose a real `[data-tabula-scope]`
  // so portaled overlays inherit the nested theme/dir; top-level SSR wrappers (or providers with explicit
  // `portalContainer`) use `data-tabula-provider-scope` so `portalContainer` still takes precedence.
  const isNestedPortalScope = isNestedAutoScoped && !portalContainer;

  // Wave L P1-5 & Wave N P1-7: Always render a stable `<div style={{ display: "contents" }}>` wrapper
  // updating attributes in place so toggling `theme` never remounts descendants AND hydrated top-level
  // providers never shadow `<html>`/`rootEl` inline DisplayProfile overrides.
  return (
    <ThemePackContext.Provider value={contextPacks}>
      <TabulaHasParentContext.Provider value={true}>
        <DirectionProvider dir={resolvedDir}>
          <TabulaContext.Provider value={value}>
            <div
              ref={isNestedAutoScoped ? setLocalScopeEl : undefined}
              {...(isNestedPortalScope
                ? { "data-tabula-scope": "" }
                : { "data-tabula-provider-scope": "" })}
              dir={scopeAttrs?.dir}
              className={scopeAttrs?.className}
              data-theme={scopeAttrs?.["data-theme"]}
              data-appearance={scopeAttrs?.["data-appearance"]}
              data-density={scopeAttrs?.["data-density"]}
              style={
                scopeAttrs?.style
                  ? ({
                      display: "contents",
                      "--tb-density-pad": scopeAttrs.style["--tb-density-pad"],
                    } as React.CSSProperties)
                  : { display: "contents" }
              }
            >
              {children}
            </div>
          </TabulaContext.Provider>
        </DirectionProvider>
      </TabulaHasParentContext.Provider>
    </ThemePackContext.Provider>
  );
}

export function useTabula(): TabulaContextValue {
  return React.useContext(TabulaContext);
}

export function useTabulaMessages(): TabulaMessages {
  return React.useContext(TabulaContext).messages;
}

/**
 * Resolves the active storage key using TabulaProvider's storagePrefix.
 */
export function useTabulaStorageKey(suffix: string, explicitKey?: string): string {
  const { storagePrefix } = useTabula();
  return explicitKey ?? `${storagePrefix}.${suffix}`;
}

/**
 * Finds the nearest nested theme or tabula scope ancestor from a DOM element.
 * Returns `null` when the nearest match is `<html>` itself so `TabulaProvider.portalContainer`
 * is never bypassed when the document root carries `data-theme`.
 */
export function findNearestScopeContainer(el: Element | null | undefined): HTMLElement | null {
  if (!el || typeof el.closest !== "function") return null;
  let current: Element | null = el;
  while (current) {
    const scoped: Element | null = current.closest("[data-tabula-scope], [data-theme]");
    if (!scoped) return null;
    if (typeof document !== "undefined" && scoped === document.documentElement) {
      return null;
    }
    // Wave J: Skip TabulaProvider's transparent SSR wrapper so TabulaProvider.portalContainer
    // continues to take precedence over provider-level theme scoping.
    if (scoped.hasAttribute("data-tabula-provider-scope")) {
      current = scoped.parentElement;
      continue;
    }
    return scoped as HTMLElement;
  }
  return null;
}

/**
 * Provides an anchor element ref for overlay roots (Popover, Select, DropdownMenu, etc.)
 * so their Portal Content can automatically mount inside the nearest `[data-theme]` or
 * `[data-tabula-scope]` ancestor without losing nested theme tokens.
 */
export function TabulaPortalScope({
  anchorRef,
  children,
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  return <TabulaScopeRefContext.Provider value={anchorRef}>{children}</TabulaScopeRefContext.Provider>;
}

export function useTabulaScopeRef(): React.RefObject<HTMLElement | null> | null {
  return React.useContext(TabulaScopeRefContext);
}

/**
 * Resolves the portal container in strict priority order (P1-09, Wave L P1-6):
 * 1. Explicit `container` prop passed directly to the overlay content
 * 2. Nearest `[data-theme]` / `[data-tabula-scope]` ancestor of `anchorEl` / trigger
 * 3. `TabulaProvider.portalContainer`
 * 4. Custom `TabulaProvider.rootEl` (when `rootEl !== document.documentElement`), avoiding the
 *    layout-effect vs passive-effect race on initially unthemed `rootEl` targets
 * 5. `document.body`
 */
export function usePortalContainer(
  explicitContainer?: HTMLElement | null,
  anchorEl?: Element | null,
): HTMLElement | undefined {
  const { portalContainer, rootEl } = useTabula();
  const scopeRef = React.useContext(TabulaScopeRefContext);
  // Keep initial render undefined for SSR/renderToString safety; resolve DOM target in layout effect on mount.
  const [resolved, setResolved] = React.useState<HTMLElement | undefined>(undefined);

  React.useLayoutEffect(() => {
    if (explicitContainer) {
      setResolved(explicitContainer);
      return;
    }
    const target = anchorEl ?? scopeRef?.current ?? null;
    const nearest = findNearestScopeContainer(target);
    if (nearest) {
      setResolved(nearest);
      return;
    }
    if (portalContainer) {
      setResolved(portalContainer);
      return;
    }
    if (rootEl && (typeof document === "undefined" || rootEl !== document.documentElement)) {
      setResolved(rootEl);
      return;
    }
    if (typeof document !== "undefined") {
      setResolved(document.body);
    }
  }, [explicitContainer, anchorEl, scopeRef, portalContainer, rootEl]);

  return resolved;
}

/**
 * Helper to create a lightweight DOM anchor marker inside a component subtree
 * so overlays rendered inside a nested `[data-theme]` / `[data-tabula-scope]`
 * can locate their nearest scope container even when the trigger is external.
 */
export function usePortalAnchor(): [React.RefObject<HTMLSpanElement | null>, React.ReactElement] {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const marker = React.useMemo(
    () => <span ref={ref} data-tabula-portal-anchor="" hidden aria-hidden="true" />,
    [],
  );
  return [ref, marker];
}

/**
 * Wraps a Radix Portal primitive so direct consumer usage (e.g. `<DialogPortal>`, `<SheetPortal>`,
 * `<DropdownMenuPortal>`, `<ContextMenuPortal>`) automatically resolves the nearest `[data-theme]`
 * or `[data-tabula-scope]` container via `usePortalContainer()` unless an explicit `container` is passed.
 */
export function createScopedPortal<
  P extends { container?: Element | DocumentFragment | null | undefined },
>(PortalComponent: React.ComponentType<P>, displayName: string): React.FC<P> {
  function ScopedPortal({ container, ...props }: P) {
    const scopedContainer = usePortalContainer();
    return <PortalComponent {...(props as P)} container={container ?? scopedContainer} />;
  }
  ScopedPortal.displayName = displayName;
  return ScopedPortal;
}

export function resolveProviderTheme(
  theme?: ThemeSelection,
  themePacks?: readonly ThemePack[],
): string | null {
  if (!theme || theme === "system") return null;
  return resolveCanonicalThemeId(theme, themePacks);
}
