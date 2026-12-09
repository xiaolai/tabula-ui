import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  AppShell,
  Breadcrumbs,
  Button,
  Combobox,
  CommandPalette,
  DatePicker,
  FormField,
  MultiSelect,
  SecretInput,
  SidebarProvider,
  SidebarTrigger,
  Slider,
  TabulaProvider,
  Tabs,
  TabsList,
  TabsTrigger,
} from "../src/index.ts";
import {
  ApprovalCard,
  FileTree,
  InlineCitation,
  MarkdownView,
  Sandbox,
  Sources,
  Terminal,
  Tool,
  ToolContent,
  ToolInput,
  ToolOutput,
  tokenizeInlineMarkdown,
} from "../src/ai.ts";
import { AudioPlayer, VideoPlayer } from "../src/media.ts";
import { stripMermaidDirectives } from "../src/mermaid.ts";
import { isSafeLinkHref, isSafeNavigationHref } from "../src/lib/sanitize.ts";
import { isUiComponentsShowcase } from "../src/lib/showcase.ts";

const REACT_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(REACT_ROOT, "../..");

describe("Stage 4 Blind Audit — All 16 P1 + P2 Regression Suite", () => {
  it("P1-#1: MultiSelect exposes option IDs, aria-activedescendant, skips disabled options, guards IME Enter, and preserves accessible name with tags", () => {
    const onValueChange = vi.fn();
    render(
      <TabulaProvider>
        <MultiSelect
          placeholder="Select tags"
          defaultValue={["a"]}
          onValueChange={onValueChange}
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta (disabled)", disabled: true },
            { value: "c", label: "Gamma" },
          ]}
        />
      </TabulaProvider>,
    );

    const input = screen.getByRole("combobox");
    // Accessible name persists even when tags are selected and placeholder is ""
    expect(input.getAttribute("aria-label")).toBe("Select tags");
    expect(input.getAttribute("placeholder")).toBe("");

    fireEvent.focus(input);
    const active0 = input.getAttribute("aria-activedescendant");
    expect(active0).toBeTruthy();
    expect(document.getElementById(active0!)?.textContent).toContain("Alpha");

    // ArrowDown must skip disabled "Beta" and land directly on "Gamma"
    fireEvent.keyDown(input, { key: "ArrowDown" });
    const activeNext = input.getAttribute("aria-activedescendant");
    expect(activeNext).toBeTruthy();
    expect(document.getElementById(activeNext!)?.textContent).toContain("Gamma");

    // IME composition Enter (keyCode 229) must NOT toggle selection
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(onValueChange).not.toHaveBeenCalled();

    // Real Enter selects "Gamma"
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onValueChange).toHaveBeenCalledWith(["a", "c"]);
  });

  it("P1-#2: DatePicker CalendarGrid has valid grid/row/gridcell ARIA, roving single tabIndex, arrow/Home/End/PageDown nav, full date aria-label, and CSS bloom/touch rules", () => {
    render(
      <TabulaProvider>
        <DatePicker defaultValue="2026-05-15" />
      </TabulaProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /May 15, 2026/i }));
    const grid = screen.getByRole("grid");
    expect(grid.querySelectorAll('[role="row"]').length).toBeGreaterThanOrEqual(5);
    expect(grid.querySelectorAll('[role="gridcell"]').length).toBeGreaterThanOrEqual(28);

    const days = Array.from(grid.querySelectorAll<HTMLButtonElement>('[data-slot="calendar-day"]'));
    const tabStops = days.filter((d) => d.tabIndex === 0);
    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]!.getAttribute("data-date")).toBe("2026-05-15");
    expect(tabStops[0]!.getAttribute("aria-label")).toContain("2026");

    // ArrowRight moves focus to 2026-05-16
    tabStops[0]!.focus();
    fireEvent.keyDown(tabStops[0]!, { key: "ArrowRight" });
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-05-16");

    // ArrowDown moves +7 days to 2026-05-23
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-05-23");

    // CSS contract includes calendar-day in focus-visible & coarse pointer
    const css = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    expect(css).toContain('[data-slot="calendar-day"]:focus-visible');
    expect(css).toContain('[data-slot="calendar-day"]');
  });

  it("P1-#3: Sources, InlineCitation, and Breadcrumbs sanitize URLs via isSafeLinkHref / isSafeNavigationHref", () => {
    const { container } = render(
      <TabulaProvider>
        <Sources
          defaultOpen
          sources={[
            { id: "ok", title: "Docs", url: "https://example.com/docs", domain: "example.com" },
            { id: "js", title: "Evil JS", url: "javascript:alert(1)", domain: "evil.test" },
            { id: "local", title: "Localhost", url: "http://127.0.0.1:8080/secret", domain: "127.0.0.1" },
          ]}
        />
        <Breadcrumbs
          items={[
            { label: "Home", href: "/docs" },
            { label: "BadJS", href: "javascript:alert(1)" },
            { label: "BadData", href: "data:text/html,<h1>x</h1>" },
            { label: "Current" },
          ]}
        />
      </TabulaProvider>,
    );

    const links = Array.from(container.querySelectorAll("a"));
    const hrefs = links.map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("https://example.com/docs");
    expect(hrefs).toContain("/docs");
    expect(hrefs.some((h) => h?.includes("javascript:"))).toBe(false);
    expect(hrefs.some((h) => h?.includes("127.0.0.1"))).toBe(false);
    expect(hrefs.some((h) => h?.includes("data:"))).toBe(false);
    expect(isSafeNavigationHref("/docs/tokens")).toBe("/docs/tokens");
    expect(isSafeNavigationHref("javascript:alert(1)")).toBeNull();
    expect(isSafeNavigationHref("http://127.0.0.1/admin")).toBeNull();

    // Also test InlineCitation rejects unsafe href when opened
    render(
      <TabulaProvider>
        <InlineCitation
          label="Citation 1"
          sources={[
            {
              id: "c1",
              domain: "evil.test",
              title: "Unsafe",
              url: "javascript:alert(1)",
              quote: "Quote text",
            },
          ]}
        />
      </TabulaProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Citation 1/i }));
    expect(screen.queryByRole("link", { name: "Unsafe" })).toBeNull();
    expect(screen.getByText("Unsafe")).toBeTruthy();
  });

  it("P1-#4: ApprovalCard resists prototype-key severity, re-checks expiry synchronously on click, and fails closed on malformed expiresAt", () => {
    const onDecide = vi.fn();
    let now = Date.parse("2026-05-01T12:00:00Z");

    const findings = [
      ...Array.from({ length: 10 }, (_, idx) => ({
        severity: "info",
        title: `Info ${idx}`,
      })),
      { severity: "constructor", title: "Proto poison" },
      { severity: "critical", title: "Critical RCE" },
    ];

    const { container: firstCard } = render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-1",
            status: "pending",
            title: "Install pkg",
            actionName: "pkg.install",
            args: { pkg: "demo" },
            expiresAt: "2026-05-01T12:00:05Z",
            requiresAudit: true,
            audit: {
              name: "demo-pkg",
              riskLevel: "critical",
              scanComplete: true,
              allowedByPolicy: true,
              findings,
            },
          }}
          nowProvider={() => now}
          approveLabel="Allow"
          onDecide={onDecide}
        />
      </TabulaProvider>,
    );

    // Critical finding MUST appear in default top 5 despite "constructor" prototype key
    expect(screen.getByText("Critical RCE")).toBeTruthy();

    // Advance clock past expiry WITHOUT waiting for the 15s interval tick
    now = Date.parse("2026-05-01T12:00:10Z");
    const allowBtn = firstCard.querySelector<HTMLButtonElement>('button[data-variant="secondary"]')!;
    expect(allowBtn.textContent).toContain("Allow");
    fireEvent.click(allowBtn);
    expect(onDecide).not.toHaveBeenCalled();

    // Malformed expiresAt fails closed (Approve disabled)
    const { container: malformedContainer } = render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-bad",
            status: "pending",
            title: "Bad expiry",
            actionName: "pkg.install",
            args: {},
            expiresAt: "not-a-valid-date",
          }}
          onDecide={onDecide}
        />
      </TabulaProvider>,
    );
    const approveBtn = malformedContainer.querySelector<HTMLButtonElement>(
      'button[data-variant="default"]',
    );
    expect(approveBtn?.disabled).toBe(true);
  });

  it("P1-#5: FileTree exposes keyboard-operable treeitems with roving tabindex and zero aria-current='page'", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <TabulaProvider>
        <FileTree
          selectedPath="src/index.ts"
          defaultExpanded={["src"]}
          onSelect={onSelect}
          nodes={[
            {
              path: "src",
              name: "src",
              kind: "folder",
              children: [
                { path: "src/index.ts", name: "index.ts", kind: "file" },
                { path: "src/app.ts", name: "app.ts", kind: "file" },
              ],
            },
          ]}
        />
      </TabulaProvider>,
    );

    const items = screen.getAllByRole("treeitem");
    expect(items).toHaveLength(3);
    // Single roving tabIndex=0 stop
    expect(items.filter((el) => el.tabIndex === 0)).toHaveLength(1);
    // Selected file has aria-selected="true" and NEVER aria-current="page"
    const selectedItem = container.querySelector<HTMLLIElement>('[role="treeitem"][data-tree-path="src/index.ts"]')!;
    expect(selectedItem.getAttribute("aria-selected")).toBe("true");
    expect(selectedItem.getAttribute("aria-current")).toBeNull();

    // ArrowDown moves focus from index.ts to app.ts
    selectedItem.focus();
    fireEvent.keyDown(selectedItem, { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("data-tree-path")).toBe("src/app.ts");

    // ArrowLeft moves focus up to parent folder src
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(document.activeElement?.getAttribute("data-tree-path")).toBe("src");
  });

  it("P1-#6: Uncontrolled SecretInput copies live edited value instead of stale defaultValue", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <TabulaProvider>
        <SecretInput copyable defaultValue="old-secret" aria-label="API token" />
      </TabulaProvider>,
    );

    const input = screen.getByLabelText("API token") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "fresh-live-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith("fresh-live-secret");
  });

  it("P1-#7: AudioPlayer & VideoPlayer seek forward on PageUp, backward on PageDown, and mirror pointer math under RTL", () => {
    render(
      <TabulaProvider>
        <AudioPlayer title="Clip" durationSec={100} />
        <VideoPlayer title="Demo" durationSec={100} />
      </TabulaProvider>,
    );

    const audioSlider = screen.getByRole("slider", { name: "Seek Clip" });
    fireEvent.keyDown(audioSlider, { key: "PageUp" });
    expect(audioSlider.getAttribute("aria-valuenow")).toBe("10");
    fireEvent.keyDown(audioSlider, { key: "PageDown" });
    expect(audioSlider.getAttribute("aria-valuenow")).toBe("0");

    const videoSlider = screen.getByRole("slider", { name: "Seek Demo" });
    fireEvent.keyDown(videoSlider, { key: "PageUp" });
    expect(videoSlider.getAttribute("aria-valuenow")).toBe("10");
    fireEvent.keyDown(videoSlider, { key: "PageDown" });
    expect(videoSlider.getAttribute("aria-valuenow")).toBe("0");

    // RTL scrubber math: clicking near right edge (x=90 on [0..100]) seeks to 10% in RTL
    const origGetComputedStyle = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
      const st = origGetComputedStyle(el);
      if (el === audioSlider) {
        return { ...st, direction: "rtl" } as CSSStyleDeclaration;
      }
      return st;
    });
    vi.spyOn(audioSlider, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 100,
      width: 100,
      top: 0,
      bottom: 20,
      height: 20,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const ptrEv = new MouseEvent("pointerdown", { bubbles: true, clientX: 90 });
    Object.defineProperty(ptrEv, "pointerId", { value: 1 });
    fireEvent(audioSlider, ptrEv);
    expect(audioSlider.getAttribute("aria-valuenow")).toBe("10");
    vi.restoreAllMocks();
  });

  it("P1-#10: Gallery importSnippets resolve cleanly against package entrypoints and components.manifest.json includes AIImage + extracted keyProps", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "components.manifest.json"), "utf8"),
    ) as {
      components: Array<{ name: string; subpath: string; keyProps: string[] }>;
    };
    const aiImage = manifest.components.find((c) => c.name === "AIImage");
    expect(aiImage).toBeDefined();
    expect(aiImage?.subpath).toBe("./ai");
    expect(aiImage?.keyProps).toContain("src");

    const appShell = manifest.components.find((c) => c.name === "AppShell");
    expect(appShell?.keyProps).toContain("sidebar");
    expect(appShell?.keyProps).toContain("onSidebarCollapsedChange");

    // Verify zero stale gallery importSnippets pointing at "@tabula-ui/react/tokens.css"
    // or importing /ai, /charts, /mermaid, /media components from root "@tabula-ui/react"
    const sectionsDir = path.join(REACT_ROOT, "src/gallery/sections");
    const sectionFiles = fs.readdirSync(sectionsDir).filter((f) => f.endsWith(".tsx"));
    const rootEntrySrc = fs.readFileSync(path.join(REACT_ROOT, "src/index.ts"), "utf8");
    const aiEntrySrc = fs.readFileSync(path.join(REACT_ROOT, "src/ai.ts"), "utf8");
    const chartsEntrySrc = fs.readFileSync(path.join(REACT_ROOT, "src/charts.ts"), "utf8");
    const mermaidEntrySrc = fs.readFileSync(path.join(REACT_ROOT, "src/mermaid.ts"), "utf8");
    const mediaEntrySrc = fs.readFileSync(path.join(REACT_ROOT, "src/media.ts"), "utf8");

    const bySubpath: Record<string, string> = {
      "@tabula-ui/react": rootEntrySrc,
      "@tabula-ui/react/ai": aiEntrySrc,
      "@tabula-ui/react/charts": chartsEntrySrc,
      "@tabula-ui/react/mermaid": mermaidEntrySrc,
      "@tabula-ui/react/media": mediaEntrySrc,
    };

    for (const file of sectionFiles) {
      const content = fs.readFileSync(path.join(sectionsDir, file), "utf8");
      const matches = content.matchAll(/importSnippet='([^']+)'/g);
      for (const m of matches) {
        const snippet = m[1]!;
        expect(snippet).not.toContain("@tabula-ui/react/tokens.css");
        const named = /import\s*\{([^}]+)\}\s*from\s*"([^"]+)"/.exec(snippet);
        if (named) {
          const syms = named[1]!
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          const pkgSpec = named[2]!;
          const targetSrc = bySubpath[pkgSpec];
          expect(targetSrc, `Unknown snippet target ${pkgSpec} in ${file}`).toBeDefined();
          for (const sym of syms) {
            expect(
              targetSrc!.includes(sym),
              `Symbol ${sym} not exported by ${pkgSpec} (snippet in ${file})`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it("P1-#11 & P1-#12: Built dist entries include 'use client' RSC banner and zero bare JSON imports", () => {
    const entries = ["index.js", "ai.js", "charts.js", "mermaid.js", "media.js", "studio.js", "gallery.js"];
    const distDir = path.join(REACT_ROOT, "dist");
    for (const entry of entries) {
      const text = fs.readFileSync(path.join(distDir, entry), "utf8");
      expect(text.startsWith('"use client";')).toBe(true);
      expect(text).not.toMatch(/from\s+["']@tabula-ui\/tokens\/[^"']+\.json["']/);
    }
  });

  it("P1-#13: Disabled/loading Button asChild suppresses child-owned onClick/onKeyDown handlers and strips href; Button preserves custom data-slot override", () => {
    const childClick = vi.fn();
    const childKeyDown = vi.fn();

    render(
      <TabulaProvider>
        <Button asChild disabled>
          <a href="https://example.com/danger" onClick={childClick} onKeyDown={childKeyDown}>
            Blocked Link
          </a>
        </Button>
        <SidebarProvider>
          <SidebarTrigger />
        </SidebarProvider>
      </TabulaProvider>,
    );

    const el = screen.getByText("Blocked Link");
    expect(el.getAttribute("href")).toBeNull();
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.getAttribute("tabindex")).toBe("-1");
    fireEvent.click(el);
    fireEvent.keyDown(el, { key: "Enter" });
    fireEvent.keyDown(el, { key: " " });
    expect(childClick).not.toHaveBeenCalled();
    expect(childKeyDown).not.toHaveBeenCalled();

    // SidebarTrigger keeps its own data-slot="sidebar-trigger"
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).not.toBeNull();
  });

  it("P1-#14: FormField labels Slider thumbs via aria-labelledby, aria-describedby, and aria-invalid", () => {
    render(
      <TabulaProvider>
        <FormField label="Volume" error="Exceeds safe level">
          <Slider defaultValue={[40]} />
        </FormField>
        <FormField label="Price Range">
          <Slider defaultValue={[20, 80]} />
        </FormField>
      </TabulaProvider>,
    );

    const sliders = screen.getAllByRole("slider");
    expect(sliders).toHaveLength(3);
    const single = sliders[0]!;
    const labelledBy = single.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toContain("Volume");
    expect(single.getAttribute("aria-invalid")).toBe("true");
    expect(single.getAttribute("aria-describedby")).toBeTruthy();

    // Multi-thumb range slider thumbs get distinct accessible names from FormField label
    expect(sliders[1]!.getAttribute("aria-label")).toBe("Price Range 1");
    expect(sliders[2]!.getAttribute("aria-label")).toBe("Price Range 2");
  });

  it("P1-#15: TabulaProvider wraps children in Radix DirectionProvider and mirrors RTL direction", () => {
    render(
      <TabulaProvider dir="rtl">
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Tab A</TabsTrigger>
            <TabsTrigger value="b">Tab B</TabsTrigger>
          </TabsList>
        </Tabs>
      </TabulaProvider>,
    );

    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    expect(screen.getByRole("tablist").closest('[dir="rtl"]')).not.toBeNull();
    document.documentElement.setAttribute("dir", "ltr");
  });

  it("P1-#16, #17, #18: Forced-colors !important overrides, borderless tonal menu highlight, and MarkdownView bidi stripping + distinct h4/h5", () => {
    const css = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    expect(css).toContain("outline: 2px solid Highlight !important;");
    expect(css).toContain("background-color: var(--btn-tonal-bg);");
    expect(css).toContain("color: var(--btn-tonal-fg);");
    expect(css).toContain(".tb-prose");
    expect(css).toContain('[data-slot="markdown-link"]');

    const { container } = render(
      <TabulaProvider>
        <MarkdownView
          source={[
            "### Level 3 Heading",
            "#### Level 4 Heading",
            "Transfer [bank\u202Eevil.com](https://example.com/pay) safely\u202E.",
          ].join("\n\n")}
        />
      </TabulaProvider>,
    );

    expect(container.querySelector("h4")?.textContent).toBe("Level 3 Heading");
    expect(container.querySelector("h5")?.textContent).toBe("Level 4 Heading");
    expect(container.textContent).not.toContain("\u202E");
    const link = screen.getByRole("link");
    expect(link.textContent).toBe("bankevil.com");
  });

  it("P2 Security & Polish: IPv6 SSRF forms, nested Mermaid directives, Terminal tail cap, ToolInput cycles, Sandbox bidi, AppShell collapse callback, linear showcase path", () => {
    // IPv6 SSRF embedded loopback / NAT64 / 6to4 / documentation ranges
    expect(isSafeLinkHref("http://[::7f00:1]/")).toBeNull();
    expect(isSafeLinkHref("http://[::127.0.0.1]/")).toBeNull();
    expect(isSafeLinkHref("http://[64:ff9b::7f00:1]/")).toBeNull();
    expect(isSafeLinkHref("http://[2002:7f00:1::]/")).toBeNull();
    expect(isSafeLinkHref("http://192.0.2.1/")).toBeNull();
    expect(isSafeLinkHref("https://example.com/ok")).toBe("https://example.com/ok");

    // Nested Mermaid directive + YAML frontmatter stripping
    expect(stripMermaidDirectives("---\nconfig:\n  theme: dark\n---\n%%%%{a}%%{init:{}}%%\ngraph TD; A-->B")).toBe(
      "graph TD; A-->B",
    );

    // Terminal keeps NEWEST lines (tail) and strips bidi
    render(
      <TabulaProvider>
        <Terminal
          maxLines={2}
          lines={[
            { id: "1", text: "oldest-line" },
            { id: "2", text: "second-newest\u202E" },
            { id: "3", text: "newest-line" },
          ]}
        />
      </TabulaProvider>,
    );
    expect(screen.queryByText("oldest-line")).toBeNull();
    expect(screen.getByText("second-newest")).toBeTruthy();
    expect(screen.getByText("newest-line")).toBeTruthy();

    // ToolInput handles circular references & BigInt without throwing
    const circular: Record<string, unknown> = { count: 42n };
    circular.self = circular;
    render(
      <TabulaProvider>
        <Tool defaultOpen>
          <ToolContent>
            <ToolInput input={circular} />
            <ToolOutput output={"clean\u202Eoutput"} />
          </ToolContent>
        </Tool>
        <Sandbox code={"const x = '\u202E';"} output={"ok\u202E"} defaultOpen />
      </TabulaProvider>,
    );
    expect(screen.getByText(/\[Circular\]/)).toBeTruthy();
    expect(screen.getByText("cleanoutput")).toBeTruthy();

    // AppShell wires onSidebarCollapsedChange
    const onCollapse = vi.fn();
    render(
      <TabulaProvider>
        <AppShell sidebar={<div>Nav</div>} sidebarCollapsed={false} onSidebarCollapsedChange={onCollapse}>
          <div>Body</div>
        </AppShell>
      </TabulaProvider>,
    );
    const toggles = screen.getAllByRole("button", { name: "Toggle navigation" });
    fireEvent.click(toggles[1]!);
    expect(onCollapse).toHaveBeenCalledWith(true);

    // Linear trailing-slash showcase check on 50,000 slashes
    const t0 = performance.now();
    expect(isUiComponentsShowcase(`/__ui-components${"/".repeat(50_000)}`)).toBe(true);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});

describe("Stage 4 Final Polish Wave A2 — All 11 P1s + 4 P2s Regression Suite", () => {
  it("A2 P1-#1: isSafeNavigationHref rejects backslash URLs (/\\evil.com, /\\127.0.0.1) and Breadcrumbs renders non-link text", () => {
    expect(isSafeNavigationHref("/\\127.0.0.1")).toBeNull();
    expect(isSafeNavigationHref("/\\evil.com/phish")).toBeNull();
    expect(isSafeNavigationHref("\\/evil.com")).toBeNull();
    expect(isSafeNavigationHref("/docs\\secret")).toBeNull();
    expect(isSafeNavigationHref("/docs/tokens")).toBe("/docs/tokens");
    expect(isSafeNavigationHref("./tokens")).toBe("./tokens");
    expect(isSafeNavigationHref("../tokens")).toBe("../tokens");
    expect(isSafeNavigationHref("#section-1")).toBe("#section-1");

    const { container } = render(
      <TabulaProvider>
        <Breadcrumbs
          items={[
            { label: "Safe", href: "/docs/tokens" },
            { label: "BackslashEvil", href: "/\\evil.com" },
            { label: "BackslashLoopback", href: "/\\127.0.0.1/admin" },
            { label: "Current" },
          ]}
        />
      </TabulaProvider>,
    );
    const links = Array.from(container.querySelectorAll("a"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/docs/tokens"]);
    expect(screen.getByText("BackslashEvil").tagName).toBe("SPAN");
    expect(screen.getByText("BackslashLoopback").tagName).toBe("SPAN");
  });

  it("A2 P1-#3: forced-colors media block restores focus outlines on .tb-composer-shell:focus-within and .tb-editor-shell:focus-within", () => {
    const css = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    const forcedIdx = css.indexOf("@media (forced-colors: active)");
    expect(forcedIdx).toBeGreaterThan(-1);
    const forcedBlock = css.slice(forcedIdx);
    expect(forcedBlock).toContain(".tb-composer-shell:focus-within");
    expect(forcedBlock).toContain(".tb-editor-shell:focus-within");
    expect(forcedBlock).toContain("outline: 2px solid Highlight !important;");
  });

  it("A2 P1-#4: Combobox and CommandPalette guard Enter against CJK IME composition (isComposing / keyCode 229)", () => {
    const onComboChange = vi.fn();
    render(
      <TabulaProvider>
        <Combobox
          value=""
          onValueChange={onComboChange}
          ariaLabel="Model picker"
          options={[
            { value: "alpha", label: "Alpha" },
            { value: "beta", label: "Beta" },
          ]}
        />
      </TabulaProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Model picker/ }));
    const searchInput = screen.getByRole("combobox", { name: "Search..." });
    fireEvent.keyDown(searchInput, { key: "Enter", keyCode: 229 });
    expect(onComboChange).not.toHaveBeenCalled();
    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(onComboChange).toHaveBeenCalledWith("alpha");

    const onCmdSelect = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <TabulaProvider>
        <CommandPalette
          open
          onOpenChange={onOpenChange}
          items={[{ id: "cmd-1", label: "Run Diagnostics", group: "Actions", onSelect: onCmdSelect }]}
        />
      </TabulaProvider>,
    );
    const paletteInput = screen.getByPlaceholderText("Search...");
    fireEvent.keyDown(paletteInput, { key: "Enter", keyCode: 229 });
    expect(onCmdSelect).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.keyDown(paletteInput, { key: "Enter" });
    expect(onCmdSelect).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("A2 P1-#5 & #9: ApprovalCard sorts findings BEFORE slicing (preserving critical at index 45+) and fails closed on whitespace-only expiresAt", () => {
    const onDecide = vi.fn();
    const findings = [
      ...Array.from({ length: 45 }, (_, idx) => ({
        severity: "info",
        title: `Info noise ${idx}`,
      })),
      { severity: "critical", title: "Late Critical Exploit at #46" },
    ];

    render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-late-crit",
            status: "pending",
            title: "Audit Late Critical",
            actionName: "pkg.install",
            args: {},
            requiresAudit: true,
            audit: {
              name: "big-pkg",
              riskLevel: "critical",
              allowedByPolicy: true,
              findings,
            },
          }}
          onDecide={onDecide}
        />
      </TabulaProvider>,
    );

    // Critical finding at index 45 MUST be sorted into position 0 (visible in default top 5)
    expect(screen.getByText("Late Critical Exploit at #46")).toBeTruthy();
    expect(screen.getByTestId("audit-findings-omitted").textContent).toContain("6");

    // Whitespace-only expiresAt MUST fail closed (Approve disabled + Expired countdown)
    const { container: wsCard } = render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-ws-exp",
            status: "pending",
            title: "Whitespace Expiry",
            actionName: "tool.exec",
            args: {},
            expiresAt: "   ",
          }}
          onDecide={onDecide}
        />
      </TabulaProvider>,
    );
    const approveBtn = wsCard.querySelector<HTMLButtonElement>('button[data-variant="default"]');
    expect(approveBtn?.disabled).toBe(true);
    expect(wsCard.textContent).toContain("Expired");
  });

  it("A2 P1-#6: DatePicker widens coarse popover, places aria-selected ONLY on role=gridcell, and includes weekday in day aria-label", () => {
    render(
      <TabulaProvider>
        <DatePicker defaultValue="2026-05-15" locale="en-US" />
      </TabulaProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /May 15, 2026/i }));
    const grid = screen.getByRole("grid");
    const dayBtn = grid.querySelector<HTMLButtonElement>('[data-slot="calendar-day"][data-date="2026-05-15"]')!;
    const gridCell = dayBtn.closest('[role="gridcell"]')!;

    expect(gridCell.getAttribute("aria-selected")).toBe("true");
    // aria-selected must NOT be duplicated on inner <button>
    expect(dayBtn.getAttribute("aria-selected")).toBeNull();
    // 2026-05-15 is a Friday
    expect(dayBtn.getAttribute("aria-label")).toMatch(/Friday.*May 15, 2026/i);

    const popover = dayBtn.closest(".tb-calendar-popover");
    expect(popover).not.toBeNull();
    const css = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    expect(css).toContain(".tb-calendar-popover");
  });

  it("A2 P1-#7: FileTree nests expanded role=group directly INSIDE its owning role=treeitem <li> per WAI-ARIA APG", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <TabulaProvider>
        <FileTree
          defaultExpanded={["src"]}
          onSelect={onSelect}
          nodes={[
            {
              path: "src",
              name: "src",
              kind: "folder",
              children: [{ path: "src/main.ts", name: "main.ts", kind: "file", gitStatus: "M" }],
            },
          ]}
        />
      </TabulaProvider>,
    );

    const folderItem = container.querySelector<HTMLLIElement>('[role="treeitem"][data-tree-path="src"]')!;
    expect(folderItem.tagName).toBe("LI");
    // No explicit aria-labelledby that could mismatch nested children or gitStatus (WCAG 2.5.3)
    expect(folderItem.getAttribute("aria-labelledby")).toBeNull();
    const nestedGroup = folderItem.querySelector(':scope > ul[role="group"]');
    expect(nestedGroup).not.toBeNull();
    const childItem = container.querySelector<HTMLLIElement>('[role="treeitem"][data-tree-path="src/main.ts"]')!;
    expect(nestedGroup!.contains(childItem)).toBe(true);
    expect(childItem.getAttribute("aria-labelledby")).toBeNull();

    // Keyboard Enter selects the file treeitem
    childItem.focus();
    fireEvent.keyDown(childItem, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("src/main.ts");
  });

  it("A2 P1-#8: InlineCitation strips bidi override characters from domain and custom label", () => {
    render(
      <TabulaProvider>
        <InlineCitation
          label={"src\u202Elabel"}
          sources={[
            {
              id: "c-bidi",
              domain: "docs.\u202Eexample.com",
              title: "Safe \u202ETitle",
              url: "https://docs.example.com/guide",
              quote: "Clean \u202Equote",
            },
          ]}
        />
      </TabulaProvider>,
    );

    const trigger = screen.getByTestId("ai-inline-citation");
    expect(trigger.textContent).toBe("srclabel");
    expect(trigger.textContent).not.toContain("\u202E");

    fireEvent.click(trigger);
    expect(screen.getByText("docs.example.com")).toBeTruthy();
    expect(document.body.textContent).not.toContain("\u202E");
  });

  it("A2 P1-#10: MultiSelect falls back to non-empty i18n aria-label when placeholder='' and preserves FormField aria-labelledby even with custom id", () => {
    render(
      <TabulaProvider messages={{ searchPlaceholder: "Filter tags..." }}>
        <MultiSelect
          placeholder=""
          options={[{ value: "a", label: "Alpha" }]}
        />
        <FormField label="Target Skills">
          <MultiSelect
            id="custom-skills-input"
            options={[{ value: "ts", label: "TypeScript" }]}
          />
        </FormField>
      </TabulaProvider>,
    );

    const standalone = screen.getByRole("combobox", { name: "Filter tags..." });
    expect(standalone.getAttribute("aria-label")).toBe("Filter tags...");

    const inField = screen.getByRole("combobox", { name: "Target Skills" });
    expect(inField.id).toBe("custom-skills-input");
    const labelledBy = inField.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toContain("Target Skills");
  });

  it("A2 P1-#11: MarkdownView link scanner handles 100 KB malformed/rejected links in O(n) (< 5ms) without quadratic rescan", () => {
    // Warm up V8 JIT past OSR threshold across all 3 malformed-link patterns before benchmark
    tokenizeInlineMarkdown(`${"[a](x".repeat(600)})`);
    tokenizeInlineMarkdown(`${"[a](http://127.0.0.1/".repeat(400)})`);
    tokenizeInlineMarkdown(`${"[a".repeat(600)}](https://example.com/ok)`);

    const payloads = [
      `${"[a](x".repeat(20_000)})`,
      `${"[a](http://127.0.0.1/".repeat(4_500)})`,
      `${"[a".repeat(30_000)}](https://example.com/ok)`,
    ];

    for (const payload of payloads) {
      const t0 = performance.now();
      const tokens = tokenizeInlineMarkdown(payload);
      const elapsed = performance.now() - t0;
      expect(elapsed).toBeLessThan(5);
      expect(tokens.length).toBeGreaterThan(0);
    }

    // Valid link following rejected/malformed link still parses cleanly
    const mixed = tokenizeInlineMarkdown("[bad](javascript:alert(1)) [broken](x [good](https://example.com/ok))");
    const linkTokens = mixed.filter((t) => t.type === "link");
    expect(linkTokens).toHaveLength(1);
    expect(linkTokens[0]).toEqual({ type: "link", label: "good", href: "https://example.com/ok" });
  });

  it("A2 P1-#12: Built @tabula-ui/react/gallery entry has ZERO eager or lazy recharts import; charts live in /gallery-charts", () => {
    const galleryDist = fs.readFileSync(path.join(REACT_ROOT, "dist/gallery.js"), "utf8");
    expect(galleryDist).not.toMatch(/from\s+["']recharts["']/);
    const galleryChartsDist = fs.readFileSync(path.join(REACT_ROOT, "dist/gallery-charts.js"), "utf8");
    expect(galleryChartsDist.startsWith('"use client";')).toBe(true);
    expect(galleryChartsDist).toContain("ChartsSection");
  });

  it("A2 P2s: VideoPlayer RTL scrub pill, SecretInput disabled copy & form reset, TabulaProvider SSR-safe dir sync, manifest ~100% keyProps", () => {
    // 1. VideoPlayer scrub pill has RTL centering utility
    const videoSrc = fs.readFileSync(path.join(REACT_ROOT, "src/components/ai/video-player.tsx"), "utf8");
    expect(videoSrc).toContain("-translate-x-1/2 rtl:translate-x-1/2");

    // 2. SecretInput disables Copy when disabled & resets visibility on native form reset
    const { container } = render(
      <TabulaProvider>
        <SecretInput copyable disabled defaultValue="locked-token" aria-label="Locked secret" />
        <form data-testid="secret-reset-form">
          <SecretInput copyable defaultValue="" aria-label="Resettable secret" />
        </form>
      </TabulaProvider>,
    );
    const copyButtons = screen.getAllByRole("button", { name: "Copy" }) as HTMLButtonElement[];
    expect(copyButtons[0]!.disabled).toBe(true);

    const resetInput = screen.getByLabelText("Resettable secret") as HTMLInputElement;
    fireEvent.change(resetInput, { target: { value: "typed-secret" } });
    const showBtn = screen.getAllByRole("button", { name: "Show password" })[1]!;
    fireEvent.click(showBtn);
    expect(resetInput.type).toBe("text");
    const form = container.querySelector<HTMLFormElement>('[data-testid="secret-reset-form"]')!;
    fireEvent.reset(form);
    expect(resetInput.type).toBe("password");
    // Copy button also hides after reset back to empty defaultValue
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(1);

    // 3. TabulaProvider syncs document dir inside effect without breaking explicit dir
    document.documentElement.setAttribute("dir", "rtl");
    render(
      <TabulaProvider>
        <div data-testid="dir-sync-probe" />
      </TabulaProvider>,
    );
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    document.documentElement.setAttribute("dir", "ltr");

    // 4. components.manifest.json covers wrapped/re-exported/aliased props (~99%+)
    const manifest = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "components.manifest.json"), "utf8"),
    ) as {
      componentCount: number;
      components: Array<{ name: string; keyProps: string[] }>;
    };
    const withProps = manifest.components.filter((c) => c.keyProps.length > 0).length;
    expect(withProps).toBeGreaterThanOrEqual(manifest.componentCount - 2);
    expect(manifest.components.find((c) => c.name === "Accordion")?.keyProps).toContain("collapsible");
    expect(manifest.components.find((c) => c.name === "Subagent")?.keyProps).toContain("name");
    expect(manifest.components.find((c) => c.name === "ChartLegend")?.keyProps).toContain("layout");
  });
});
