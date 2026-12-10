import * as React from "react";
import { CheckCircle2, ChevronDown, CircleDashed, Loader2, Terminal, XCircle } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { safeJsonPreview, stripBidiOverrides, truncateLines } from "../../lib/sanitize.ts";
import { Badge } from "../ui/badge.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { StatusDot } from "../ui/status-dot.tsx";
import { Surface } from "../ui/surface.tsx";

export type ToolStatus =
  | "running"
  | "done"
  | "failed"
  | "canceled"
  | "pending"
  | "input-streaming"
  | "input-available"
  | "output-available"
  | "output-error";
export type ToolTone = "default" | "terminal" | "flat";

function normalizeToolStatus(status: ToolStatus): "running" | "done" | "failed" | "pending" {
  if (status === "done" || status === "output-available") return "done";
  if (status === "failed" || status === "canceled" || status === "output-error") return "failed";
  if (status === "running" || status === "input-streaming") return "running";
  return "pending";
}

const ToolToneContext = React.createContext<ToolTone>("default");

export function Tool({
  defaultOpen = false,
  tone = "default",
  className,
  children,
}: {
  defaultOpen?: boolean;
  tone?: ToolTone;
  className?: string;
  children: React.ReactNode;
}) {
  const isTerminal = tone === "terminal";
  const isFlat = tone === "flat";
  return (
    <ToolToneContext.Provider value={tone}>
      {isFlat ? (
        <Collapsible
          defaultOpen={defaultOpen}
          data-tone={tone}
          className={cn("w-full border-t border-border-subtle first:border-t-0", className)}
        >
          {children}
        </Collapsible>
      ) : (
        <Surface
          tone={isTerminal ? "card" : "elevated"}
          data-tone={tone}
          className={cn(
            "w-full overflow-hidden",
            isTerminal
              ? "border-terminal-rule bg-terminal-surface text-terminal-fg"
              : "text-foreground",
            className,
          )}
        >
          <Collapsible defaultOpen={defaultOpen}>{children}</Collapsible>
        </Surface>
      )}
    </ToolToneContext.Provider>
  );
}

export function ToolHeader({
  name,
  status,
  summary,
}: {
  name: string;
  status: ToolStatus;
  summary?: string;
}) {
  const tone = React.useContext(ToolToneContext);
  const isTerminal = tone === "terminal";
  const isFlat = tone === "flat";
  const norm = normalizeToolStatus(status);
  const safeName = stripBidiOverrides(name);
  const safeSummary = summary ? stripBidiOverrides(summary) : undefined;

  if (isFlat) {
    const dotTone =
      norm === "done"
        ? "ready"
        : norm === "failed"
          ? "error"
          : norm === "running"
            ? "starting"
            : "stopped";

    return (
      <CollapsibleTrigger className="flex h-8 w-full cursor-pointer items-center justify-between gap-2 text-start text-xs text-foreground transition-colors hover:text-foreground/80">
        <span className="flex min-w-0 items-center gap-2">
          <span className="tb-bidi-plaintext font-mono text-compact font-medium text-foreground">
            {safeName}
          </span>
          {safeSummary ? (
            <span className="tb-bidi-plaintext truncate text-muted-foreground">{safeSummary}</span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <StatusDot
            tone={dotTone}
            label={status}
            className={norm === "failed" ? "text-destructive" : "text-muted-foreground"}
          />
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </span>
      </CollapsibleTrigger>
    );
  }

  const badgeVariant =
    norm === "done"
      ? "ok"
      : norm === "failed"
        ? "destructive"
        : norm === "running"
          ? "warn"
          : "secondary";

  const terminalStatusColor =
    norm === "done"
      ? "text-terminal-ok"
      : norm === "failed"
        ? "text-terminal-fail"
        : norm === "running"
          ? "text-terminal-run"
          : "text-terminal-idle";

  return (
    <CollapsibleTrigger
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-start text-xs transition-colors",
        isTerminal
          ? "text-terminal-fg hover:bg-terminal-hover"
          : "text-foreground hover:bg-muted/60",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Terminal
          className={cn("size-3.5 shrink-0", isTerminal ? "text-terminal-cyan" : "text-muted-foreground")}
          aria-hidden="true"
        />
        <span className={cn("tb-bidi-plaintext font-mono font-medium", isTerminal ? "text-terminal-fg" : "text-foreground")}>
          {safeName}
        </span>
        {safeSummary ? (
          <span className={cn("tb-bidi-plaintext truncate", isTerminal ? "text-terminal-muted" : "text-muted-foreground")}>
            {safeSummary}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {isTerminal ? (
          <Badge
            variant="outline"
            className={cn(
              "border-terminal-rule bg-terminal-ink font-medium",
              terminalStatusColor,
            )}
          >
            {norm === "done" ? (
              <CheckCircle2 className="size-3" aria-hidden="true" />
            ) : norm === "running" ? (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            ) : norm === "failed" ? (
              <XCircle className="size-3" aria-hidden="true" />
            ) : (
              <CircleDashed className="size-3" aria-hidden="true" />
            )}
            <span>{status}</span>
          </Badge>
        ) : (
          <Badge variant={badgeVariant}>
            {norm === "done" ? (
              <CheckCircle2 className="size-3" aria-hidden="true" />
            ) : norm === "running" ? (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            ) : norm === "failed" ? (
              <XCircle className="size-3" aria-hidden="true" />
            ) : (
              <CircleDashed className="size-3" aria-hidden="true" />
            )}
            <span>{status}</span>
          </Badge>
        )}
        <ChevronDown
          className={cn("size-3.5", isTerminal ? "text-terminal-muted" : "text-muted-foreground")}
          aria-hidden="true"
        />
      </span>
    </CollapsibleTrigger>
  );
}

export function ToolContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const tone = React.useContext(ToolToneContext);
  const isTerminal = tone === "terminal";
  const isFlat = tone === "flat";
  return (
    <CollapsibleContent
      className={cn(
        isFlat
          ? "ms-2 border-s border-border py-1.5 ps-3.5"
          : cn("border-t p-3", isTerminal ? "border-terminal-rule" : "border-border"),
        className,
      )}
    >
      {children}
    </CollapsibleContent>
  );
}

export function ToolInput({ input }: { input: unknown }) {
  const tone = React.useContext(ToolToneContext);
  const isTerminal = tone === "terminal";
  const isFlat = tone === "flat";
  const serialized =
    typeof input === "string"
      ? truncateLines(stripBidiOverrides(input)).lines.join("\n")
      : safeJsonPreview(input).text;
  return (
    <div className="mb-2">
      <div
        className={cn(
          "mb-1 text-xs font-medium",
          isTerminal ? "text-terminal-muted" : "text-muted-foreground",
        )}
      >
        Parameters
      </div>
      <pre
        className={cn(
          "tb-bidi-plaintext m-0 overflow-x-auto whitespace-pre-wrap break-words rounded-[var(--radius-control)] p-2.5 font-mono text-code leading-normal",
          isTerminal
            ? "border border-terminal-rule bg-terminal-ink text-terminal-fg"
            : isFlat
              ? "bg-surface-code text-foreground"
              : "border border-border bg-surface-code text-foreground",
        )}
      >
        {serialized}
      </pre>
    </div>
  );
}

export function ToolOutput({ output, error }: { output?: string | null; error?: string | null }) {
  const tone = React.useContext(ToolToneContext);
  const isTerminal = tone === "terminal";
  const isFlat = tone === "flat";
  if (!output && !error) return null;
  const safeOutput = output ? truncateLines(stripBidiOverrides(output)).lines.join("\n") : null;
  const safeError = error ? stripBidiOverrides(error) : null;
  return (
    <div
      className={cn(
        "tb-bidi-plaintext rounded-[var(--radius-control)] p-3 font-mono text-code leading-normal",
        isTerminal
          ? "border border-terminal-rule bg-terminal-ink text-terminal-fg"
          : isFlat
            ? "bg-surface-code text-foreground"
            : "border border-border bg-surface-code text-foreground",
      )}
    >
      {safeOutput ? <pre className="tb-bidi-plaintext m-0 whitespace-pre-wrap break-words">{safeOutput}</pre> : null}
      {safeError ? (
        <div className={cn("mt-1", isTerminal ? "text-terminal-fail" : "text-destructive")}>
          {safeError}
        </div>
      ) : null}
    </div>
  );
}
