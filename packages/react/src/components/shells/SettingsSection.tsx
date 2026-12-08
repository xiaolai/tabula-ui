import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { Surface } from "../ui/surface.tsx";

export interface SettingsSectionProps {
  id?: string;
  title: string;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  layout?: "split" | "stacked";
  tone?: "default" | "danger";
  className?: string;
  children: React.ReactNode;
}

/**
 * Accessible settings section grouping title/description metadata alongside framed form controls.
 */
export function SettingsSection({
  id,
  title,
  description,
  badge,
  actions,
  footer,
  layout = "split",
  tone = "default",
  className,
  children,
}: SettingsSectionProps) {
  const autoHeadingId = React.useId();
  const headingId = id ? `${id}-heading` : autoHeadingId;

  return (
    <section
      id={id}
      data-slot="settings-section"
      data-tone={tone}
      aria-labelledby={headingId}
      className={cn(
        "grid w-full min-w-0 gap-4",
        layout === "split" ? "grid-cols-1 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-8" : "grid-cols-1",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5 text-start">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            id={headingId}
            className={cn(
              "tb-heading m-0 text-base font-semibold tracking-[var(--tracking-tight)]",
              tone === "danger" ? "text-danger-fg" : "text-foreground",
            )}
          >
            {title}
          </h2>
          {badge}
        </div>
        {description ? <p className="m-0 text-sm text-muted-foreground">{description}</p> : null}
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      <Surface
        tone="card"
        radius="surface"
        className={cn(
          "flex min-w-0 flex-col overflow-hidden shadow-[var(--shadow-card)]",
          tone === "danger" && "border-destructive/40",
        )}
      >
        <div className="flex min-w-0 flex-col gap-4 p-5">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface-subtle/60 px-5 py-3">
            {footer}
          </div>
        ) : null}
      </Surface>
    </section>
  );
}
