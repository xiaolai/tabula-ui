import { cn } from "../../lib/utils.ts";
import { Button } from "../ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover.tsx";

export interface ContextUsageProps {
  usedTokens: number;
  maxTokens: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  costLabel?: string;
  className?: string;
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function Context({
  usedTokens,
  maxTokens,
  inputTokens,
  outputTokens,
  cachedTokens = 0,
  reasoningTokens = 0,
  costLabel,
  className,
}: ContextUsageProps) {
  const pct = maxTokens > 0 ? Math.min(100, Math.round((usedTokens / maxTokens) * 100)) : 0;
  const r = 7;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct / 100);
  const ringTone = pct >= 85 ? "stroke-destructive" : pct >= 65 ? "stroke-warn" : "stroke-primary";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "gap-2 px-3 text-xs font-medium",
            className,
          )}
          aria-label={`Context usage ${pct}% (${fmtTokens(usedTokens)} of ${fmtTokens(maxTokens)} tokens)`}
          data-testid="ai-context-trigger"
        >
          <svg className="size-4 -rotate-90" viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r={r} fill="none" className="stroke-muted" strokeWidth="2.2" />
            <circle
              cx="9"
              cy="9"
              r={r}
              fill="none"
              className={ringTone}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="font-mono text-micro tb-tabular">{pct}%</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <div className="flex items-baseline justify-between gap-2 pb-2">
          <span className="text-xs font-semibold text-foreground">Context Window</span>
          <span className="font-mono text-xs text-muted-foreground tb-tabular">
            {fmtTokens(usedTokens)} / {fmtTokens(maxTokens)}
          </span>
        </div>
        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <dl className="m-0 flex flex-col gap-1.5 text-xs">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Input</dt>
            <dd className="m-0 font-mono text-foreground tb-tabular">{fmtTokens(inputTokens)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Output</dt>
            <dd className="m-0 font-mono text-foreground tb-tabular">{fmtTokens(outputTokens)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Cached</dt>
            <dd className="m-0 font-mono text-ok tb-tabular">{fmtTokens(cachedTokens)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Reasoning</dt>
            <dd className="m-0 font-mono text-foreground tb-tabular">{fmtTokens(reasoningTokens)}</dd>
          </div>
        </dl>
        {costLabel ? (
          <div className="mt-2.5 flex justify-between border-t border-border pt-2 text-xs">
            <span className="text-muted-foreground">Est. Cost</span>
            <span className="font-mono font-medium text-foreground tb-tabular">{costLabel}</span>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
