import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  Badge,
  CardTitle,
  Dialog,
  DialogContent,
  DialogTitle,
  DropdownMenuShortcut,
  Label,
  PageHeader,
  SettingsSection,
  TabulaProvider,
  cn,
  getProseMetrics,
} from "../src/index.ts";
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
    expect(btn.className).toContain("whitespace-normal");
    expect(btn.className).toContain("[overflow-wrap:anywhere]");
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

  it("exposes Plan A display/heading/caps tokens, html/body leading-normal, .tb-heading kerning/wrap, and .tb-prose-full opt-out", () => {
    const tokensCss = fs.readFileSync(path.join(TOKENS_ROOT, "dist/web/tokens.css"), "utf8");
    const componentsCss = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    const distCss = readDistCssIfPresent();

    expect(tokensCss).toContain("--tb-tracking-display: -0.025em;");
    expect(tokensCss).toContain("--tb-leading-display: 1.15;");
    expect(tokensCss).toContain("--tb-leading-heading: 1.2;");
    expect(tokensCss).toContain("--tb-tracking-caps: 0.06em;");
    expect(tokensCss).toContain("--tracking-tight: -0.02em;");
    expect(tokensCss).toContain("--code-scale: 0.9em;");

    expect(componentsCss).toMatch(
      /html,\s*body\s*\{[\s\S]*?line-height:\s*var\(--leading-normal\);[\s\S]*?font-kerning:\s*normal;[\s\S]*?line-break:\s*strict;[\s\S]*?text-autospace:\s*normal;/
    );
    expect(componentsCss).toMatch(
      /\.tb-heading\s*\{[\s\S]*?text-wrap:\s*balance;[\s\S]*?line-break:\s*strict;[\s\S]*?font-kerning:\s*normal;[\s\S]*?overflow-wrap:\s*break-word;/
    );
    expect(componentsCss).toMatch(/\.tb-prose-full\s*\{\s*max-width:\s*100%;\s*\}/);

    if (distCss !== null) {
      expect(distCss).toContain(".tb-prose-full{max-width:100%}");
    }

    expect(getProseMetrics("en")).toEqual({ measureEm: 37, measure: "37em", lineHeight: 1.6 });
    expect(getProseMetrics("zh-CN")).toEqual({ measureEm: 36, measure: "36em", lineHeight: 1.8 });
  });

  it("MarkdownView omits max-w-full, uses flex-col gap-2.5 with heading proximity (mt > mb), text-pretty, and tb-tabular", () => {
    const { container } = render(
      <TabulaProvider>
        <MarkdownView
          source={[
            "# Heading One",
            "Intro paragraph text.",
            "",
            "## Heading Two",
            "Second section body.",
            "",
            "### Heading Three",
            "#### Heading Four",
            "",
            "> Quoted wisdom line.",
            "",
            "1. First ordered item",
            "2. Second ordered item",
            "",
            "| Metric | Value |",
            "| --- | --- |",
            "| Latency | 12.4 ms |",
          ].join("\n")}
        />
      </TabulaProvider>,
    );

    const root = container.querySelector('[data-slot="markdown-view"]');
    expect(root?.className).toContain("tb-prose");
    expect(root?.className).not.toContain("max-w-full");
    expect(root?.className).toContain("flex-col");
    expect(root?.className).toContain("gap-2.5");
    expect(root?.className).not.toContain("space-y-2.5");

    const h1 = screen.getByText("Heading One");
    const h2 = screen.getByText("Heading Two");
    const h3 = screen.getByText("Heading Three");
    const h4 = screen.getByText("Heading Four");
    expect(h1.className).toContain("mt-6");
    expect(h1.className).toContain("mb-0.5");
    expect(h1.className).toContain("leading-[1.18]");
    expect(h1.className).toContain("tracking-[-0.025em]");
    expect(h2.className).toContain("mt-5");
    expect(h2.className).toContain("mb-0.5");
    expect(h2.className).toContain("leading-[1.2]");
    expect(h2.className).toContain("tracking-[-0.018em]");
    expect(h3.className).toContain("mt-4");
    expect(h3.className).toContain("mb-0");
    expect(h4.className).toContain("mt-3.5");
    expect(h4.className).toContain("mb-0");

    const p = container.querySelector('[data-slot="markdown-view"] p');
    const quote = container.querySelector('[data-slot="markdown-view"] blockquote');
    const ol = container.querySelector('[data-slot="markdown-view"] ol');
    const li = container.querySelector('[data-slot="markdown-view"] li');
    const td = container.querySelector('[data-slot="markdown-view"] td');
    expect(p?.className).toContain("text-pretty");
    expect(quote?.className).toContain("text-pretty");
    expect(li?.className).toContain("text-pretty");
    expect(ol?.className).toContain("tb-tabular");
    expect(td?.className).toContain("tb-tabular");
  });

  it("avoids leading-none on CardTitle, DialogTitle, and Label and applies updated primitive typography", () => {
    const { container } = render(
      <TabulaProvider>
        <CardTitle>Card Heading gjpyq</CardTitle>
        <Label htmlFor="sample-input">Field Label gjpyq</Label>
        <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
        <Badge>v1.0.3</Badge>
        <PageHeader title="Page Title" description="Concise page description." />
        <SettingsSection title="Preferences" description="Adjust defaults.">
          <div>Body</div>
        </SettingsSection>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Dialog Heading gjpyq</DialogTitle>
          </DialogContent>
        </Dialog>
      </TabulaProvider>,
    );

    const cardTitle = screen.getByText("Card Heading gjpyq");
    expect(cardTitle.className).toContain("leading-snug");
    expect(cardTitle.className).toContain("tracking-[var(--tb-tracking-control)]");
    expect(cardTitle.className).not.toContain("leading-none");

    const label = screen.getByText("Field Label gjpyq");
    expect(label.className).toContain("leading-snug");
    expect(label.className).not.toContain("leading-none");

    const dialogTitle = screen.getByText("Dialog Heading gjpyq");
    expect(dialogTitle.className).toContain("leading-tight");
    expect(dialogTitle.className).toContain("tracking-[var(--tb-tracking-display)]");
    expect(dialogTitle.className).not.toContain("leading-none");

    const shortcut = container.querySelector('[data-slot="dropdown-menu-shortcut"]');
    expect(shortcut?.className).toContain("tracking-[var(--tracking-caps)]");

    const badge = container.querySelector('[data-slot="badge"]');
    expect(badge?.className).toContain("leading-tight");

    const pageHeaderDesc = screen.getByText("Concise page description.");
    expect(pageHeaderDesc.className).toContain("max-w-[65ch]");
    expect(pageHeaderDesc.className).toContain("[text-wrap:pretty]");
    expect(pageHeaderDesc.className).toContain("leading-relaxed");

    const settingsHeader = container.querySelector('[data-slot="settings-section"] > div');
    expect(settingsHeader?.className).toContain("gap-1");
    expect(settingsHeader?.className).not.toContain("gap-1.5");
    const settingsInner = container.querySelector('[data-slot="settings-section"] [data-slot="surface"] > div');
    expect(settingsInner?.className).toContain("gap-5");
  });

  it("applies fontSizePx, fontFamily, cjkTracking, and cjkLineHeight via applyTypographyToDocument", async () => {
    const { applyTypographyToDocument, resolveTypographyScale } = await import("../src/lib/typography.ts");
    const host = document.createElement("div");

    expect(resolveTypographyScale({ fontSizePx: 16 })).toBe(1);
    expect(resolveTypographyScale({ fontSizePx: 18 })).toBe(1.125);
    expect(resolveTypographyScale({ fontSizePx: 20 })).toBe(1.25);

    expect(
      applyTypographyToDocument(
        { fontSizePx: 18, fontFamily: "serif", cjkTracking: "relaxed", cjkLineHeight: "1.8" },
        host,
      ),
    ).toBe(true);
    expect(host.style.getPropertyValue("--tb-font-scale")).toBe("1.125");
    expect(host.style.getPropertyValue("--tb-font-sans")).toBe("var(--tb-font-serif)");
    expect(host.style.getPropertyValue("--font-sans")).toBe("var(--tb-font-serif)");
    expect(host.style.getPropertyValue("--tb-tracking-cjk")).toBe("0.04em");
    expect(host.style.getPropertyValue("--leading-normal")).toBe("1.8");
    expect(host.style.getPropertyValue("--tb-lh-cjk")).toBe("1.8");
    expect(host.style.getPropertyValue("--tb-lh-mixed")).toBe("1.8");
    expect(host.getAttribute("data-font-family")).toBe("serif");
    expect(host.getAttribute("data-cjk-tracking")).toBe("relaxed");

    // Crossing >= 1.5 sets data-single-pane and reducing back to 16px clears it
    applyTypographyToDocument({ fontSizePx: 24 }, host);
    expect(host.getAttribute("data-single-pane")).toBe("true");
    applyTypographyToDocument({ fontSizePx: 16 }, host);
    expect(host.getAttribute("data-single-pane")).toBeNull();

    // Explicit DisplayProfile layout.paneMode="single" survives typography updates
    const { applyDisplayProfileToDocument, DEFAULT_DISPLAY_PROFILE } = await import(
      "../src/lib/display-profile.ts"
    );
    expect(
      applyDisplayProfileToDocument(
        { schema: "tabula-display-profile.v1", layout: { paneMode: "single" } },
        host,
      ),
    ).toBe(true);
    expect(host.getAttribute("data-single-pane")).toBe("true");
    applyTypographyToDocument({ fontFamily: "serif" }, host);
    expect(host.getAttribute("data-single-pane")).toBe("true");
    applyTypographyToDocument({ fontSizePx: 24 }, host);
    applyTypographyToDocument({ fontSizePx: 16 }, host);
    expect(host.getAttribute("data-single-pane")).toBe("true");
    expect(applyDisplayProfileToDocument(DEFAULT_DISPLAY_PROFILE, host)).toBe(true);
    expect(host.getAttribute("data-single-pane")).toBeNull();

    // Switching back to sans + auto clears inline overrides cleanly
    applyTypographyToDocument(
      { fontSizePx: 16, fontFamily: "sans", cjkTracking: "normal", cjkLineHeight: "auto" },
      host,
    );
    expect(host.style.getPropertyValue("--tb-font-scale")).toBe("1");
    expect(host.style.getPropertyValue("--tb-font-sans")).toBe("");
    expect(host.style.getPropertyValue("--font-sans")).toBe("");
    expect(host.style.getPropertyValue("--tb-tracking-cjk")).toBe("0.02em");
    expect(host.style.getPropertyValue("--leading-normal")).toBe("");
    expect(host.style.getPropertyValue("--tb-lh-cjk")).toBe("");
    expect(host.style.getPropertyValue("--tb-lh-mixed")).toBe("");
    expect(host.getAttribute("data-font-family")).toBe("sans");
    expect(host.getAttribute("data-cjk-tracking")).toBe("normal");

    // DisplayProfile reset clears prior typography overrides cleanly
    expect(
      applyDisplayProfileToDocument(
        {
          schema: "tabula-display-profile.v1",
          typography: { fontFamily: "kai", cjkTracking: "wide", cjkLineHeight: "1.65" },
        },
        host,
      ),
    ).toBe(true);
    expect(host.getAttribute("data-font-family")).toBe("kai");
    expect(host.style.getPropertyValue("--tb-tracking-cjk")).toBe("0.06em");
    expect(host.style.getPropertyValue("--tb-lh-cjk")).toBe("1.65");
    expect(applyDisplayProfileToDocument(DEFAULT_DISPLAY_PROFILE, host)).toBe(true);
    expect(host.getAttribute("data-font-family")).toBeNull();
    expect(host.getAttribute("data-cjk-tracking")).toBeNull();
    expect(host.style.getPropertyValue("--tb-font-sans")).toBe("");
    expect(host.style.getPropertyValue("--font-sans")).toBe("");
    expect(host.style.getPropertyValue("--tb-tracking-cjk")).toBe("");
    expect(host.style.getPropertyValue("--tb-lh-cjk")).toBe("");
  });
});
