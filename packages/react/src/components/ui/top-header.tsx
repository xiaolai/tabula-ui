import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

export interface TopHeaderProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  scrolled?: boolean;
  sticky?: boolean;
  className?: string;
}

export function TopHeader({
  leading,
  title,
  subtitle,
  trailing,
  scrolled = false,
  sticky = true,
  className,
}: TopHeaderProps) {
  return (
    <header
      data-slot="top-header"
      className={cn(
        "z-[var(--z-sticky)] flex min-h-[var(--layout-header-h)] items-center justify-between gap-2 bg-background/95 px-3 backdrop-blur-sm transition-colors md:px-5",
        sticky && "sticky top-0",
        scrolled && "bg-background/90",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {leading}
        <div className="flex min-w-0 items-baseline gap-2">
          <div className="truncate text-sm font-semibold tracking-[var(--tracking-tight)] text-foreground">
            {title}
          </div>
          {subtitle ? (
            <div className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</div>
          ) : null}
        </div>
      </div>
      {trailing ? <div className="flex shrink-0 items-center gap-1.5">{trailing}</div> : null}
    </header>
  );
}
