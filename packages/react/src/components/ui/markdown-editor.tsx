import * as React from "react";
import {
  Bold,
  Code,
  Columns2,
  Eye,
  FileCode2,
  GitBranch,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  PenLine,
  Quote,
  Table2,
} from "lucide-react";
import { composeRefs } from "../../lib/compose-refs.ts";
import { cn } from "../../lib/utils.ts";
import { MarkdownView } from "../MarkdownView.tsx";
import { IconButton } from "./icon-button.tsx";
import { SegmentedControl } from "./segmented-control.tsx";

export type MarkdownEditorMode = "write" | "split" | "preview";

export interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  mode?: MarkdownEditorMode;
  defaultMode?: MarkdownEditorMode;
  onModeChange?: (mode: MarkdownEditorMode) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const CJK_WORD_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/g;

/** Counts words accurately across Latin AND CJK text via Intl.Segmenter with regex fallback. */
export function countMarkdownWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  try {
    const SegmenterCtor = (
      Intl as typeof Intl & {
        Segmenter?: new (
          locale?: string,
          opts?: { granularity: "word" },
        ) => { segment(input: string): Iterable<{ isWordLike?: boolean }> };
      }
    ).Segmenter;
    if (SegmenterCtor) {
      const seg = new SegmenterCtor(undefined, { granularity: "word" });
      let count = 0;
      for (const part of seg.segment(trimmed)) {
        if (part.isWordLike) count += 1;
      }
      return count;
    }
  } catch {
    // Fallback below
  }
  const cjkMatches = trimmed.match(CJK_WORD_RE);
  const latinWords = trimmed
    .replace(CJK_WORD_RE, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (cjkMatches?.length ?? 0) + latinWords.length;
}

export const MarkdownEditor = React.forwardRef<HTMLDivElement, MarkdownEditorProps>(
  (
    {
      value,
      onChange,
      mode: controlledMode,
      defaultMode = "split",
      onModeChange,
      placeholder = "Write Markdown — supports GFM tables, code fences, and Mermaid diagrams...",
      ariaLabel = "Markdown editor",
      className,
    },
    ref,
  ) => {
    const [uncontrolledMode, setUncontrolledMode] = React.useState<MarkdownEditorMode>(defaultMode);
    const [isNarrow, setIsNarrow] = React.useState(false);
    const shellRef = React.useRef<HTMLDivElement | null>(null);
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);

    const mode = controlledMode ?? uncontrolledMode;
    const setMode = React.useCallback(
      (next: MarkdownEditorMode) => {
        if (controlledMode === undefined) setUncontrolledMode(next);
        onModeChange?.(next);
      },
      [controlledMode, onModeChange],
    );

    const setShellRefs = React.useMemo(() => composeRefs(shellRef, ref), [ref]);

    React.useEffect(() => {
      const node = shellRef.current;
      if (node && typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width ?? 0;
          if (width > 0) setIsNarrow(width < 580);
        });
        ro.observe(node);
        return () => ro.disconnect();
      }
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
      const mq = window.matchMedia("(max-width: 767px)");
      const sync = () => setIsNarrow(mq.matches);
      sync();
      mq.addEventListener?.("change", sync);
      return () => mq.removeEventListener?.("change", sync);
    }, []);

  const effectiveMode: MarkdownEditorMode = isNarrow && mode === "split" ? "write" : mode;

  const applyEdit = React.useCallback(
    (
      prefix: string,
      suffix = "",
      placeholderText = "text",
      linePrefix = false,
    ) => {
      const el = textareaRef.current;
      const start = el ? el.selectionStart : value.length;
      const end = el ? el.selectionEnd : value.length;
      const scrollTop = el ? el.scrollTop : 0;
      const selected = value.slice(start, end) || placeholderText;

      const insertion = linePrefix
        ? selected
            .split("\n")
            .map((line) => `${prefix}${line}`)
            .join("\n")
        : `${prefix}${selected}${suffix}`;

      const next = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
      onChange(next);

      const selStart = start + prefix.length;
      const selEnd = selStart + selected.length;
      requestAnimationFrame(() => {
        if (!textareaRef.current) return;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(selStart, selEnd);
        textareaRef.current.scrollTop = scrollTop;
      });
    },
    [value, onChange],
  );

  const insertSnippet = React.useCallback(
    (snippet: string) => {
      const el = textareaRef.current;
      const start = el ? el.selectionStart : value.length;
      const end = el ? el.selectionEnd : value.length;
      const scrollTop = el ? el.scrollTop : 0;
      const pad = start > 0 && value[start - 1] !== "\n" ? "\n\n" : "";
      const next = `${value.slice(0, start)}${pad}${snippet}${value.slice(end)}`;
      onChange(next);
      const cursor = start + pad.length + snippet.length;
      requestAnimationFrame(() => {
        if (!textareaRef.current) return;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(cursor, cursor);
        textareaRef.current.scrollTop = scrollTop;
      });
    },
    [value, onChange],
  );

  const handleKeyDown = (ev: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((ev.metaKey || ev.ctrlKey) && !ev.shiftKey && !ev.altKey) {
      const k = ev.key.toLowerCase();
      if (k === "b") {
        ev.preventDefault();
        applyEdit("**", "**", "bold text");
      } else if (k === "i") {
        ev.preventDefault();
        applyEdit("*", "*", "italic text");
      }
    }
  };

  const words = countMarkdownWords(value);
  const chars = value.length;

  const modeOptions = isNarrow
    ? [
        { value: "write" as const, label: "Write", icon: <PenLine aria-hidden="true" /> },
        { value: "preview" as const, label: "Preview", icon: <Eye aria-hidden="true" /> },
      ]
    : [
        { value: "write" as const, label: "Write", icon: <PenLine aria-hidden="true" /> },
        { value: "split" as const, label: "Split", icon: <Columns2 aria-hidden="true" /> },
        { value: "preview" as const, label: "Preview", icon: <Eye aria-hidden="true" /> },
      ];

  return (
    <div
      ref={setShellRefs}
      className={cn(
        "tb-editor-shell flex min-w-0 w-full flex-col overflow-hidden rounded-[var(--radius-surface)] border border-field bg-card text-card-foreground transition-[border-color]",
        className,
      )}
      data-testid="markdown-editor"
      data-mode={effectiveMode}
    >
      {/* Toolbar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3 py-2">
        <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Markdown formatting">
          <IconButton
            size="sm"
            ariaLabel="Bold (Cmd+B)"
            tooltip="Bold (⌘B)"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("**", "**", "bold")}
          >
            <Bold aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Italic (Cmd+I)"
            tooltip="Italic (⌘I)"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("*", "*", "italic")}
          >
            <Italic aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Heading"
            tooltip="Heading"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("## ", "", "Section heading", true)}
          >
            <Heading2 aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Blockquote"
            tooltip="Blockquote"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("> ", "", "Quoted note", true)}
          >
            <Quote aria-hidden="true" />
          </IconButton>

          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

          <IconButton
            size="sm"
            ariaLabel="Inline code"
            tooltip="Inline code"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("`", "`", "code")}
          >
            <Code aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Code block"
            tooltip="Code block"
            disabled={effectiveMode === "preview"}
            onClick={() => insertSnippet("```ts\nconst ok = true;\n```")}
          >
            <FileCode2 aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Bullet list"
            tooltip="Bullet list"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("- ", "", "List item", true)}
          >
            <List aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Ordered list"
            tooltip="Ordered list"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("1. ", "", "First step", true)}
          >
            <ListOrdered aria-hidden="true" />
          </IconButton>

          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

          <IconButton
            size="sm"
            ariaLabel="Insert link"
            tooltip="Link"
            disabled={effectiveMode === "preview"}
            onClick={() => applyEdit("[", "](https://example.com)", "Documentation")}
          >
            <Link2 aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Insert table"
            tooltip="Table"
            disabled={effectiveMode === "preview"}
            onClick={() =>
              insertSnippet("| Token | Role |\n| --- | --- |\n| `--background` | Washi canvas |")
            }
          >
            <Table2 aria-hidden="true" />
          </IconButton>
          <IconButton
            size="sm"
            ariaLabel="Insert Mermaid diagram"
            tooltip="Mermaid snippet"
            disabled={effectiveMode === "preview"}
            onClick={() => insertSnippet("```mermaid\nflowchart LR\n  Draft --> Review --> Ship\n```")}
          >
            <GitBranch aria-hidden="true" />
          </IconButton>
        </div>

        <SegmentedControl
          size="sm"
          ariaLabel="Editor view mode"
          value={effectiveMode}
          onValueChange={(next) => setMode(next)}
          options={modeOptions}
        />
      </div>

      {/* Editor Body */}
      <div
        className={cn(
          "grid min-h-60 min-w-0",
          effectiveMode === "split" ? "md:grid-cols-2 md:divide-x md:divide-border" : "grid-cols-1",
        )}
      >
        {effectiveMode !== "preview" ? (
          <textarea
            ref={textareaRef}
            data-slot="textarea-inner"
            value={value}
            onChange={(ev) => onChange(ev.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label={ariaLabel}
            spellCheck
            className="tb-scroll-thin min-h-60 w-full min-w-0 resize-y border-0 bg-card p-4 font-mono text-compact leading-relaxed text-foreground placeholder:text-muted-foreground"
          />
        ) : null}

        {effectiveMode !== "write" ? (
          <div
            className="tb-scroll-thin min-h-60 min-w-0 overflow-auto bg-background/50 p-4"
            data-testid="markdown-editor-preview"
          >
            {value.trim().length > 0 ? (
              <MarkdownView source={value} />
            ) : (
              <p className="m-0 text-xs text-muted-foreground">Nothing to preview yet.</p>
            )}
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle px-3.5 py-1.5 text-micro text-muted-foreground">
        <span>⌘B bold · ⌘I italic · GFM &amp; Mermaid supported</span>
        <span className="font-mono tb-tabular">
          {words} {words === 1 ? "word" : "words"} · {chars} chars
        </span>
      </div>
    </div>
  );
  },
);
MarkdownEditor.displayName = "MarkdownEditor";
