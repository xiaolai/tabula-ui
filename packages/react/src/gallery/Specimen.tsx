import type { ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/utils.ts";
import { Badge } from "../components/ui/badge.tsx";
import { Button } from "../components/ui/button.tsx";
import { Surface } from "../components/ui/surface.tsx";
import { toast } from "../components/ui/toast.tsx";

export type SpecimenStatus = "Existing" | "Upgraded" | "New";

export interface ComponentSpecProps {
  id?: string;
  title: string;
  status: SpecimenStatus;
  description: string;
  importSnippet: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

const STATUS_VARIANT: Record<SpecimenStatus, "secondary" | "tonal" | "ok"> = {
  Existing: "secondary",
  Upgraded: "tonal",
  New: "ok",
};

export function ComponentSpec({
  id,
  title,
  status,
  description,
  importSnippet,
  actions,
  children,
  className,
}: ComponentSpecProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyImport = async () => {
    const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
    if (clipboard && typeof clipboard.writeText === "function") {
      try {
        await clipboard.writeText(importSnippet);
        setCopied(true);
        toast({
          title: "Copied import snippet",
          description: importSnippet,
          tone: "success",
          durationMs: 2200,
        });
        setTimeout(() => setCopied(false), 1800);
      } catch {
        // ignore clipboard restrictions
      }
    }
  };

  return (
    <Surface
      as="section"
      id={id}
      tone="card"
      radius="surface"
      className={cn(
        "min-w-0 max-w-full scroll-mt-16 p-5 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-sm font-semibold tracking-[var(--tracking-tight)] text-foreground">
              {title}
            </h3>
            <Badge variant={STATUS_VARIANT[status]}>{status}</Badge>
          </div>
          <p className="m-0 text-xs text-muted-foreground">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <Button
            variant="chip"
            size="sm"
            onClick={() => void handleCopyImport()}
            title={`Copy: ${importSnippet}`}
            className="h-7 max-w-full px-2.5 font-mono text-micro text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3 shrink-0 text-ok" aria-hidden="true" />
            ) : (
              <Copy className="size-3 shrink-0" aria-hidden="true" />
            )}
            <span className="sr-only">Copy {title} import: </span>
            <span className="max-w-56 truncate">{importSnippet}</span>
          </Button>
        </div>
      </div>

      {children}
    </Surface>
  );
}
