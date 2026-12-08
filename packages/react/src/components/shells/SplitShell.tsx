import * as React from "react";
import { cn } from "../../lib/utils.ts";

export type SplitShellRatio = "1:1" | "1:2" | "2:1" | "sidebar";

export interface SplitShellProps {
  primary: React.ReactNode;
  secondary: React.ReactNode;
  aside?: React.ReactNode;
  ratio?: SplitShellRatio;
  primaryLabel?: string;
  secondaryLabel?: string;
  asideLabel?: string;
  bordered?: boolean;
  className?: string;
}

const RATIO_GRID_CLASSES: Record<SplitShellRatio, string> = {
  "1:1": "lg:grid-cols-2",
  "1:2": "lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]",
  "2:1": "lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]",
  sidebar: "lg:grid-cols-[var(--layout-sidebar-w)_minmax(0,1fr)]",
};

/**
 * Multi-pane split workspace shell with logical RTL dividers and responsive single-pane collapse.
 */
export function SplitShell({
  primary,
  secondary,
  aside,
  ratio = "1:2",
  primaryLabel,
  secondaryLabel,
  asideLabel,
  bordered = true,
  className,
}: SplitShellProps) {
  return (
    <div
      data-slot="split-shell"
      className={cn(
        "grid min-h-0 w-full grid-cols-1",
        aside ? "xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)_minmax(15rem,1fr)]" : RATIO_GRID_CLASSES[ratio],
        bordered && "overflow-hidden rounded-[var(--radius-surface)] border border-border bg-card",
        className,
      )}
    >
      <section
        data-slot="split-shell-primary"
        aria-label={primaryLabel}
        className={cn(
          "min-w-0",
          bordered && "border-b border-border lg:border-b-0 lg:border-e",
        )}
      >
        {primary}
      </section>
      <section
        data-slot="split-shell-secondary"
        aria-label={secondaryLabel}
        className="min-w-0"
      >
        {secondary}
      </section>
      {aside ? (
        <aside
          data-slot="split-shell-aside"
          aria-label={asideLabel}
          className={cn(
            "min-w-0",
            bordered && "border-t border-border xl:border-s xl:border-t-0",
          )}
        >
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
