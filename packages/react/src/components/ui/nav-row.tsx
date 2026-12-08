import * as React from "react";
import { cn } from "../../lib/utils.ts";

export interface NavRowProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  /** Optional explicit aria-current value; defaults to "page" when active and no custom role is set. */
  current?: React.AriaAttributes["aria-current"] | boolean;
  /** Alias for `current` matching standard ARIA naming (`ariaCurrent="page" | "step" | "location" | "true" | false`). */
  ariaCurrent?: React.AriaAttributes["aria-current"] | boolean;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  density?: "compact" | "comfortable";
}

export const NavRow = React.forwardRef<HTMLButtonElement, NavRowProps>(
  (
    {
      active = false,
      current,
      ariaCurrent,
      leading,
      trailing,
      density = "comfortable",
      className,
      type = "button",
      children,
      ...props
    },
    ref,
  ) => {
    const explicitCurrent = ariaCurrent !== undefined ? ariaCurrent : current;
    const resolvedCurrent: React.AriaAttributes["aria-current"] =
      explicitCurrent === false
        ? undefined
        : explicitCurrent === true
          ? "page"
          : explicitCurrent !== undefined
            ? explicitCurrent
            : active && !props.role
              ? "page"
              : undefined;

    return (
      <button
        {...props}
        ref={ref}
        type={type}
        data-slot="nav-row"
        data-active={active ? "true" : "false"}
        aria-current={props["aria-current"] ?? resolvedCurrent}
        className={cn(
          "tb-motion-interactive flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] text-start text-sm disabled:pointer-events-none disabled:opacity-45",
          density === "compact" ? "px-2 py-1.5 text-xs" : "px-3 py-2",
          active
            ? "bg-muted font-medium text-foreground"
            : "bg-transparent text-foreground hover:bg-muted/70",
          className,
        )}
      >
        {leading !== undefined || trailing !== undefined ? (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              {leading ? <span className="shrink-0">{leading}</span> : null}
              <span className="min-w-0 flex-1 truncate">{children}</span>
            </span>
            {trailing ? <span className="shrink-0">{trailing}</span> : null}
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);
NavRow.displayName = "NavRow";
