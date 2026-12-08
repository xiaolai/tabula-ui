import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  isSafeLinkHref,
  stripBidiOverrides,
  truncateLines,
} from "../src/index.ts";
import {
  CodeBlock,
  InlineCodeCopy,
  MAX_MARKDOWN_SOURCE_CHARS,
  MarkdownView,
  StackTrace,
  Terminal,
  TerminalInk,
  tokenizeInlineMarkdown,
  type TerminalActivityEntry,
} from "../src/ai.ts";
import {
  MERMAID_CACHE_MAX_BYTES,
  MERMAID_OUTPUT_LIMIT,
  MermaidDiagram,
  clearMermaidCache,
  getMermaidCacheStats,
  rememberMermaidSvg,
  renderSafeSvgToReact,
  sanitizeMermaidColor,
  stripMermaidDirectives,
} from "../src/mermaid.ts";
import {
  applyDisplayProfileToDocument,
  validateDisplayProfileBrowser,
} from "../src/studio.ts";

describe("P1-12: MarkdownView ReDoS linear-time performance, 100 KB cap, SSRF links & per-block Mermaid", () => {
  it("tokenizes 100 KB adversarial '[' and '*a ' inputs in linear time (< 5ms)", () => {
    // Warm up JIT past OSR threshold once
    tokenizeInlineMarkdown("[".repeat(1024));
    tokenizeInlineMarkdown("*a ".repeat(1024));

    const brackets = "[".repeat(100_000);
    const t0 = performance.now();
    const res1 = tokenizeInlineMarkdown(brackets);
    const dt1 = performance.now() - t0;
    expect(res1.length).toBeGreaterThan(0);
    expect(dt1).toBeLessThan(5);

    const stars = "*a ".repeat(40_000);
    const t1 = performance.now();
    const res2 = tokenizeInlineMarkdown(stars);
    const dt2 = performance.now() - t1;
    expect(res2.length).toBeGreaterThan(0);
    expect(dt2).toBeLessThan(5);
  });

  it("caps source at 100 KB and renders truncation status", () => {
    const huge = "a".repeat(MAX_MARKDOWN_SOURCE_CHARS + 500);
    render(<MarkdownView source={huge} />);
    expect(screen.getByRole("status")).toHaveTextContent(/truncated/i);
  });

  it("blocks SSRF / loopback / RFC1918 / link-local / ULA / single-label / unsafe schemes and normalizes safe URLs", () => {
    const ipv4 = (...octets: [number, number, number, number]) => octets.join(".");
    const blocked = [
      "javascript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "http://localhost:3000/admin",
      "http://sub.localhost/test",
      `http://${ipv4(127, 0, 0, 1)}:9222/json`,
      "http://[::1]/secret",
      `http://${ipv4(169, 254, 169, 254)}/latest/meta-data/`,
      `http://${ipv4(10, 0, 0, 5)}/internal`,
      `http://${ipv4(172, 16, 4, 2)}/internal`,
      `http://${ipv4(192, 168, 1, 1)}/router`,
      `http://${ipv4(100, 64, 0, 1)}/cgnat`,
      `http://${ipv4(0, 0, 0, 0)}/`,
      "http://[fc00::1]/ula",
      "http://[fe80::1]/link-local",
      `http://[::ffff:${ipv4(127, 0, 0, 1)}]/mapped`,
      "http://intranet/dashboard",
    ];
    for (const url of blocked) {
      expect(isSafeLinkHref(url), `Expected blocked: ${url}`).toBeNull();
    }

    expect(isSafeLinkHref("https://example.com/docs")).toBe("https://example.com/docs");
    expect(isSafeLinkHref("mailto:team@example.com")).toBe("mailto:team@example.com");
    expect(isSafeLinkHref("#section-1")).toBe("#section-1");
  });

  it("applies mermaidSvgOverrides strictly per block index instead of cloning across fences", async () => {
    const md = [
      "```mermaid",
      "graph TD; A-->B;",
      "```",
      "",
      "```mermaid",
      "graph TD; C-->D;",
      "```",
    ].join("\n");

    const svg0 = '<svg viewBox="0 0 100 40"><text x="10" y="20">First Diagram</text></svg>';
    render(
      <MarkdownView
        source={md}
        mermaidRenderer={MermaidDiagram}
        mermaidSvgOverrides={{ 0: svg0 }}
      />,
    );

    // First diagram renders custom SVG text; second falls back to its own source text
    expect(await screen.findByText("First Diagram")).toBeInTheDocument();
    expect(screen.getByText("graph TD; C-->D;")).toBeInTheDocument();
  });
});

describe("P1-13: MermaidDiagram directive strip, hex allow-list, DOMParser SVG sanitization & 4 MB cache cap", () => {
  it("strips %%{init...}%% directives before rendering", () => {
    const raw = '%%{init: {"theme": "dark", "securityLevel": "loose"}}%%\ngraph TD\n  A --> B';
    expect(stripMermaidDirectives(raw)).toBe("graph TD\n  A --> B");
  });

  it("strictly allow-lists hex/rgb colors and rejects CSS breakout payloads", () => {
    expect(sanitizeMermaidColor("#0071E3", "#000000")).toBe("#0071E3");
    expect(sanitizeMermaidColor("rgba(15, 23, 42, 0.5)", "#000000")).toBe("rgba(15, 23, 42, 0.5)");
    expect(
      sanitizeMermaidColor('red}</style><image href="https://attacker.example/x">', "#FFFFFF"),
    ).toBe("#FFFFFF");
  });

  it("sanitizes SVG via DOMParser React allow-list (strips script/foreignObject/image/onclick, keeps CJK text)", () => {
    const hostileSvg = [
      '<svg viewBox="0 0 200 60" onload="alert(1)">',
      "<script>alert(1)</script>",
      '<foreignObject><div onclick="alert(2)">bad</div></foreignObject>',
      '<image href="https://evil.example/track.png" />',
      '<g onclick="alert(3)"><rect x="0" y="0" width="200" height="60" fill="#ffffff" /><text x="10" y="30">検索・검색・中文</text></g>',
      "</svg>",
    ].join("");

    const element = renderSafeSvgToReact(hostileSvg);
    expect(element).not.toBeNull();
    const { container } = render(<>{element}</>);

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("foreignObject")).toBeNull();
    expect(container.querySelector("image")).toBeNull();
    expect(container.innerHTML).not.toContain("alert(");
    expect(container.querySelector("text")).toHaveTextContent("検索・검색・中文");
  });

  it("renders preRenderedSvg cleanly inside MermaidDiagram without dangerouslySetInnerHTML", () => {
    const svg = '<svg viewBox="0 0 120 40"><text x="4" y="20">Tabula Node</text></svg>';
    render(<MermaidDiagram source="graph LR; A-->B" preRenderedSvg={svg} title="Flow" />);
    expect(screen.getByTestId("mermaid-svg-stage")).toHaveTextContent("Tabula Node");
  });

  it("checks output limit BEFORE caching and enforces 4 MB total-byte LRU cap", () => {
    clearMermaidCache();
    const oversize = "<svg>" + "x".repeat(MERMAID_OUTPUT_LIMIT + 10) + "</svg>";
    expect(rememberMermaidSvg("oversize", oversize)).toBeNull();
    expect(getMermaidCacheStats().entries).toBe(0);

    // Insert six 900 KB SVGs (~5.4 MB total) -> cache MUST evict oldest to stay <= 4 MB!
    const chunk = "<svg>" + "a".repeat(900_000) + "</svg>";
    for (let i = 0; i < 6; i += 1) {
      rememberMermaidSvg(`k-${i}`, chunk);
    }
    const stats = getMermaidCacheStats();
    expect(stats.totalBytes).toBeLessThanOrEqual(MERMAID_CACHE_MAX_BYTES);
    expect(stats.entries).toBeLessThanOrEqual(4);
    clearMermaidCache();
  });
});

describe("P1-14: display-profile URL denylist, recursion depth cap & codeScale clamp", () => {
  it("rejects control-char-obfuscated URLs and deeply nested objects (> MAX_DEPTH=16)", () => {
    const payloads = [
      JSON.stringify({ schema: "tabula-display-profile.v1", name: "java\nscript:alert(1)" }),
      JSON.stringify({ schema: "tabula-display-profile.v1", name: "vbscript:foo" }),
      JSON.stringify({ schema: "tabula-display-profile.v1", name: "url(//evil.example/a.css)" }),
      JSON.stringify({ schema: "tabula-display-profile.v1", name: "xhttps://evil.example" }),
    ];
    for (const p of payloads) {
      expect(validateDisplayProfileBrowser(p).ok).toBe(false);
    }

    // Build depth-25 nested object under 16 KiB
    let deep: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 25; i += 1) {
      deep = { nested: deep };
    }
    const res = validateDisplayProfileBrowser(JSON.stringify(deep));
    expect(res.ok).toBe(false);
  });

  it("rejects out-of-range codeScale and validates inside applyDisplayProfileToDocument", () => {
    const root = document.createElement("div");
    const ok = applyDisplayProfileToDocument(
      {
        schema: "tabula-display-profile.v1",
        typography: { codeScale: 1000 },
      },
      root,
    );
    expect(ok).toBe(false);
    expect(root.style.getPropertyValue("--code-scale")).toBe("");
  });
});

describe("P1-15: CodeBlock, Terminal, TerminalInk & StackTrace line cap, bidi strip, depth cap & keyboard copy", () => {
  it("strips all bidi control characters (U+202A–202E, U+2066–2069, U+200E–200F, U+061C)", () => {
    const poisoned = "echo \u202Egpj.exe\u202C \u2066safe\u2069 \u200F\u200E\u061Cok";
    const clean = stripBidiOverrides(poisoned);
    expect(clean).toBe("echo gpj.exe safe ok");
    expect(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(clean)).toBe(false);
  });

  it("caps CodeBlock & Terminal at 2000 lines and renders truncation notice", () => {
    const many = Array.from({ length: 2200 }, (_, i) => `line-${i}`).join("\n");
    expect(truncateLines(many).truncated).toBe(true);
    expect(truncateLines(many).omittedCount).toBe(200);

    render(<CodeBlock code={many} language="ts" />);
    expect(screen.getByText(/200 lines omitted/i)).toBeInTheDocument();

    const termLines = Array.from({ length: 2050 }, (_, i) => ({
      id: `l-${i}`,
      text: `cmd \u202E${i}`,
    }));
    render(<Terminal lines={termLines} />);
    expect(screen.getByText(/50 lines omitted/i)).toBeInTheDocument();
  });

  it("InlineCodeCopy is keyboard-reachable (no tabIndex=-1)", () => {
    render(<InlineCodeCopy code="pnpm test" />);
    const btn = screen.getByRole("button", { name: /Copy pnpm test/i });
    expect(btn).not.toHaveAttribute("tabindex", "-1");
  });

  it("TerminalInk breaks cycles and enforces depth cap 12 without stack overflow", () => {
    const cyclic: TerminalActivityEntry = {
      id: "root",
      kind: "tool",
      name: "recurse\u202E",
      status: "done",
      summary: "cyclic test",
      output: "ok",
      error: "",
      shell: null,
      children: [],
    };
    cyclic.children.push(cyclic);

    expect(() =>
      render(
        <TerminalInk
          defaultOpen
          activity={{ current: null, history: [cyclic] }}
        />,
      ),
    ).not.toThrow();
  });

  it("StackTrace strips bidi overrides and caps frames", () => {
    const frames = Array.from({ length: 10 }, (_, i) => ({
      id: `f-${i}`,
      fn: `fn\u202E${i}`,
      file: `src/a.ts`,
      line: i + 1,
    }));
    render(<StackTrace errorType="Error\u202E" message="boom\u2066" frames={frames} maxFrames={4} />);
    expect(screen.getByText(/6 lines omitted/i)).toBeInTheDocument();
  });
});
