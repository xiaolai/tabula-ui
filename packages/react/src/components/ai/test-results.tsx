import { CheckCircle2, ChevronDown, MinusCircle, XCircle } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Badge } from "../ui/badge.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export interface TestCaseResult {
  id: string;
  name: string;
  status: "pass" | "fail" | "skip";
  durationMs: number;
  errorMessage?: string;
}

export interface TestResultsProps {
  suiteName: string;
  cases: readonly TestCaseResult[];
  defaultOpen?: boolean;
  className?: string;
}

export function TestResults({
  suiteName,
  cases,
  defaultOpen = true,
  className,
}: TestResultsProps) {
  const passed = cases.filter((c) => c.status === "pass").length;
  const failed = cases.filter((c) => c.status === "fail").length;
  const skipped = cases.filter((c) => c.status === "skip").length;
  const total = Math.max(1, cases.length);
  const totalMs = cases.reduce((acc, c) => acc + c.durationMs, 0);

  return (
    <Surface
      tone="card"
      className={cn("overflow-hidden text-card-foreground", className)}
      data-testid="ai-test-results"
    >
      <Collapsible defaultOpen={defaultOpen}>
      <CollapsibleTrigger className="flex w-full cursor-pointer flex-col gap-2 bg-surface-subtle px-3.5 py-2.5 text-start transition-colors hover:bg-muted">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-medium text-foreground">{suiteName}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="ok" className="shrink-0 whitespace-nowrap">{passed} passed</Badge>
            {failed > 0 ? <Badge variant="destructive" className="shrink-0 whitespace-nowrap">{failed} failed</Badge> : null}
            {skipped > 0 ? <Badge variant="secondary" className="shrink-0 whitespace-nowrap">{skipped} skipped</Badge> : null}
            <span className="font-mono text-micro text-muted-foreground tb-tabular">{totalMs}ms</span>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </div>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-ok" style={{ width: `${(passed / total) * 100}%` }} />
          <div className="h-full bg-destructive-fill" style={{ width: `${(failed / total) * 100}%` }} />
          <div className="h-full bg-muted-foreground/40" style={{ width: `${(skipped / total) * 100}%` }} />
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border">
        <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
          {cases.map((tc) => (
            <li key={tc.id} className="flex flex-col gap-1 px-3.5 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  {tc.status === "pass" ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-ok" aria-hidden="true" />
                  ) : tc.status === "fail" ? (
                    <XCircle className="size-3.5 shrink-0 text-destructive" aria-hidden="true" />
                  ) : (
                    <MinusCircle className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className="sr-only">
                    {tc.status === "pass" ? "Passed" : tc.status === "fail" ? "Failed" : "Skipped"}:
                  </span>
                  <span className="truncate text-foreground">{tc.name}</span>
                </span>
                <span className="shrink-0 font-mono text-micro text-muted-foreground tb-tabular">
                  {tc.durationMs}ms
                </span>
              </div>
              {tc.errorMessage ? (
                <pre className="tb-bidi-plaintext m-0 ms-5.5 overflow-x-auto rounded-[var(--radius-control)] bg-danger-soft px-2.5 py-1.5 font-mono text-micro text-destructive">
                  {tc.errorMessage}
                </pre>
              ) : null}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
      </Collapsible>
    </Surface>
  );
}
