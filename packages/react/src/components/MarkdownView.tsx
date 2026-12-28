import { Fragment, Suspense, useId, useMemo, type ComponentType, type ReactNode } from "react";
import { detectProseClass, detectScriptLang, type ProseVariant } from "../lib/fonts.ts";
import { isSafeLinkHref, stripBidiOverrides } from "../lib/sanitize.ts";
import { cn } from "../lib/utils.ts";
import { useTabula, type MermaidRendererProps } from "../provider/TabulaProvider.tsx";
import { CodeBlock, InlineCodeCopy } from "./ai/code-block.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { Checkbox } from "./ui/checkbox.tsx";
import { Surface } from "./ui/surface.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table.tsx";

/** Hard cap on Markdown source length before parsing (100 KB, P1-12). */
export const MAX_MARKDOWN_SOURCE_CHARS = 100_000;

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string }
  | { type: "bold"; value: string }
  | { type: "strike"; value: string }
  | { type: "italic"; value: string };

/**
 * Single-pass O(n) inline Markdown tokenizer (P1-12):
 * Zero backtracking regexes — guaranteed < 5ms on 100 KB adversarial inputs like
 * `"[".repeat(1e5)` or `"*a ".repeat(4e4)`.
 */
export function tokenizeInlineMarkdown(rawText: string, urlBase?: string): InlineToken[] {
  const text = stripBidiOverrides(rawText);
  const tokens: InlineToken[] = [];
  const len = text.length;
  let i = 0;
  let plainStart = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      tokens.push({ type: "text", value: text.slice(plainStart, end) });
    }
  };

  // Precompute next closing positions lazily by single monotonic pointers to guarantee O(n) worst case.
  let nextBacktick = -1;
  let nextDoubleStar = -1;
  let nextDoubleTilde = -1;
  let nextSingleStar = -1;
  let nextCloseBracket = -1;
  let nextOpenBracket = -1;
  let nextNewline = text.indexOf("\n");

  const getNextNewline = (pos: number): number => {
    if (nextNewline !== -1 && nextNewline <= pos) {
      nextNewline = text.indexOf("\n", pos + 1);
    }
    return nextNewline;
  };

  while (i < len) {
    const ch = text.charCodeAt(i);
    if (ch !== 96 && ch !== 91 && ch !== 104 && ch !== 42 && ch !== 126) {
      i += 1;
      continue;
    }

    // 1. Inline code: `...`
    if (ch === 96 /* ` */) {
      if (nextBacktick < len) {
        if (nextBacktick <= i) {
          nextBacktick = text.indexOf("`", i + 1);
          if (nextBacktick === -1) nextBacktick = len;
        }
        if (nextBacktick < len && nextBacktick > i + 1) {
          const nl = getNextNewline(i);
          if (nl === -1 || nl > nextBacktick) {
            flushPlain(i);
            tokens.push({ type: "code", value: text.slice(i + 1, nextBacktick) });
            i = nextBacktick + 1;
            plainStart = i;
            continue;
          }
        }
      }
      i += 1;
      continue;
    }

    // 2. Markdown link: [label](href) — strictly O(n) monotonic scan, zero quadratic rescan on rejected candidates
    if (ch === 91 /* [ */) {
      if (nextCloseBracket < len) {
        if (nextCloseBracket <= i) {
          nextCloseBracket = text.indexOf("]", i + 1);
          if (nextCloseBracket === -1) nextCloseBracket = len;
        }
        const nl = getNextNewline(i);
        if (
          nextCloseBracket < len &&
          nextCloseBracket > i + 1 &&
          (nl === -1 || nextCloseBracket < nl) &&
          text.charCodeAt(nextCloseBracket + 1) === 40 /* ( */
        ) {
          if (nextOpenBracket <= i) {
            nextOpenBracket = text.indexOf("[", i + 1);
            if (nextOpenBracket === -1) nextOpenBracket = len;
          }
          if (nextOpenBracket > nextCloseBracket) {
            // Scan forward from `(` for closing `)` on the same line without crossing whitespace, `[`, `]`, or `(`
            const hrefStart = nextCloseBracket + 2;
            const maxHrefEnd = Math.min(len, nl === -1 ? len : nl, hrefStart + 2048);
            let p = hrefStart;
            let closeParen = -1;
            let hitNestedOpen = false;
            while (p < maxHrefEnd) {
              const hc = text.charCodeAt(p);
              if (hc === 41 /* ) */) {
                closeParen = p;
                break;
              }
              if (hc <= 32 || hc === 91 /* [ */ || hc === 93 /* ] */ || hc === 40 /* ( */) {
                hitNestedOpen = hc === 91;
                break;
              }
              p += 1;
            }
            if (closeParen > hrefStart) {
              const label = text.slice(i + 1, nextCloseBracket);
              const rawHref = text.slice(hrefStart, closeParen);
              const safeHref = isSafeLinkHref(rawHref, urlBase);
              if (safeHref) {
                flushPlain(i);
                tokens.push({ type: "link", label, href: safeHref });
                i = closeParen + 1;
                plainStart = i;
                continue;
              }
              // Rejected link candidate: advance cleanly past closing `)` without quadratic rescan
              i = closeParen + 1;
              continue;
            }
            // Malformed `(href` without valid closing `)`: advance past `](` (or directly to nested `[`)
            i = hitNestedOpen ? p : nextCloseBracket + 2;
            continue;
          }
        }
      }
      i += 1;
      continue;
    }

    // 3. Bare http:// or https:// URL
    if (
      ch === 104 /* h */ &&
      (text.startsWith("https://", i) || text.startsWith("http://", i))
    ) {
      let end = i + 7;
      while (end < len) {
        const c = text.charCodeAt(end);
        // Stop at whitespace, `<`, `>`, `(`, `)`
        if (c <= 32 || c === 60 || c === 62 || c === 40 || c === 41) break;
        end += 1;
      }
      // Trim trailing punctuation like `.` or `,` or `;`
      while (end > i + 8 && /[.,;!?]/.test(text[end - 1] ?? "")) {
        end -= 1;
      }
      const rawUrl = text.slice(i, end);
      const safeHref = isSafeLinkHref(rawUrl, urlBase);
      if (safeHref) {
        flushPlain(i);
        // Strip embedded user:pass@ credentials from displayed autolink label as well as href
        let label = rawUrl;
        try {
          const parsedRaw = new URL(rawUrl);
          if (parsedRaw.username || parsedRaw.password) {
            label =
              !rawUrl.endsWith("/") && safeHref.endsWith("/") && parsedRaw.pathname === "/"
                ? safeHref.slice(0, -1)
                : safeHref;
          }
        } catch {
          label = safeHref;
        }
        tokens.push({ type: "link", label, href: safeHref });
        i = end;
        plainStart = i;
        continue;
      }
      i = end;
      continue;
    }

    // 4. Bold: **...**
    if (ch === 42 /* * */ && text.charCodeAt(i + 1) === 42) {
      if (nextDoubleStar < len) {
        if (nextDoubleStar <= i + 1) {
          nextDoubleStar = text.indexOf("**", i + 2);
          if (nextDoubleStar === -1) nextDoubleStar = len;
        }
        if (nextDoubleStar < len && nextDoubleStar > i + 2) {
          const nl = getNextNewline(i);
          if (nl === -1 || nl > nextDoubleStar) {
            flushPlain(i);
            tokens.push({ type: "bold", value: text.slice(i + 2, nextDoubleStar) });
            i = nextDoubleStar + 2;
            plainStart = i;
            continue;
          }
        }
      }
      i += 2;
      continue;
    }

    // 5. Strikethrough: ~~...~~
    if (ch === 126 /* ~ */ && text.charCodeAt(i + 1) === 126) {
      if (nextDoubleTilde < len) {
        if (nextDoubleTilde <= i + 1) {
          nextDoubleTilde = text.indexOf("~~", i + 2);
          if (nextDoubleTilde === -1) nextDoubleTilde = len;
        }
        if (nextDoubleTilde < len && nextDoubleTilde > i + 2) {
          const nl = getNextNewline(i);
          if (nl === -1 || nl > nextDoubleTilde) {
            flushPlain(i);
            tokens.push({ type: "strike", value: text.slice(i + 2, nextDoubleTilde) });
            i = nextDoubleTilde + 2;
            plainStart = i;
            continue;
          }
        }
      }
      i += 2;
      continue;
    }

    // 6. Italic: *...* (no leading/trailing whitespace inside)
    if (ch === 42 /* * */) {
      if (nextSingleStar < len) {
        const nextCh = text.charCodeAt(i + 1);
        if (nextCh > 32 && nextCh !== 42) {
          const nlPos = getNextNewline(i);
          const scanLimit = nlPos !== -1 ? nlPos : len;
          let p = i + 2 > nextSingleStar ? i + 2 : nextSingleStar;
          let found = -1;
          while (p < scanLimit) {
            const starPos = text.indexOf("*", p);
            if (starPos === -1 || starPos >= scanLimit) break;
            const prevCh = text.charCodeAt(starPos - 1);
            if (prevCh > 32 && prevCh !== 42) {
              found = starPos;
              nextSingleStar = starPos + 1;
              break;
            }
            p = starPos + 1;
          }
          if (found === -1) {
            nextSingleStar = scanLimit;
          } else if (found > i + 1) {
            flushPlain(i);
            tokens.push({ type: "italic", value: text.slice(i + 1, found) });
            i = found + 1;
            plainStart = i;
            continue;
          }
        }
      }
      i += 1;
      continue;
    }

    i += 1;
  }

  flushPlain(len);
  return tokens;
}

function renderInline(
  text: string,
  urlBase?: string,
  headingLinkMap?: ReadonlyMap<string, string>,
): ReactNode[] {
  const tokens = tokenizeInlineMarkdown(text, urlBase);
  return tokens.map((token, idx) => {
    switch (token.type) {
      case "code":
        return <InlineCodeCopy key={idx} code={token.value} />;
      case "link": {
        const isInPageFragment = token.href.startsWith("#");
        let resolvedHref = token.href;
        if (isInPageFragment && headingLinkMap && headingLinkMap.size > 0) {
          const rawFrag = token.href.slice(1);
          const mapped =
            headingLinkMap.get(rawFrag) ??
            headingLinkMap.get(rawFrag.toLowerCase());
          if (mapped) {
            resolvedHref = `#${mapped}`;
          }
        }
        return (
          <a
            key={idx}
            data-slot="markdown-link"
            href={resolvedHref}
            {...(isInPageFragment ? {} : { target: "_blank", rel: "noopener noreferrer" })}
            className="text-link-fg underline underline-offset-2 hover:text-link-hover-fg"
          >
            {token.label}
          </a>
        );
      }
      case "bold":
        return <strong key={idx}>{token.value}</strong>;
      case "strike":
        return <del key={idx}>{token.value}</del>;
      case "italic":
        return <em key={idx}>{token.value}</em>;
      case "text":
      default:
        return <Fragment key={idx}>{token.value}</Fragment>;
    }
  });
}

interface ListEntry {
  text: string;
  taskChecked?: boolean;
}

export const MAX_MARKDOWN_TABLE_COLS = 64;
export const MAX_MARKDOWN_TABLE_ROWS = 500;
export const MAX_MARKDOWN_TABLE_CELLS = 5_000;

export type MarkdownBlock =
  | { type: "code"; language: string; content: string; mermaidIndex?: number }
  | { type: "heading"; level: number; text: string }
  | { type: "ul"; items: ListEntry[] }
  | { type: "ol"; start: number; items: ListEntry[] }
  | { type: "table"; headers: string[]; rows: string[][]; truncated?: boolean }
  | { type: "quote"; lines: string[] }
  | { type: "paragraph"; text: string };

/** Splits a GFM pipe table row while respecting escaped `\|` and inline `` `code` ``, optionally bounded to `maxCols`. */
function splitTableRow(line: string, maxCols?: number): { cells: string[]; truncated: boolean } {
  const trimmed = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  const cells: string[] = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!;
    if (ch === "\\" && trimmed[i + 1] === "|") {
      cur += "|";
      i += 1;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      cur += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
      if (maxCols !== undefined && cells.length >= maxCols) {
        return { cells, truncated: true };
      }
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return { cells, truncated: false };
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const { cells } = splitTableRow(trimmed, MAX_MARKDOWN_TABLE_COLS + 1);
  return cells.length >= 1 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseListEntry(raw: string): ListEntry {
  const taskMatch = /^\[( |x|X)\]\s+(.*)$/.exec(raw);
  if (taskMatch && taskMatch[1] !== undefined && taskMatch[2] !== undefined) {
    return { text: taskMatch[2], taskChecked: taskMatch[1].toLowerCase() === "x" };
  }
  return { text: raw };
}

function isBlockStart(lines: string[], idx: number): boolean {
  const line = lines[idx] ?? "";
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^(`{3,}|~{3,})/.test(trimmed)) return true;
  if (/^#{1,4}\s+/.test(line)) return true;
  if (/^\s*[-*+]\s+/.test(line)) return true;
  if (/^\s*\d+\.\s+/.test(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (
    trimmed.includes("|") &&
    idx + 1 < lines.length &&
    isTableSeparatorLine(lines[idx + 1] ?? "")
  ) {
    return true;
  }
  return false;
}

export function parseMarkdownBlocks(rawSource: string): {
  blocks: MarkdownBlock[];
  truncated: boolean;
} {
  const truncated = rawSource.length > MAX_MARKDOWN_SOURCE_CHARS;
  const capped = truncated ? rawSource.slice(0, MAX_MARKDOWN_SOURCE_CHARS) : rawSource;
  const lines = capped.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let mermaidCounter = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    // Fenced code block
    const fence = /^(`{3,}|~{3,})\s*([^\s`]*)/.exec(line.trim());
    if (fence && fence[1]) {
      const marker = fence[1];
      const language = (fence[2] ?? "").toLowerCase();
      const body: string[] = [];
      i += 1;
      while (i < lines.length) {
        const cur = lines[i] ?? "";
        if (
          cur.trim().startsWith(marker[0] ?? "`") &&
          cur.trim().length >= marker.length &&
          /^(`+|~+)$/.test(cur.trim())
        ) {
          i += 1;
          break;
        }
        body.push(cur);
        i += 1;
      }
      if (language === "mermaid") {
        blocks.push({
          type: "code",
          language,
          content: body.join("\n"),
          mermaidIndex: mermaidCounter,
        });
        mermaidCounter += 1;
      } else {
        blocks.push({ type: "code", language, content: body.join("\n") });
      }
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Heading
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading && heading[1] && heading[2]) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }

    // GFM Pipe Table (Wave L P0-1: enforce <= 64 cols, <= 500 rows, <= 5,000 cells to prevent 20M-cell DoS)
    if (line.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1] ?? "")) {
      const parsedHeader = splitTableRow(line, MAX_MARKDOWN_TABLE_COLS);
      const headers = parsedHeader.cells;
      let tableTruncated = parsedHeader.truncated;
      const colCount = Math.max(1, headers.length);
      const maxRowsForTable = Math.min(
        MAX_MARKDOWN_TABLE_ROWS,
        Math.floor(MAX_MARKDOWN_TABLE_CELLS / colCount),
      );
      i += 2;
      const rows: string[][] = [];
      while (
        i < lines.length &&
        (lines[i] ?? "").trim() !== "" &&
        (lines[i] ?? "").includes("|")
      ) {
        if (rows.length < maxRowsForTable) {
          const parsedRow = splitTableRow(lines[i] ?? "", colCount);
          rows.push(parsedRow.cells);
          if (parsedRow.truncated) tableTruncated = true;
        } else {
          tableTruncated = true;
        }
        i += 1;
      }
      blocks.push({
        type: "table",
        headers,
        rows,
        ...(tableTruncated ? { truncated: true } : {}),
      });
      continue;
    }

    // Unordered list (including GFM task list items)
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ListEntry[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i] ?? "")) {
        items.push(parseListEntry((lines[i] ?? "").replace(/^\s*[-*+]\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    const olStart = /^\s*(\d+)\.\s+/.exec(line);
    if (olStart && olStart[1]) {
      const start = Number.parseInt(olStart[1], 10) || 1;
      const items: ListEntry[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? "")) {
        items.push(parseListEntry((lines[i] ?? "").replace(/^\s*\d+\.\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ol", start, items });
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] ?? "")) {
        quoteLines.push((lines[i] ?? "").replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "quote", lines: quoteLines });
      continue;
    }

    // Paragraph
    const para: string[] = [line];
    i += 1;
    while (i < lines.length && !isBlockStart(lines, i)) {
      para.push(lines[i] ?? "");
      i += 1;
    }
    blocks.push({ type: "paragraph", text: para.join("\n") });
  }

  return { blocks, truncated };
}

export interface MarkdownViewProps {
  source: string;
  /** Optional Mermaid renderer (e.g. `MermaidDiagram` from `@tabula-ui/react/mermaid`); falls back to `TabulaProvider.mermaidRenderer` or `<CodeBlock language="mermaid">`. */
  mermaidRenderer?: ComponentType<MermaidRendererProps>;
  /** Optional per-block pre-rendered Mermaid SVGs keyed by 0-based mermaid fence index (P1-12). */
  mermaidSvgOverrides?: Readonly<Record<number, string>>;
  /** Optional base URL for resolving relative links; defaults to TabulaProvider.urlBase. */
  urlBase?: string;
  /** Optional prefix for rendered heading IDs (defaults to an instance-unique `md-<id>-` prefix). */
  idPrefix?: string;
  proseVariant?: ProseVariant;
  lang?: string;
  className?: string;
}

/**
 * Hardened Markdown renderer (P1-12, Wave C P1-1):
 * - 100 KB source cap + memoized parse
 * - Linear-time O(n) inline scanner (< 5ms on 100 KB adversarial inputs)
 * - SSRF-safe link validation blocking localhost, single-label, loopback, RFC1918, link-local, ULA
 * - Zero `mermaid` bundler edge in `@tabula-ui/react/ai` (opt-in `mermaidRenderer` prop or `TabulaProvider`)
 * - 100% logical RTL spacing & alignment
 */
/**
 * Linear-time O(n) inline markdown link stripper for heading slugification (Wave L P1-1).
 * Replaces `[label](url)` with `label` in a single forward scan with zero regex backtracking.
 */
function stripMarkdownLinksLinear(input: string): string {
  let out = "";
  let i = 0;
  const len = input.length;
  while (i < len) {
    if (input[i] === "[") {
      const closeBracket = input.indexOf("]", i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === "(") {
        const closeParen = input.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          out += input.slice(i + 1, closeBracket);
          i = closeParen + 1;
          continue;
        }
      }
    }
    out += input[i];
    i += 1;
  }
  return out;
}

function slugifyHeading(rawText: string): string {
  const bounded = stripBidiOverrides(rawText).slice(0, 256);
  const plain = stripMarkdownLinksLinear(bounded)
    .replace(/[`*_~]/g, "")
    .trim()
    .toLowerCase();
  const slug = plain
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}\p{M}._:-]/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function buildHeadingIds(
  blocks: readonly MarkdownBlock[],
  idPrefix: string,
): {
  byBlockIndex: Map<number, string>;
  bySlug: Map<string, string>;
} {
  const usedIds = new Set<string>();
  const nextSuffixByBase = new Map<string, number>();
  const byBlockIndex = new Map<number, string>();
  const bySlug = new Map<string, string>();
  blocks.forEach((block, idx) => {
    if (block.type !== "heading") return;
    const base = slugifyHeading(block.text);
    let candidate = base;
    if (usedIds.has(candidate)) {
      let suffix = nextSuffixByBase.get(base) ?? 2;
      while (usedIds.has(`${base}-${suffix}`)) {
        suffix += 1;
      }
      candidate = `${base}-${suffix}`;
      nextSuffixByBase.set(base, suffix + 1);
    } else {
      nextSuffixByBase.set(base, 2);
    }
    usedIds.add(candidate);
    const scopedId = `${idPrefix}${candidate}`;
    byBlockIndex.set(idx, scopedId);
    if (!bySlug.has(candidate)) {
      bySlug.set(candidate, scopedId);
    }
  });
  return { byBlockIndex, bySlug };
}

export function MarkdownView({
  source,
  mermaidRenderer,
  mermaidSvgOverrides,
  urlBase,
  idPrefix,
  proseVariant = "auto",
  lang,
  className,
}: MarkdownViewProps) {
  const tabula = useTabula();
  const effectiveUrlBase = urlBase ?? tabula.urlBase;
  const ResolvedMermaid = mermaidRenderer ?? tabula.mermaidRenderer;
  const rawInstanceId = useId();
  const resolvedIdPrefix = useMemo(() => {
    if (idPrefix !== undefined) {
      const clean = idPrefix.replace(/[^A-Za-z0-9_-]/g, "");
      return clean ? (clean.endsWith("-") ? clean : `${clean}-`) : "";
    }
    const safe = rawInstanceId.replace(/[^A-Za-z0-9_-]/g, "");
    return `md-${safe || "doc"}-`;
  }, [idPrefix, rawInstanceId]);

  const { blocks, headingIds, headingLinkMap, truncated, proseClass, resolvedLang } = useMemo(() => {
    const parsed = parseMarkdownBlocks(source);
    const sample = source.length > MAX_MARKDOWN_SOURCE_CHARS
      ? source.slice(0, MAX_MARKDOWN_SOURCE_CHARS)
      : source;
    const pClass =
      proseVariant === "auto"
        ? detectProseClass(sample)
        : proseVariant === "latin"
          ? "prose-latin"
          : proseVariant === "cjk"
            ? "prose-cjk"
            : "prose-mixed";
    const rLang = lang ?? detectScriptLang(sample) ?? undefined;
    const builtIds = buildHeadingIds(parsed.blocks, resolvedIdPrefix);
    return {
      blocks: parsed.blocks,
      headingIds: builtIds.byBlockIndex,
      headingLinkMap: builtIds.bySlug,
      truncated: parsed.truncated,
      proseClass: pClass,
      resolvedLang: rLang,
    };
  }, [source, proseVariant, lang, resolvedIdPrefix]);

  return (
    <div
      data-slot="markdown-view"
      lang={resolvedLang}
      className={cn("tb-prose min-w-0 flex flex-col gap-2.5", proseClass, className)}
    >
      {blocks.map((block, idx) => {
        if (block.type === "code") {
          if (block.language === "mermaid" && ResolvedMermaid) {
            const overrideSvg =
              block.mermaidIndex !== undefined
                ? mermaidSvgOverrides?.[block.mermaidIndex]
                : undefined;
            const fallbackNode = (
              <Surface
                tone="code"
                padding="sm"
                tabIndex={0}
                role="region"
                aria-label="Diagram source"
                data-slot="code-scroll"
                className="overflow-x-auto"
              >
                <pre className="tb-bidi-plaintext m-0 font-mono text-code text-muted-foreground">
                  {stripBidiOverrides(block.content)}
                </pre>
              </Surface>
            );
            return (
              <ErrorBoundary key={idx} fallback={fallbackNode}>
                <Suspense fallback={fallbackNode}>
                  <ResolvedMermaid
                    source={block.content}
                    {...(overrideSvg ? { preRenderedSvg: overrideSvg } : {})}
                  />
                </Suspense>
              </ErrorBoundary>
            );
          }
          return <CodeBlock key={idx} code={block.content} language={block.language || "code"} />;
        }
        if (block.type === "heading") {
          const content = renderInline(block.text, effectiveUrlBase, headingLinkMap);
          const headingId = headingIds.get(idx);
          if (block.level === 1) {
            return (
              <h2
                key={idx}
                id={headingId}
                className="tb-heading mt-6 first:mt-0 mb-0.5 text-[1.35em] leading-[1.18] tracking-[-0.025em] font-semibold"
              >
                {content}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3
                key={idx}
                id={headingId}
                className="tb-heading mt-5 first:mt-0 mb-0.5 text-[1.22em] leading-[1.2] tracking-[-0.018em] font-semibold"
              >
                {content}
              </h3>
            );
          }
          if (block.level === 3) {
            return (
              <h4
                key={idx}
                id={headingId}
                className="tb-heading mt-4 first:mt-0 mb-0 text-[1.12em] leading-[1.25] tracking-[-0.01em] font-medium"
              >
                {content}
              </h4>
            );
          }
          return (
            <h5
              key={idx}
              id={headingId}
              className="tb-heading mt-3.5 first:mt-0 mb-0 text-[1.04em] leading-[1.3] font-medium text-muted-foreground"
            >
              {content}
            </h5>
          );
        }
        if (block.type === "table") {
          return (
            <Surface key={idx} tone="card" radius="control" className="w-full max-w-full overflow-hidden">
              <Table className="text-compact">
                <TableHeader>
                  <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                    {block.headers.map((header, hIdx) => (
                      <TableHead key={hIdx} className="px-3 py-2 font-medium">
                        {renderInline(header, effectiveUrlBase, headingLinkMap)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="bg-card">
                  {block.rows.map((row, rIdx) => (
                    <TableRow key={rIdx}>
                      {block.headers.map((_, cIdx) => (
                        <TableCell key={cIdx} className="px-3 py-2 text-compact text-foreground tb-tabular">
                          {renderInline(row[cIdx] ?? "", effectiveUrlBase, headingLinkMap)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {block.truncated ? (
                <p
                  role="status"
                  data-testid="markdown-table-truncated"
                  className="m-0 border-t border-border bg-surface-subtle px-3 py-1.5 text-xs text-muted-foreground"
                >
                  Table preview truncated to display limits (max {MAX_MARKDOWN_TABLE_COLS} columns,{" "}
                  {MAX_MARKDOWN_TABLE_ROWS} rows, {MAX_MARKDOWN_TABLE_CELLS.toLocaleString("en-US")} cells).
                </p>
              ) : null}
            </Surface>
          );
        }
        if (block.type === "ul") {
          const hasTasks = block.items.some((item) => item.taskChecked !== undefined);
          return (
            <ul key={idx} className={cn("space-y-1", hasTasks ? "list-none ps-1" : "list-disc ps-5")}>
              {block.items.map((item, j) => (
                <li key={j} className={cn("text-pretty", item.taskChecked !== undefined && "flex items-start gap-2")}>
                  {item.taskChecked !== undefined ? (
                    <Checkbox
                      checked={item.taskChecked}
                      disabled
                      aria-label={item.text ? `${item.taskChecked ? "Completed" : "Incomplete"}: ${item.text}` : undefined}
                      className="mt-1 size-3.5 shrink-0"
                    />
                  ) : null}
                  <span>{renderInline(item.text, effectiveUrlBase, headingLinkMap)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={idx} start={block.start} className="list-decimal space-y-1 ps-5 tb-tabular">
              {block.items.map((item, j) => (
                <li key={j} className="text-pretty">{renderInline(item.text, effectiveUrlBase, headingLinkMap)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote
              key={idx}
              className="border-s-2 border-border ps-3 text-muted-foreground italic text-pretty"
            >
              {block.lines.map((line, j) => (
                <Fragment key={j}>
                  {j > 0 ? <br /> : null}
                  {renderInline(line, effectiveUrlBase, headingLinkMap)}
                </Fragment>
              ))}
            </blockquote>
          );
        }
        return (
          <p key={idx} className="m-0 text-pretty">
            {block.text.split("\n").map((line, j) => (
              <Fragment key={j}>
                {j > 0 ? <br /> : null}
                {renderInline(line, effectiveUrlBase, headingLinkMap)}
              </Fragment>
            ))}
          </p>
        );
      })}
      {truncated ? (
        <p className="m-0 text-xs text-muted-foreground" role="status">
          Content truncated at {MAX_MARKDOWN_SOURCE_CHARS.toLocaleString("en-US")} characters.
        </p>
      ) : null}
    </div>
  );
}
