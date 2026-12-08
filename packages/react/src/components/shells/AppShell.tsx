import * as React from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { IconButton } from "../ui/icon-button.tsx";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const NESTED_OVERLAY_SELECTOR =
  '[data-radix-popper-content-wrapper], [role="menu"], [role="listbox"], [role="dialog"]:not([data-slot="app-shell-sidebar"]), [data-slot="popover-content"], [data-slot="select-content"], [data-slot="dropdown-menu-content"], [data-slot="context-menu-content"]';

function hasActivePortaledOverlay(container: HTMLElement): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement as HTMLElement | null;
  if (
    active &&
    !container.contains(active) &&
    !active.closest("[inert], [aria-hidden='true']") &&
    active.closest(NESTED_OVERLAY_SELECTOR)
  ) {
    return true;
  }
  const openOverlays = document.querySelectorAll<HTMLElement>(NESTED_OVERLAY_SELECTOR);
  for (const overlay of openOverlays) {
    if (container.contains(overlay)) continue;
    // Wave N P1-3: Never yield mobile drawer Esc/Tab to elements inside inert or hidden main-pane containers
    if (overlay.closest("[inert], [aria-hidden='true']")) continue;
    if (overlay.getAttribute("data-state") === "closed" || overlay.hidden) continue;
    if (typeof getComputedStyle === "function" && getComputedStyle(overlay).display === "none") {
      continue;
    }
    return true;
  }
  return false;
}

function isVisiblyTabbable(el: HTMLElement, container: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || el.tabIndex < 0) return false;
  if (el.closest("[hidden], [inert], [aria-hidden='true']")) return false;
  if (typeof getComputedStyle === "function") {
    let cur: HTMLElement | null = el;
    while (cur) {
      const style = getComputedStyle(cur);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
        return false;
      }
      if (cur === container) break;
      cur = cur.parentElement;
    }
  }
  // In real browsers with layout geometry (where container has rects), require visible layout rects on the element too.
  if (
    typeof container.getClientRects === "function" &&
    container.getClientRects().length > 0 &&
    typeof el.getClientRects === "function" &&
    el.getClientRects().length === 0
  ) {
    return false;
  }
  return true;
}

export interface AppShellProps {
  header?: React.ReactNode;
  sidebar?: React.ReactNode;
  sidebarTitle?: string;
  inspector?: React.ReactNode;
  mobileNav?: React.ReactNode;
  sidebarCollapsed?: boolean;
  onSidebarCollapsedChange?: (collapsed: boolean) => void;
  mainId?: string;
  flush?: boolean;
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
}

/**
 * Responsive application shell with skip link, optional collapsible sidebar + mobile modal drawer
 * backed by a single persistent sidebar instance (zero remount/state reset across collapse or mobile transitions),
 * sticky header, main landmark, optional end inspector rail, and mobile bottom bar.
 */
export function AppShell({
  header,
  sidebar,
  sidebarTitle = "Navigation",
  inspector,
  mobileNav,
  sidebarCollapsed = false,
  onSidebarCollapsedChange,
  mainId = "tabula-main-content",
  flush = false,
  className,
  contentClassName,
  children,
}: AppShellProps) {
  const messages = useTabulaMessages();
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const mobileTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const desktopToggleRef = React.useRef<HTMLButtonElement | null>(null);
  const sidebarRef = React.useRef<HTMLElement | null>(null);
  const drawerCloseRef = React.useRef<HTMLButtonElement | null>(null);
  const mainRef = React.useRef<HTMLElement | null>(null);
  const wasMobileDrawerOpenRef = React.useRef(false);
  const drawerTitleId = React.useId();
  const isDrawerOpen = Boolean(sidebar) && mobileDrawerOpen;

  // Wave K: If `sidebar` is removed while the mobile drawer is open, immediately close drawer state
  // so main/header/inspector/mobileNav are never left stuck `inert` and `aria-hidden`.
  React.useEffect(() => {
    if (!sidebar && mobileDrawerOpen) {
      setMobileDrawerOpen(false);
    }
  }, [sidebar, mobileDrawerOpen]);

  // Wave L P1-7: Close the mobile drawer whenever the viewport crosses the `lg` (1024px) desktop
  // breakpoint so the modal focus trap and `inert` backdrop never remain stuck on wide screens.
  React.useEffect(() => {
    if (!isDrawerOpen || typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mql = window.matchMedia("(min-width: 1024px)");
    const handleChange = (event: MediaQueryListEvent | MediaQueryList) => {
      if (event.matches) {
        setMobileDrawerOpen(false);
      }
    };
    if (mql.matches) {
      setMobileDrawerOpen(false);
      return undefined;
    }
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", handleChange);
      return () => mql.removeEventListener("change", handleChange);
    }
    mql.addListener(handleChange);
    return () => mql.removeListener(handleChange);
  }, [isDrawerOpen]);

  // Wave J & M: Manage mobile drawer focus entry, Escape dismissal, Tab focus trapping (yielding to active
  // portaled Radix overlays and filtering boundaries by real visibility & tabIndex >= 0), and focus restoration.
  React.useEffect(() => {
    if (isDrawerOpen) {
      wasMobileDrawerOpenRef.current = true;
      const focusTarget = drawerCloseRef.current ?? sidebarRef.current;
      focusTarget?.focus();

      const onKeyDown = (event: KeyboardEvent) => {
        const container = sidebarRef.current;
        if (!container) return;
        if (event.defaultPrevented || hasActivePortaledOverlay(container)) {
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setMobileDrawerOpen(false);
          return;
        }
        if (event.key !== "Tab") return;
        const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => isVisiblyTabbable(el, container),
        );
        if (focusables.length === 0) {
          event.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      };

      document.addEventListener("keydown", onKeyDown, false);
      return () => document.removeEventListener("keydown", onKeyDown, false);
    }

    if (wasMobileDrawerOpenRef.current) {
      wasMobileDrawerOpenRef.current = false;
      const isDesktop =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(min-width: 1024px)").matches;
      if (isDesktop) {
        (desktopToggleRef.current ?? mainRef.current)?.focus();
      } else {
        mobileTriggerRef.current?.focus();
      }
    }
    return undefined;
  }, [isDrawerOpen]);

  const desktopHidden = sidebarCollapsed && !isDrawerOpen;

  return (
    <div
      data-slot="app-shell"
      className={cn(
        "flex min-h-dvh w-full flex-col bg-background text-foreground",
        flush && "tb-shell--flush",
        className,
      )}
    >
      <a
        href={`#${mainId}`}
        data-slot="skip-link"
        tabIndex={isDrawerOpen ? -1 : undefined}
        aria-hidden={isDrawerOpen || undefined}
        onClick={() => {
          // Wave H: Programmatically focus <main tabIndex={-1}> so skip link moves keyboard focus in Safari & all browsers
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[var(--z-tooltip)] focus:rounded-[var(--radius-control)] focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground"
      >
        {messages.skipToContent}
      </a>

      {header || sidebar ? (
        <header
          data-slot="app-shell-header"
          aria-hidden={isDrawerOpen || undefined}
          inert={isDrawerOpen || undefined}
          className="sticky top-0 z-[var(--z-sticky)] flex min-h-[var(--layout-header-h)] shrink-0 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur-sm"
        >
          {sidebar ? (
            <>
              <IconButton
                ref={mobileTriggerRef}
                size="sm"
                ariaLabel={messages.toggleSidebar}
                aria-expanded={isDrawerOpen}
                className="lg:hidden"
                onClick={() => setMobileDrawerOpen(true)}
              >
                <Menu aria-hidden="true" />
              </IconButton>
              {onSidebarCollapsedChange ? (
                <IconButton
                  ref={desktopToggleRef}
                  size="sm"
                  ariaLabel={messages.toggleSidebar}
                  aria-expanded={!sidebarCollapsed}
                  className="hidden lg:inline-flex"
                  onClick={() => onSidebarCollapsedChange(!sidebarCollapsed)}
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="rtl:rotate-180" aria-hidden="true" />
                  ) : (
                    <PanelLeftClose className="rtl:rotate-180" aria-hidden="true" />
                  )}
                </IconButton>
              ) : null}
            </>
          ) : null}
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">{header}</div>
        </header>
      ) : null}

      {isDrawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-[var(--z-modal)] bg-black/40 lg:hidden"
        />
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* Wave H, I, J & K: Single persistent sidebar instance across desktop expand, desktop collapse (hidden + inert), and mobile modal drawer (role="dialog" + focus trap) — zero remount, zero state reset, zero duplicate DOM IDs */}
        {sidebar ? (
          <aside
            ref={sidebarRef}
            data-slot="app-shell-sidebar"
            role={isDrawerOpen ? "dialog" : undefined}
            aria-modal={isDrawerOpen ? true : undefined}
            aria-label={isDrawerOpen ? undefined : sidebarTitle}
            aria-labelledby={isDrawerOpen ? drawerTitleId : undefined}
            tabIndex={isDrawerOpen ? -1 : undefined}
            hidden={desktopHidden}
            aria-hidden={desktopHidden || undefined}
            inert={desktopHidden || undefined}
            className={cn(
              isDrawerOpen
                ? "fixed inset-y-0 start-0 z-[var(--z-modal)] flex w-72 max-w-[85vw] flex-col border-e border-border bg-background text-foreground shadow-[var(--shadow-modal)] focus:outline-none"
                : cn(
                    "hidden w-[var(--layout-sidebar-w)] shrink-0 flex-col border-e border-sidebar-border bg-sidebar text-sidebar-foreground",
                    !sidebarCollapsed && "lg:flex",
                  ),
            )}
          >
            {isDrawerOpen ? (
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <h2 id={drawerTitleId} className="m-0 text-sm font-semibold text-foreground">
                  {sidebarTitle}
                </h2>
                <IconButton
                  ref={drawerCloseRef}
                  size="sm"
                  ariaLabel={messages.close}
                  onClick={() => setMobileDrawerOpen(false)}
                >
                  <X aria-hidden="true" />
                </IconButton>
              </div>
            ) : null}
            <div className="tb-scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
              {sidebar}
            </div>
          </aside>
        ) : null}

        <main
          ref={mainRef}
          id={mainId}
          tabIndex={-1}
          data-slot="app-shell-main"
          aria-hidden={isDrawerOpen || undefined}
          inert={isDrawerOpen || undefined}
          className={cn(
            "flex min-w-0 flex-1 flex-col focus:outline-none",
            flush ? "min-h-0 overflow-hidden" : "p-4 sm:p-6",
            contentClassName,
          )}
        >
          {children}
        </main>

        {inspector ? (
          <aside
            data-slot="app-shell-inspector"
            aria-hidden={isDrawerOpen || undefined}
            inert={isDrawerOpen || undefined}
            className="hidden w-72 shrink-0 flex-col border-s border-border bg-surface-subtle xl:flex"
          >
            <div className="tb-scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
              {inspector}
            </div>
          </aside>
        ) : null}
      </div>

      {mobileNav ? (
        <div
          data-slot="app-shell-mobile-nav"
          aria-hidden={isDrawerOpen || undefined}
          inert={isDrawerOpen || undefined}
          className="sticky bottom-0 z-[var(--z-sticky)] border-t border-border bg-background lg:hidden"
        >
          {mobileNav}
        </div>
      ) : null}
    </div>
  );
}
