import * as React from "react";
import { AlertOctagon, ChevronDown } from "lucide-react";
import { DEFAULT_MAX_LINES, stripBidiOverrides } from "../../lib/sanitize.ts";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { CopyButton } from "../CopyButton.tsx";
import { Button } from "../ui/button.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export interface StackFrame {
  id: string;
  fn: string;
  file: string;
  line: number;
  column?: number;
  internal?: boolean;
}

export interface StackTraceProps {
  errorType: string;
  message: string;
  frames: readonly StackFrame[];
  maxFrames?: number;
  showInternal?: boolean;
  defaultShowInternal?: boolean;
  onShowInternalChange?: (show: boolean) => void;
  defaultOpen?: boolean;
  className?: string;
}

export const StackTrace = React.forwardRef<HTMLDivElement, StackTraceProps>(
  (
    {
      errorType,
      message,
      frames,
      maxFrames = DEFAULT_MAX_LINES,
      showInternal: controlledShowInternal,
      defaultShowInternal = false,
      onShowInternalChange,
      defaultOpen = true,
      className,
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
    const [uncontrolledShowInternal, setUncontrolledShowInternal] =
      React.useState(defaultShowInternal);
    const showInternal = controlledShowInternal ?? uncontrolledShowInternal;
    const toggleShowInternal = () => {
      const next = !showInternal;
      if (controlledShowInternal === undefined) setUncontrolledShowInternal(next);
      onShowInternalChange?.(next);
    };

    const safeErrorType = stripBidiOverrides(errorType);
    const safeMessage = stripBidiOverrides(message);
    const safeMax = Math.max(1, Math.floor(maxFrames));
    const filteredFrames = showInternal ? frames : frames.filter(({ internal: isInt }) => !isInt);
    const visibleFrames = filteredFrames.slice(0, safeMax);
    const omittedCount = Math.max(0, filteredFrames.length - safeMax);
    const internalCount = frames.filter(({ internal: isInt }) => Boolean(isInt)).length;

    const rawTrace = `${safeErrorType}: ${safeMessage}\n${visibleFrames
      .map(
        (f) =>
          `    at ${stripBidiOverrides(f.fn)} (${stripBidiOverrides(f.file)}:${f.line}${f.column !== undefined ? `:${f.column}` : ""})`,
      )
      .join("\n")}`;
    const isSubsetTrace = omittedCount > 0 || (!showInternal && internalCount > 0);
    const copyLabel = isSubsetTrace ? "Copy displayed frames" : messages.copy;

    return (
      <Surface
        ref={ref}
        tone="card"
        data-slot="stack-trace"
        className={cn(
          "tb-bidi-plaintext overflow-hidden border-destructive/25 text-card-foreground",
          className,
        )}
        data-testid="ai-stack-trace"
      >
        <Collapsible defaultOpen={defaultOpen}>
          <div className="flex items-start justify-between gap-2 bg-danger-soft px-3.5 py-2.5">
            <CollapsibleTrigger className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-start">
              <AlertOctagon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-mono text-xs font-semibold text-destructive">
                  {safeErrorType}
                </span>
                <span className="text-xs text-foreground">{safeMessage}</span>
              </div>
              <ChevronDown className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </CollapsibleTrigger>
            <CopyButton value={rawTrace} label={copyLabel} ariaLabel={copyLabel} />
          </div>
          <CollapsibleContent className="border-t border-border p-3">
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-code">
              {visibleFrames.map((frame) => {
                const { internal: isInternalFrame } = frame;
                return (
                <li
                  key={frame.id}
                  className={cn(
                    "flex flex-wrap items-baseline justify-between gap-2 rounded-[var(--radius-control)] px-2 py-1",
                    isInternalFrame
                      ? "text-muted-foreground"
                      : "bg-surface-subtle text-foreground",
                  )}
                >
                  <span className="font-medium">{stripBidiOverrides(frame.fn)}</span>
                  <span className="text-micro text-muted-foreground tb-tabular">
                    {stripBidiOverrides(frame.file)}:{frame.line}
                    {frame.column !== undefined ? `:${frame.column}` : ""}
                  </span>
                </li>
                );
              })}
            </ol>
            {omittedCount > 0 ? (
              <p className="mt-2 mb-0 font-mono text-micro text-muted-foreground">
                {messages.truncatedLines(omittedCount)}
              </p>
            ) : null}
            {internalCount > 0 ? (
              <div className="pt-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-muted-foreground"
                  onClick={toggleShowInternal}
                >
                  {showInternal
                    ? "Hide internal frames"
                    : `Show ${internalCount} internal ${internalCount === 1 ? "frame" : "frames"}`}
                </Button>
              </div>
            ) : null}
          </CollapsibleContent>
        </Collapsible>
      </Surface>
    );
  },
);
StackTrace.displayName = "StackTrace";
