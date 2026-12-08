import * as React from "react";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Surface } from "../ui/surface.tsx";

export type PlanTone = "default" | "terminal" | "flat";

const PlanToneContext = React.createContext<PlanTone>("default");

export function Plan({
  title = "Plan",
  tone = "default",
  className,
  children,
}: {
  title?: string;
  tone?: PlanTone;
  className?: string;
  children: React.ReactNode;
}) {
  const isTerminal = tone === "terminal";
  const isFlat = tone === "flat";
  return (
    <PlanToneContext.Provider value={tone}>
      {isFlat ? (
        <section
          aria-label={title}
          data-tone={tone}
          className={cn("py-1 text-foreground", className)}
        >
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</div>
          <div className="flex flex-col gap-1.5">{children}</div>
        </section>
      ) : (
        <Surface
          tone="card"
          padding="sm"
          className={cn(
            isTerminal
              ? "border-terminal-rule bg-terminal-surface text-sm text-terminal-fg"
              : "text-sm text-card-foreground",
            className,
          )}
        >
          <section
            aria-label={title}
            data-tone={tone}
            className={isTerminal ? "text-terminal-fg" : undefined}
          >
            <div
              className={cn(
                "mb-1.5 text-xs font-medium",
                isTerminal ? "text-terminal-muted" : "text-muted-foreground",
              )}
            >
              {title}
            </div>
            <div className="flex flex-col gap-1.5">{children}</div>
          </section>
        </Surface>
      )}
    </PlanToneContext.Provider>
  );
}

export function PlanStep({
  step,
  status,
  tone: toneProp,
}: {
  step: string;
  status: "pending" | "in_progress" | "completed";
  tone?: PlanTone;
}) {
  const ctxTone = React.useContext(PlanToneContext);
  const effectiveTone = toneProp ?? ctxTone;
  const isTerminal = effectiveTone === "terminal";

  return (
    <div
      className={cn(
        "flex items-center gap-2 text-compact leading-5",
        isTerminal ? "text-terminal-fg" : "text-foreground",
      )}
    >
      {status === "completed" ? (
        <CheckCircle2
          className={cn("size-3.5 shrink-0", isTerminal ? "text-terminal-ok" : "text-status-ready")}
          aria-hidden="true"
        />
      ) : status === "in_progress" ? (
        <Loader2
          className={cn(
            "size-3.5 shrink-0 animate-spin",
            isTerminal ? "text-terminal-run" : "text-status-starting",
          )}
          aria-hidden="true"
        />
      ) : (
        <Circle
          className={cn("size-3.5 shrink-0", isTerminal ? "text-terminal-idle" : "text-muted-foreground")}
          aria-hidden="true"
        />
      )}
      <span
        className={
          status === "completed"
            ? isTerminal
              ? "text-terminal-muted"
              : "text-muted-foreground"
            : undefined
        }
      >
        {step}
      </span>
    </div>
  );
}
