import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

export interface MobileBottomNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badgeDot?: boolean;
}

export interface MobileBottomNavProps {
  items: readonly MobileBottomNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function MobileBottomNav({
  items,
  activeId,
  onSelect,
  ariaLabel = "Mobile navigation",
  className,
}: MobileBottomNavProps) {
  return (
    <nav
      data-slot="mobile-bottom-nav"
      aria-label={ariaLabel}
      className={cn(
        "tb-safe-bottom grid min-h-[var(--layout-mobile-tabbar-h)] gap-1 border-t border-sidebar-border bg-sidebar px-2 pt-1.5",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            data-slot="mobile-nav-item"
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => onSelect(item.id)}
            className={cn(
              "tb-touch-target relative inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-transparent px-3 text-xs font-medium transition-[background-color,color,transform] duration-150 tb-press [&_svg]:size-4",
              isActive
                ? "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]"
                : "text-muted-foreground hover:bg-[var(--btn-ghost-hover)] hover:text-foreground",
            )}
          >
            <span className="relative inline-flex">
              {item.icon}
              {item.badgeDot ? (
                <span
                  aria-hidden="true"
                  className="absolute -end-1 -top-0.5 size-1.5 rounded-full bg-primary"
                />
              ) : null}
            </span>
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
