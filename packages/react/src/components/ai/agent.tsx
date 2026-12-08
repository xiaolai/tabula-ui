import { Bot, ChevronDown, Wrench } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Badge } from "../ui/badge.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { StatusDot, type StatusTone } from "../ui/status-dot.tsx";
import { Surface } from "../ui/surface.tsx";

export interface AgentCardProps {
  name: string;
  role: string;
  model: string;
  status: StatusTone;
  statusLabel?: string;
  tools?: readonly string[];
  instructions?: string;
  className?: string;
}

export function Agent({
  name,
  role,
  model,
  status,
  statusLabel,
  tools = [],
  instructions,
  className,
}: AgentCardProps) {
  return (
    <Surface
      tone="card"
      padding="md"
      className={cn(
        "flex min-w-0 flex-col gap-3 text-card-foreground shadow-[var(--shadow-card)]",
        className,
      )}
      data-testid="ai-agent"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]">
            <Bot className="size-4" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <strong className="truncate text-sm font-semibold text-foreground">{name}</strong>
              <Badge variant="tonal" className="shrink-0 whitespace-nowrap">{role}</Badge>
            </div>
            <span className="font-mono text-micro text-muted-foreground">{model}</span>
          </div>
        </div>
        <StatusDot tone={status} label={statusLabel ?? status} />
      </div>

      {tools.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Wrench className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          {tools.map((t) => (
            <Badge key={t} variant="outline" className="font-mono text-micro">
              {t}
            </Badge>
          ))}
        </div>
      ) : null}

      {instructions ? (
        <Surface tone="subtle" radius="control">
          <Collapsible>
            <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-start text-xs font-medium text-muted-foreground hover:text-foreground">
              <span>System Instructions</span>
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </CollapsibleTrigger>
            <CollapsibleContent className="border-t border-border-subtle px-3 py-2 text-xs text-foreground">
              {instructions}
            </CollapsibleContent>
          </Collapsible>
        </Surface>
      ) : null}
    </Surface>
  );
}

export const Subagent = Agent;
