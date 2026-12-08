import * as React from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Monitor,
  RotateCw,
  Smartphone,
  Tablet,
  Terminal,
} from "lucide-react";
import { stripBidiOverrides } from "../../lib/sanitize.ts";
import { cn } from "../../lib/utils.ts";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface WebPreviewLog {
  id: string;
  level: "info" | "warn" | "error";
  message: string;
}

export interface WebPreviewProps {
  url: string;
  title?: string;
  logs?: readonly WebPreviewLog[];
  children: React.ReactNode;
  className?: string;
}

const VIEWPORT_WIDTH: Record<"desktop" | "tablet" | "mobile", string> = {
  desktop: "w-full",
  tablet: "w-full max-w-[var(--layout-preview-tablet-w)]",
  mobile: "w-full max-w-[var(--layout-preview-mobile-w)]",
};

export function WebPreview({
  url,
  title = "Live Preview",
  logs = [],
  children,
  className,
}: WebPreviewProps) {
  const [viewport, setViewport] = React.useState<"desktop" | "tablet" | "mobile">("desktop");
  const [reloadCount, setReloadCount] = React.useState(0);

  return (
    <Surface
      tone="card"
      className={cn(
        "flex min-w-0 flex-col overflow-hidden text-card-foreground shadow-[var(--shadow-card)]",
        className,
      )}
      data-testid="ai-web-preview"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-2.5 py-2">
        <div className="flex items-center gap-0.5">
          <IconButton size="sm" ariaLabel="Navigate back" tooltip="Back" disabled>
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <IconButton size="sm" ariaLabel="Navigate forward" tooltip="Forward" disabled>
            <ChevronRight aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Reload preview"
            tooltip="Reload"
            onClick={() => setReloadCount((c) => c + 1)}
          >
            <RotateCw aria-hidden="true" />
          </IconButton>
        </div>

        <div className="flex min-w-0 flex-1 items-center rounded-full border border-border bg-card px-3 py-1 font-mono text-micro text-muted-foreground">
          <span className="tb-bidi-plaintext truncate">{stripBidiOverrides(url)}</span>
        </div>

        <div className="flex items-center gap-0.5" role="group" aria-label="Preview viewport">
          <IconButton
            size="sm"
            variant={viewport === "desktop" ? "tonal" : "standard"}
            className="hidden md:inline-flex"
            ariaLabel="Desktop"
            tooltip="Desktop viewport"
            aria-pressed={viewport === "desktop"}
            onClick={() => setViewport("desktop")}
          >
            <Monitor aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            variant={viewport === "tablet" ? "tonal" : "standard"}
            className="hidden md:inline-flex"
            ariaLabel="Tablet"
            tooltip="Tablet viewport"
            aria-pressed={viewport === "tablet"}
            onClick={() => setViewport("tablet")}
          >
            <Tablet aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            variant={viewport === "mobile" ? "tonal" : "standard"}
            ariaLabel="Mobile"
            tooltip="Mobile viewport"
            aria-pressed={viewport === "mobile"}
            onClick={() => setViewport("mobile")}
          >
            <Smartphone aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div className="flex justify-center bg-surface-code/60 p-4">
        <Surface
          key={reloadCount}
          tone="card"
          radius="control"
          padding="md"
          role="region"
          aria-label={stripBidiOverrides(title)}
          data-testid="responsive-preview-frame"
          data-viewport={viewport}
          className={cn(
            "min-w-0 bg-background shadow-[var(--shadow-card)] transition-[max-width] duration-200",
            VIEWPORT_WIDTH[viewport],
          )}
        >
          {children}
        </Surface>
      </div>

      {logs.length > 0 ? (
        <Collapsible className="border-t border-border bg-surface-subtle">
          <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 font-mono text-micro text-muted-foreground hover:text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="size-3.5" aria-hidden="true" />
              <span>Console ({logs.length})</span>
            </span>
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsibleContent className="border-t border-border bg-surface-code px-3 py-2 font-mono text-micro">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={cn(
                  "tb-bidi-plaintext py-0.5",
                  entry.level === "error"
                    ? "text-destructive"
                    : entry.level === "warn"
                      ? "text-warn"
                      : "text-muted-foreground",
                )}
              >
                [{entry.level}] {stripBidiOverrides(entry.message)}
              </div>
            ))}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </Surface>
  );
}
