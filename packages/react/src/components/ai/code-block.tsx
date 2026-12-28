import { useEffect, useMemo, useRef, useState } from "react";
import { WrapText } from "lucide-react";
import { DEFAULT_MAX_LINES, stripBidiOverrides, truncateLines } from "../../lib/sanitize.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { CopyButton } from "../CopyButton.tsx";
import { Button } from "../ui/button.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  maxLines?: number;
}

export function CodeBlock({
  code,
  language = "text",
  filename,
  showLineNumbers = false,
  maxLines = DEFAULT_MAX_LINES,
}: CodeBlockProps) {
  const messages = useTabulaMessages();
  const [wrapped, setWrapped] = useState(false);

  // P1-15: Cap lines (default 2000) and strip bidi override characters
  const { lines, truncated, omittedCount } = useMemo(
    () => truncateLines(code, maxLines),
    [code, maxLines],
  );
  const safeCode = useMemo(() => lines.join("\n"), [lines]);

  return (
    <Surface
      tone="code"
      radius="control"
      data-slot="code-block"
      className="tb-bidi-plaintext my-2 min-w-0 max-w-full overflow-hidden"
    >
      <div
        data-slot="toolbar"
        className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle px-3 py-1.5 font-mono text-xs text-muted-foreground"
      >
        <span className="truncate">
          {filename
            ? `${stripBidiOverrides(filename)} · ${stripBidiOverrides(language)}`
            : stripBidiOverrides(language) || "text"}
        </span>
        <div className="tb-touch-row flex shrink-0 items-center gap-1">
          <IconButton
            size="sm"
            variant={wrapped ? "tonal" : "standard"}
            ariaLabel={wrapped ? "Disable line wrap" : "Wrap long lines"}
            tooltip={wrapped ? "Unwrap lines" : "Wrap lines"}
            pressed={wrapped}
            onClick={() => setWrapped((w) => !w)}
          >
            <WrapText aria-hidden="true" />
          </IconButton>
          <CopyButton
            value={safeCode}
            label={truncated ? "Copy displayed lines" : messages.copy}
            ariaLabel={truncated ? "Copy displayed lines" : messages.copy}
          />
        </div>
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={
          filename
            ? `Code (${stripBidiOverrides(filename)})`
            : `Code (${stripBidiOverrides(language) || "text"})`
        }
        data-slot="code-scroll"
        className={`tb-bidi-plaintext m-0 overflow-x-auto p-3.5 font-mono text-code leading-relaxed text-foreground ${
          wrapped ? "whitespace-pre-wrap break-words" : ""
        }`}
      >
        {showLineNumbers ? (
          <code className="grid grid-cols-[auto_1fr] gap-x-3">
            {lines.map((line, i) => (
              <span key={i} className="contents">
                <span className="select-none text-end text-muted-foreground tb-tabular">
                  {i + 1}
                </span>
                <span>{line || " "}</span>
              </span>
            ))}
          </code>
        ) : (
          <code>{safeCode}</code>
        )}
      </pre>
      {truncated ? (
        <div className="border-t border-border-subtle bg-surface-subtle px-3 py-1 font-mono text-micro text-muted-foreground">
          {messages.truncatedLines(omittedCount)}
        </div>
      ) : null}
    </Surface>
  );
}

/**
 * Keyboard-accessible inline code button (P1-15: removed tabIndex={-1}, strips bidi overrides).
 */
export function InlineCodeCopy({ code }: { code: string }) {
  const messages = useTabulaMessages();
  const safeCode = stripBidiOverrides(code);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const copySeqRef = useRef(0);

  useEffect(() => {
    copySeqRef.current += 1;
    setCopied(false);
    if (timerRef.current !== undefined) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, [safeCode]);

  useEffect(() => {
    return () => {
      copySeqRef.current += 1;
      if (timerRef.current !== undefined) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
    if (!clipboard || typeof clipboard.writeText !== "function") {
      return;
    }
    const seq = ++copySeqRef.current;
    try {
      await clipboard.writeText(safeCode);
      if (copySeqRef.current !== seq) return;
      setCopied(true);
      if (timerRef.current !== undefined) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (copySeqRef.current === seq) setCopied(false);
      }, 1800);
    } catch {
      // Do not leave `copied` stuck true if a subsequent clipboard write fails.
      if (copySeqRef.current === seq) {
        if (timerRef.current !== undefined) {
          clearTimeout(timerRef.current);
          timerRef.current = undefined;
        }
        setCopied(false);
      }
    }
  };

  return (
    <Button
      variant="ghost"
      className="tb-inline-code inline h-auto whitespace-normal rounded-[var(--radius-kbd)] px-[0.35em] py-[0.1em] text-start text-[length:var(--code-scale)] font-normal [overflow-wrap:anywhere]"
      onClick={() => void handleCopy()}
      title={copied ? messages.copied : `${messages.copy} ${safeCode}`}
      aria-label={copied ? `${messages.copied} ${safeCode}` : `${messages.copy} ${safeCode}`}
      data-copied={copied ? "true" : "false"}
    >
      {copied ? `${safeCode} ✓` : safeCode}
    </Button>
  );
}
