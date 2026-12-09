import { useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Square } from "lucide-react";
import { DEFAULT_MAX_LINES, stripBidiOverrides, truncateLines } from "../lib/sanitize.ts";
import { cn } from "../lib/utils.ts";
import { Plan, PlanStep } from "./ai/plan.tsx";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "./ai/reasoning.tsx";
import { Tool, ToolContent, ToolHeader, ToolOutput } from "./ai/tool.tsx";
import { Button } from "./ui/button.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible.tsx";

export const MAX_ACTIVITY_DEPTH = 12;

export interface TerminalPlanStep {
  step: string;
  status: "pending" | "in_progress" | "completed";
}

export interface TerminalPlan {
  steps: TerminalPlanStep[];
}

export interface TerminalShellResult {
  exit_code: number;
  stdout: string;
  stderr: string;
  stdout_truncated: boolean;
  stderr_truncated: boolean;
}

export interface TerminalActivityEntry {
  id: string;
  kind: "tool" | "subtask";
  name: string;
  status: "running" | "done" | "failed" | "canceled";
  summary: string;
  output: string;
  error: string;
  shell: TerminalShellResult | null;
  children: TerminalActivityEntry[];
}

export interface TerminalActivity {
  current: TerminalActivityEntry | null;
  history: TerminalActivityEntry[];
}

export interface TerminalInkProps {
  plan?: TerminalPlan | null;
  activity?: TerminalActivity | null;
  reasoning?: string | null;
  title?: string;
  active?: boolean;
  defaultOpen?: boolean;
  onStop?: () => void;
  stopping?: boolean;
  maxLines?: number;
}

function summarizeWorkbench(
  plan?: TerminalPlan | null,
  activity?: TerminalActivity | null,
  reasoning?: string | null,
): string {
  const parts: string[] = [];
  if (plan && plan.steps.length > 0) {
    const done = plan.steps.filter((s) => s.status === "completed").length;
    parts.push(`${done}/${plan.steps.length} steps`);
  }
  const toolCount = (activity?.history.length ?? 0) + (activity?.current ? 1 : 0);
  if (toolCount > 0) {
    parts.push(`${toolCount} ${toolCount === 1 ? "tool" : "tools"}`);
  }
  if (reasoning && reasoning.trim().length > 0 && parts.length === 0) {
    parts.push("reasoning");
  }
  return parts.join(" · ");
}

function formatEntryOutput(entry: TerminalActivityEntry, maxLines: number): string | null {
  let raw: string | null = null;
  if (entry.shell) {
    raw = [
      `exit=${entry.shell.exit_code}`,
      entry.shell.stdout || "",
      entry.shell.stderr ? `stderr: ${entry.shell.stderr}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  } else {
    raw = entry.output || null;
  }
  if (!raw) return null;
  const res = truncateLines(raw, maxLines);
  return res.truncated
    ? `${res.lines.join("\n")}\n… ${res.omittedCount} lines omitted`
    : res.lines.join("\n");
}

function ActivityToolItem({
  entry,
  depth,
  ancestors,
  maxLines,
}: {
  entry: TerminalActivityEntry;
  depth: number;
  ancestors: ReadonlySet<TerminalActivityEntry>;
  maxLines: number;
}) {
  // P1-15: Hard depth cap (12) + cycle guard
  if (depth > MAX_ACTIVITY_DEPTH || ancestors.has(entry)) {
    return null;
  }
  const nextAncestors = new Set(ancestors);
  nextAncestors.add(entry);

  const out = formatEntryOutput(entry, maxLines);
  const safeError = entry.error ? stripBidiOverrides(entry.error) : null;
  const children = Array.isArray(entry.children) ? entry.children : [];
  const hasChildren = children.length > 0 && depth < MAX_ACTIVITY_DEPTH;

  return (
    <Tool tone="flat" defaultOpen={entry.status === "running" || entry.status === "failed"}>
      <ToolHeader
        name={stripBidiOverrides(entry.name)}
        status={entry.status}
        summary={stripBidiOverrides(entry.summary)}
      />
      {out || safeError || hasChildren ? (
        <ToolContent>
          <ToolOutput output={out} error={safeError} />
          {hasChildren ? (
            <div className="mt-1.5 flex flex-col">
              {children.map((child, idx) => (
                <ActivityToolItem
                  key={child.id ?? `${depth}-${idx}`}
                  entry={child}
                  depth={depth + 1}
                  ancestors={nextAncestors}
                  maxLines={maxLines}
                />
              ))}
            </div>
          ) : null}
        </ToolContent>
      ) : null}
    </Tool>
  );
}

/**
 * Borderless same-polarity execution trace (zero nested cards).
 * Enforces activity recursion depth cap (12) + cycle guard + bidi stripping + logical RTL.
 */
export function TerminalInk({
  plan,
  activity,
  reasoning,
  title,
  active = false,
  defaultOpen = false,
  onStop,
  stopping = false,
  maxLines = DEFAULT_MAX_LINES,
}: TerminalInkProps) {
  const [expanded, setExpanded] = useState(defaultOpen);
  const hasContent = Boolean(
    (plan && plan.steps.length > 0) ||
      (activity && (activity.current || activity.history.length > 0)) ||
      (reasoning && reasoning.trim().length > 0),
  );

  if (!hasContent) return null;

  const heading = title ?? (active ? "Working" : "Worked");
  const summary = summarizeWorkbench(plan, activity, reasoning);
  const emptyAncestors = new Set<TerminalActivityEntry>();

  return (
    <Collapsible
      open={expanded}
      onOpenChange={setExpanded}
      data-slot="terminal-ink"
      data-workbench="same-polarity"
      className={cn(
        "tb-bidi-plaintext w-full text-foreground",
        expanded ? "rounded-[var(--radius-surface)] bg-surface-subtle p-3" : "",
      )}
    >
      <section aria-label={heading}>
        <div className="flex items-center justify-between gap-2">
          <CollapsibleTrigger
            className={cn(
              "flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-start text-xs text-muted-foreground transition-colors hover:text-foreground",
              !expanded && "-mx-2 rounded-[var(--radius-control)] px-2 hover:bg-surface-subtle",
            )}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              {active ? (
                <Loader2 className="size-3 shrink-0 animate-spin text-status-starting" aria-hidden="true" />
              ) : (
                <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-status-ready" />
              )}
              <span className="font-medium text-foreground">{heading}</span>
              {summary ? <span className="truncate text-muted-foreground">· {summary}</span> : null}
            </span>
            {expanded ? (
              <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
            )}
          </CollapsibleTrigger>
          {active && onStop ? (
            <Button
              size="icon"
              variant="ghost"
              className="size-8 shrink-0 rounded-full bg-muted text-[var(--btn-danger-fg)] hover:bg-accent hover:text-[var(--btn-danger-fg)] [&_svg]:size-3"
              disabled={stopping}
              aria-busy={stopping}
              aria-label={stopping ? "Stopping run" : "Stop run"}
              title={stopping ? "Stopping..." : "Stop run"}
              onClick={onStop}
            >
              <Square className="fill-current" strokeWidth={0} aria-hidden="true" />
              <span className="sr-only">{stopping ? "Stopping..." : "Stop run"}</span>
            </Button>
          ) : null}
        </div>

        <CollapsibleContent className="mt-1 flex flex-col gap-1 border-t border-border pt-2">
          {plan && plan.steps.length > 0 ? (
            <Plan title="Plan" tone="flat">
              {plan.steps.map((step, idx) => (
                <PlanStep
                  key={`${idx}-${step.step}`}
                  step={stripBidiOverrides(step.step)}
                  status={step.status}
                />
              ))}
            </Plan>
          ) : null}

          {activity && (activity.history.length > 0 || activity.current) ? (
            <div className="flex flex-col">
              {activity.history.map((entry) => (
                <ActivityToolItem
                  key={entry.id}
                  entry={entry}
                  depth={0}
                  ancestors={emptyAncestors}
                  maxLines={maxLines}
                />
              ))}
              {activity.current ? (
                <ActivityToolItem
                  entry={activity.current}
                  depth={0}
                  ancestors={emptyAncestors}
                  maxLines={maxLines}
                />
              ) : null}
            </div>
          ) : null}

          {reasoning && reasoning.trim() ? (
            <Reasoning tone="flat" defaultOpen={defaultOpen}>
              <ReasoningTrigger title="Reasoning" />
              <ReasoningContent>{stripBidiOverrides(reasoning)}</ReasoningContent>
            </Reasoning>
          ) : null}
        </CollapsibleContent>
      </section>
    </Collapsible>
  );
}
