import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { Breadcrumb, type BreadcrumbItem } from "../ui/breadcrumbs.tsx";

export interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  breadcrumbs?: readonly BreadcrumbItem[];
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
  bordered?: boolean;
  className?: string;
}

/**
 * Structured page header with optional breadcrumbs, title, badge, description, actions, and sub-navigation tabs.
 */
export function PageHeader({
  title,
  description,
  badge,
  breadcrumbs,
  actions,
  tabs,
  bordered = true,
  className,
}: PageHeaderProps) {
  return (
    <header
      data-slot="page-header"
      className={cn(
        "flex w-full min-w-0 flex-col gap-3",
        bordered && "border-b border-border pb-4",
        className,
      )}
    >
      {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumb items={breadcrumbs} /> : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1 text-start">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="tb-heading m-0 text-xl font-semibold tracking-[var(--tracking-tight)] text-foreground sm:text-2xl">
              {title}
            </h1>
            {badge}
          </div>
          {description ? (
            <p className="m-0 max-w-[65ch] [text-wrap:pretty] leading-relaxed text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>

        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      {tabs ? <div className="pt-1">{tabs}</div> : null}
    </header>
  );
}
