import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-[var(--radius-surface)] border border-dashed border-border bg-surface-subtle/40 px-6 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <div
          className="flex size-11 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground [&_svg]:size-5"
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : null}
      <div className="flex max-w-sm flex-col gap-1">
        <h3 className="m-0 text-sm font-semibold text-foreground">{title}</h3>
        {description ? <p className="m-0 text-xs leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {primaryAction || secondaryAction ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {primaryAction}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}
