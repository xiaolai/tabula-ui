import { useMemo } from "react";
import { Terminal as TerminalIcon, Trash2 } from "lucide-react";
import { DEFAULT_MAX_LINES, stripBidiOverrides } from "../../lib/sanitize.ts";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { CopyButton } from "../CopyButton.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface TerminalLine {
  id: string;
  text: string;
  tone?: "default" | "cyan" | "ok" | "warn" | "error" | "muted";
}

export interface TerminalProps {
  title?: string;
  lines: readonly TerminalLine[];
  maxLines?: number;
  streaming?: boolean;
  onClear?: () => void;
  className?: string;
}

const LINE_TONE_CLASS: Record<NonNullable<TerminalLine["tone"]>, string> = {
  default: "text-terminal-fg",
  cyan: "text-terminal-cyan",
  ok: "text-terminal-ok",
  warn: "text-terminal-run",
  error: "text-terminal-fail",
  muted: "text-terminal-muted",
};

export function Terminal({
  title = "Terminal",
  lines,
  maxLines = DEFAULT_MAX_LINES,
  streaming = false,
  onClear,
  className,
}: TerminalProps) {
  const messages = useTabulaMessages();
  const safeMax =
    typeof maxLines === "number" && Number.isFinite(maxLines)
      ? Math.max(1, Math.floor(maxLines))
      : DEFAULT_MAX_LINES;

  // P1-15: Cap rendered lines at maxLines (default 2000, keeping newest lines for live streams) and strip bidi overrides
  const { visibleLines, omittedCount, plain } = useMemo(() => {
    const sliced = (lines.length > safeMax ? lines.slice(-safeMax) : lines).map((line) => ({
      ...line,
      text: stripBidiOverrides(line.text),
    }));
    return {
      visibleLines: sliced,
      omittedCount: Math.max(0, lines.length - safeMax),
      plain: sliced.map((l) => l.text).join("\n"),
    };
  }, [lines, safeMax]);

  return (
    <Surface
      tone="card"
      data-slot="terminal"
      className={cn(
        "tb-bidi-plaintext overflow-hidden border-terminal-rule bg-terminal-ink text-terminal-fg shadow-[var(--shadow-card)]",
        className,
      )}
      data-testid="ai-terminal"
    >
      <div
        data-slot="toolbar"
        className="flex items-center justify-between gap-2 border-b border-terminal-rule bg-terminal-surface px-3 py-1.5"
      >
        <span className="inline-flex min-w-0 items-center gap-2 font-mono text-xs text-terminal-fg">
          <TerminalIcon className="size-3.5 shrink-0 text-terminal-cyan" aria-hidden="true" />
          <span className="truncate">{stripBidiOverrides(title)}</span>
          {streaming ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-terminal-ok">
              <span
                aria-hidden="true"
                data-status-dot="true"
                className="size-1.5 shrink-0 animate-pulse rounded-full bg-terminal-ok"
              />
              <span>streaming</span>
            </span>
          ) : null}
        </span>
        <div className="tb-touch-row flex shrink-0 items-center gap-1">
          <CopyButton
            value={plain}
            label={messages.copy}
            className="text-terminal-fg hover:bg-terminal-hover hover:text-terminal-fg"
          />
          {onClear ? (
            <IconButton
              size="sm"
              ariaLabel="Clear terminal output"
              tooltip="Clear"
              className="text-terminal-fg hover:bg-terminal-hover hover:text-terminal-fg"
              onClick={onClear}
            >
              <Trash2 aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={`${stripBidiOverrides(title) || "Terminal"} output`}
        data-slot="code-scroll"
        className="tb-scroll-thin tb-bidi-plaintext m-0 max-h-60 overflow-auto p-3.5 font-mono text-code leading-relaxed"
      >
        {visibleLines.length === 0 ? (
          <span className="text-terminal-muted">No output.</span>
        ) : (
          visibleLines.map((line) => (
            <div
              key={line.id}
              className={cn(
                "whitespace-pre-wrap break-words",
                Object.hasOwn(LINE_TONE_CLASS, line.tone ?? "default")
                  ? LINE_TONE_CLASS[line.tone ?? "default"]
                  : LINE_TONE_CLASS.default,
              )}
            >
              {line.text}
            </div>
          ))
        )}
        {omittedCount > 0 ? (
          <div className="mt-2 border-t border-terminal-rule pt-1.5 text-terminal-muted">
            {messages.truncatedLines(omittedCount)}
          </div>
        ) : null}
      </pre>
    </Surface>
  );
}
