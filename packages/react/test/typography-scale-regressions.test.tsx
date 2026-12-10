import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TabulaProvider, cn } from "../src/index.ts";
import {
  CodeBlock,
  Commit,
  InlineCodeCopy,
  MarkdownView,
  Message,
  MessageContent,
  PromptInputTextarea,
  StackTrace,
  Terminal,
  Tool,
  ToolInput,
  ToolOutput,
} from "../src/ai.ts";

const REACT_ROOT = path.resolve(__dirname, "..");
const TOKENS_ROOT = path.resolve(REACT_ROOT, "../tokens");

function readDistCssIfPresent(): string | null {
  const distPath = path.join(REACT_ROOT, "dist/styles.css");
  return fs.existsSync(distPath) ? fs.readFileSync(distPath, "utf8") : null;
}

describe("Typography Scale, Cascade & Custom Property Hooks", () => {
  it("scales html root once via --tb-font-size-base * --tb-font-scale and keeps body at 1rem (no scale^2 double-scaling)", () => {
    const componentsCss = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    const distCss = readDistCssIfPresent();

    expect(componentsCss).toMatch(
      /html\s*\{\s*font-size:\s*calc\(var\(--tb-font-size-base,\s*1rem\)\s*\*\s*var\(--tb-font-scale,\s*1\)\);/
    );
    expect(componentsCss).toMatch(/body\s*\{\s*font-size:\s*1rem;\s*\}/);
    expect(componentsCss).not.toMatch(/html,\s*body\s*\{[^}]*font-size:/);

    if (distCss !== null) {
      expect(distCss).toContain(
        "html{font-size:calc(var(--tb-font-size-base,1rem) * var(--tb-font-scale,1))}"
      );
      expect(distCss).toContain("body{font-size:1rem}");
    }
  });

  it("compiles PromptInputTextarea and user MessageContent text-[length:var(--text-chat)] as font-size (never color)", () => {
    const distCss = readDistCssIfPresent();
    if (distCss !== null) {
      expect(distCss).toContain(".text-\\[length\\:var\\(--text-chat\\)\\]{font-size:var(--text-chat)}");
      expect(distCss).not.toContain("color:var(--text-chat)");
    }

    const { container } = render(
      <TabulaProvider>
        <PromptInputTextarea aria-label="Chat composer" />
        <Message from="user">
          <MessageContent from="user">Hello typography</MessageContent>
        </Message>
      </TabulaProvider>,
    );

    const textarea = screen.getByLabelText("Chat composer");
    const brokenColorUtility = ["text-[", "var(--text-chat)]"].join("");
    expect(textarea.className).toContain("text-[length:var(--text-chat)]");
    expect(textarea.className).not.toContain(brokenColorUtility);
    expect(textarea.className).not.toMatch(/\btext-sm\b/);

    const userBubble = container.querySelector('[data-from="user"] > div');
    expect(userBubble?.className).toContain("text-[length:var(--text-chat)]");
    expect(userBubble?.className).toContain("leading-[var(--leading-chat)]");
  });

  it("lets InlineCodeCopy and .tb-inline-code scale via var(--code-scale) instead of being locked to .text-compact", () => {
    const componentsCss = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    expect(componentsCss).toMatch(
      /@layer utilities\s*\{[\s\S]*?\.tb-inline-code,\s*\.tb-kbd-inline\s*\{[\s\S]*?font-size:\s*var\(--code-scale,\s*0\.9em\);/
    );

    const distCss = readDistCssIfPresent();
    if (distCss !== null) {
      const compactIdx = distCss.indexOf(".text-compact{");
      const lastInlineCodeIdx = distCss.lastIndexOf(
        ".tb-inline-code,.tb-kbd-inline{font-family:var(--tb-font-mono,var(--font-mono));font-size:var(--code-scale,.9em);line-height:1.15}"
      );

      expect(compactIdx).toBeGreaterThan(-1);
      expect(lastInlineCodeIdx).toBeGreaterThan(compactIdx);
      expect(distCss).toContain(".text-\\[length\\:var\\(--code-scale\\)\\]{font-size:var(--code-scale)}");
    }

    render(
      <TabulaProvider>
        <InlineCodeCopy code="pnpm test" />
      </TabulaProvider>,
    );

    const btn = screen.getByRole("button", { name: /pnpm test/i });
    expect(btn.className).toContain("tb-inline-code");
    expect(btn.className).toContain("text-[length:var(--code-scale)]");
    expect(btn.className).not.toMatch(/\btext-compact\b/);
  });

  it("locks .tb-thread-bar height to var(--layout-header-h) in both components and utilities layers", () => {
    const componentsCss = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    const distCss = readDistCssIfPresent();

    expect(componentsCss).toMatch(
      /\.tb-thread-bar\s*\{\s*display:\s*flex;\s*height:\s*var\(--layout-header-h\);\s*min-height:\s*var\(--layout-header-h\);/
    );
    expect(componentsCss).toMatch(
      /@layer utilities\s*\{[\s\S]*?\.tb-thread-bar\s*\{\s*height:\s*var\(--layout-header-h\);\s*min-height:\s*var\(--layout-header-h\);/
    );
    if (distCss !== null) {
      expect(distCss).toContain(".tb-thread-bar{height:var(--layout-header-h);min-height:var(--layout-header-h)}");
    }
  });

  it("renders proportional em Markdown headings (H1 > H2 > H3 > H4 > body), compact tables, and text-code across AI code surfaces", () => {
    const { container } = render(
      <TabulaProvider>
        <MarkdownView
          source={[
            "# Heading One",
            "## Heading Two",
            "### Heading Three",
            "#### Heading Four",
            "",
            "| Key | Val |",
            "| --- | --- |",
            "| A | B |",
          ].join("\n")}
        />
        <CodeBlock code="const x = 1;" language="ts" />
        <Tool defaultOpen>
          <ToolInput input={{ path: "README.md" }} />
          <ToolOutput output="ok" />
        </Tool>
        <Terminal lines={[{ id: "1", text: "ready" }]} />
        <StackTrace
          errorType="TypeError"
          message="boom"
          frames={[{ id: "f1", fn: "run", file: "index.ts", line: 10 }]}
        />
        <Commit
          sha="042bb7700000"
          message="test commit"
          author="vorenus"
          timestamp="now"
          defaultOpen
          files={[{ path: "src/index.ts", additions: 2, deletions: 1 }]}
        />
      </TabulaProvider>,
    );

    expect(screen.getByText("Heading One").className).toContain("text-[1.35em]");
    expect(screen.getByText("Heading Two").className).toContain("text-[1.22em]");
    expect(screen.getByText("Heading Three").className).toContain("text-[1.12em]");
    expect(screen.getByText("Heading Four").className).toContain("text-[1.04em]");

    const table = container.querySelector("table");
    expect(table?.className).toContain("text-compact");

    const codeBlockPre = container.querySelector('[data-slot="code-block"] pre');
    expect(codeBlockPre?.className).toContain("text-code");

    const terminalPre = container.querySelector('[data-slot="terminal"] pre');
    expect(terminalPre?.className).toContain("text-code");

    const stackList = container.querySelector('[data-slot="stack-trace"] ol');
    expect(stackList?.className).toContain("text-code");

    const commitList = container.querySelector('[data-testid="ai-commit"] ul');
    expect(commitList?.className).toContain("text-code");

    const toolPres = container.querySelectorAll("pre");
    expect(Array.from(toolPres).some((el) => el.className.includes("text-code"))).toBe(true);
  });

  it("exposes --tb-font-size-base, --text-chat (1rem), --text-code (0.875rem), --code-scale (0.9em), --font-sans, and --font-mono hooks", () => {
    const tokensCss = fs.readFileSync(path.join(TOKENS_ROOT, "dist/web/tokens.css"), "utf8");
    const themeCss = fs.readFileSync(path.join(REACT_ROOT, "src/styles/theme.css"), "utf8");

    expect(tokensCss).toContain("--text-chat: 1rem;");
    expect(tokensCss).toContain("--tb-text-code: 0.875rem;");
    expect(tokensCss).toContain("--text-code: var(--tb-text-code);");
    expect(tokensCss).toContain("--code-scale: 0.9em;");
    expect(tokensCss).toContain("--tb-font-size-base: 1rem;");
    expect(tokensCss).toContain("--font-sans: var(--tb-font-sans);");
    expect(tokensCss).toContain("--font-mono: var(--tb-font-mono);");

    expect(themeCss).toContain("--text-code: var(--tb-text-code);");
    expect(themeCss).toContain("--font-sans: var(--tb-font-sans);");
    expect(themeCss).toContain("--font-mono: var(--tb-font-mono);");

    expect(cn("text-xs text-foreground", "text-code")).toBe("text-foreground text-code");
  });
});
