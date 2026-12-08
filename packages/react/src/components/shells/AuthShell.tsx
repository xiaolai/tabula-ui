import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { Surface } from "../ui/surface.tsx";

export interface AuthShellProps {
  brand?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Centered authentication and onboarding shell with optional desktop showcase panel.
 */
export function AuthShell({
  brand,
  title,
  description,
  aside,
  footer,
  className,
  children,
}: AuthShellProps) {
  return (
    <div
      data-slot="auth-shell"
      className={cn(
        "grid min-h-dvh w-full bg-background text-foreground",
        aside ? "lg:grid-cols-2" : "place-items-center",
        className,
      )}
    >
      {aside ? (
        <aside
          data-slot="auth-shell-aside"
          className="hidden flex-col justify-between border-e border-border bg-surface-subtle p-10 lg:flex"
        >
          {aside}
        </aside>
      ) : null}

      <main className="flex w-full items-center justify-center p-6 sm:p-10">
        <div className="flex w-full max-w-md flex-col gap-6">
          {brand ? <div className="flex items-center justify-center sm:justify-start">{brand}</div> : null}

          <Surface
            tone="card"
            radius="surface"
            padding="lg"
            className="flex flex-col gap-5 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-col gap-1.5 text-start">
              <h1 className="tb-heading m-0 text-xl font-semibold tracking-[var(--tracking-tight)] text-foreground">
                {title}
              </h1>
              {description ? (
                <p className="m-0 text-sm text-muted-foreground">{description}</p>
              ) : null}
            </div>
            {children}
          </Surface>

          {footer ? (
            <div className="text-center text-xs text-muted-foreground">{footer}</div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
