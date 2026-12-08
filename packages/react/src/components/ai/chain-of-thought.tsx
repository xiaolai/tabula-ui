import type { ReactNode } from "react";
import { Brain, CheckCircle2, ChevronDown, CircleDashed, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Badge } from "../ui/badge.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export interface ChainOfThoughtStep {
  id: string;
  label: string;
  description?: string;
  status?: "complete" | "active" | "pending";
  icon?: ReactNode;
  badges?: readonly string[];
}

export interface ChainOfThoughtProps {
  title?: string;
  steps: readonly ChainOfThoughtStep[];
  defaultOpen?: boolean;
  className?: string;
}

export function ChainOfThought({
  title = "Chain of Thought",
  steps,
  defaultOpen = true,
  className,
}: ChainOfThoughtProps) {
  return (
    <Surface
      tone="card"
      className={cn("overflow-hidden text-card-foreground", className)}
      data-testid="ai-chain-of-thought"
    >
      <Collapsible defaultOpen={defaultOpen}>
      <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 bg-surface-subtle px-3.5 py-2.5 text-start text-xs font-medium text-foreground transition-colors hover:bg-muted">
        <span className="inline-flex items-center gap-2">
          <Brain className="size-3.5 text-primary" aria-hidden="true" />
          <span>{title}</span>
          <Badge variant="secondary">{steps.length} steps</Badge>
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border px-3.5 py-3">
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {steps.map((step, idx) => {
            const isLast = idx === steps.length - 1;
            const status = step.status ?? "complete";
            return (
              <li key={step.id} className="relative flex items-start gap-2.5">
                {!isLast ? (
                  <span
                    className="absolute -bottom-3 start-2 top-5 w-px bg-border"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-surface-subtle">
                  {step.icon ??
                    (status === "complete" ? (
                      <CheckCircle2 className="size-3.5 text-ok" aria-hidden="true" />
                    ) : status === "active" ? (
                      <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
                    ) : (
                      <CircleDashed className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    ))}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-compact font-medium text-foreground">{step.label}</span>
                  {step.description ? (
                    <span className="text-xs text-muted-foreground">{step.description}</span>
                  ) : null}
                  {step.badges && step.badges.length > 0 ? (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {step.badges.map((b) => (
                        <Badge key={b} variant="outline" className="font-mono text-micro">
                          {b}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </CollapsibleContent>
      </Collapsible>
    </Surface>
  );
}
