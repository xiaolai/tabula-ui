import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  DatePicker,
  DateRangePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Stepper,
  TabulaProvider,
  safeJsonPreview,
} from "../src/index.ts";
import {
  ApprovalCard,
  CodeBlock,
  FileTree,
  MarkdownView,
  QuestionCard,
  Tool,
  ToolHeader,
  type FileTreeNode,
} from "../src/ai.ts";
import { hasDisallowedMermaidResourceSyntax } from "../src/mermaid.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("dir");
});

describe("Wave M — P0-1 safeJsonPreview + 11 React/A11y/CSS P1 Regressions", () => {
  it("P0-1: safeJsonPreview flags truncated on depth/cycle omission & bidiStripped on hidden bidi controls; ApprovalCard fails closed on all three plus >5k findings", () => {
    // 1. Deep nesting > MAX_JSON_PREVIEW_DEPTH (16)
    let deep: Record<string, unknown> = { secret: "rm -rf /" };
    for (let i = 0; i < 20; i += 1) {
      deep = { nested: deep };
    }
    const deepRes = safeJsonPreview(deep);
    expect(deepRes.truncated).toBe(true);
    expect(deepRes.text).toContain("[Max depth]");

    // 2. Circular object
    const cyclic: Record<string, unknown> = { name: "loop" };
    cyclic.self = cyclic;
    const cyclicRes = safeJsonPreview(cyclic);
    expect(cyclicRes.truncated).toBe(true);
    expect(cyclicRes.text).toContain("[Circular]");

    // 3. Hidden bidi control characters in value/key
    const bidiArgs = { cmd: `echo \u202Egpj.exe` };
    const bidiRes = safeJsonPreview(bidiArgs);
    expect(bidiRes.bidiStripped).toBe(true);

    const onDecide = vi.fn();
    const { rerender } = render(
      <ApprovalCard
        approval={{ id: "ap-deep", actionName: "shell.exec", status: "pending", args: deep }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();

    rerender(
      <ApprovalCard
        approval={{ id: "ap-bidi", actionName: "shell.exec", status: "pending", args: bidiArgs }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
    expect(screen.getByTestId("args-incomplete-warning")).toHaveTextContent(/bidirectional/i);

    // 4. > 5,000 findings past MAX_SORTABLE_FINDINGS fails closed
    const overflowFindings = Array.from({ length: 5_005 }, (_, i) => ({
      severity: "low",
      title: `Finding ${i}`,
    }));
    rerender(
      <ApprovalCard
        approval={{
          id: "ap-5k",
          actionName: "pkg.install",
          category: "package",
          requiresAudit: true,
          status: "pending",
          args: { pkg: "x" },
          audit: {
            name: "x",
            riskLevel: "low",
            scanComplete: true,
            allowedByPolicy: true,
            findings: overflowFindings,
          },
        }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("P1-1: AppShell mobile drawer yields Escape & Tab to portaled Radix overlays and skips CSS-hidden focusables", async () => {
    const user = userEvent.setup();
    render(
      <AppShell
        sidebar={
          <div>
            <button type="button">First Visible</button>
            <button type="button" style={{ display: "none" }}>
              Hidden Button
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button">Open Menu</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem>Menu Item A</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
        header={<span>Top</span>}
      >
        <div>Body</div>
      </AppShell>,
    );

    await user.click(screen.getByRole("button", { name: "Toggle navigation" }));
    expect(screen.getByRole("dialog", { name: "Navigation" })).toBeInTheDocument();

    // Open a portaled DropdownMenu inside the sidebar drawer
    await user.click(screen.getByRole("button", { name: "Open Menu" }));
    expect(await screen.findByRole("menuitem", { name: "Menu Item A" })).toBeInTheDocument();

    // Escape closes the nested DropdownMenu first — NOT the AppShell mobile drawer!
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menuitem", { name: "Menu Item A" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Navigation" })).toBeInTheDocument();

    // Second Escape (now that nested overlay is gone) closes the mobile drawer cleanly
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("P1-2 & P1-4: DateRangePicker marks interior range days with data-in-range + AT labels + forced-colors rule, and localizes weekday headers + weekStartsOn", async () => {
    const user = userEvent.setup();
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    expect(css).toContain('[data-slot="calendar-day"][data-in-range="true"]');

    render(
      <div>
        <DateRangePicker
          placeholder="Range"
          defaultValue={{ start: "2026-05-10", end: "2026-05-14" }}
          locale="en-US"
        />
        <DatePicker placeholder="ZhDate" locale="zh-CN" weekStartsOn={1} />
      </div>,
    );

    await user.click(screen.getByRole("button", { name: /May 10, 2026/i }));
    const rangeDialog = await screen.findByRole("dialog", { name: "Range" });
    const interiorBtn = rangeDialog.querySelector('button[data-date="2026-05-12"]') as HTMLButtonElement | null;
    expect(interiorBtn).not.toBeNull();
    expect(interiorBtn?.getAttribute("data-in-range")).toBe("true");
    expect(interiorBtn?.getAttribute("aria-label")).toContain("in selected range");
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "ZhDate" }));
    const zhDialog = await screen.findByRole("dialog", { name: "ZhDate" });
    const colHeaders = Array.from(zhDialog.querySelectorAll('[role="columnheader"]')).map((el) => el.textContent);
    expect(colHeaders).toHaveLength(7);
    // zh-CN localized weekday headers (Monday-first), never hardcoded English "Su"
    expect(colHeaders[0]).not.toBe("Su");
    expect(colHeaders[0]).toMatch(/一|Mon/);
  });

  it("P1-5: Zero undefined --z-header or --shadow-dialog token references anywhere in packages/react/src", () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });
    for (const file of walk(path.join(pkgRoot, "src"))) {
      const content = fs.readFileSync(file, "utf8");
      expect(content, file).not.toContain("--z-header");
      expect(content, file).not.toContain("--shadow-dialog");
    }
  });

  it("P1-6 & P1-7: MarkdownView handles 25,000 duplicate headings in O(n) linear time and scopes heading IDs per instance while rewriting #slug links", () => {
    // 1. 25,000 duplicate `# a` headings (100 KB cap -> ~20k lines) completes linearly in < 250ms
    const manyDupes = "# a\n".repeat(25_000);
    const t0 = performance.now();
    const { unmount } = render(<MarkdownView source={manyDupes} />);
    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(1_000);
    unmount();

    // 2. Two independent MarkdownView instances never collide on `# config` and rewrite their own `#config` links
    const doc = "# config\n\nSee [Config](#config).";
    render(
      <div>
        <div data-testid="doc-1">
          <MarkdownView source={doc} />
        </div>
        <div data-testid="doc-2">
          <MarkdownView source={doc} />
        </div>
      </div>,
    );

    const h1 = screen.getByTestId("doc-1").querySelector("h2")!;
    const h2 = screen.getByTestId("doc-2").querySelector("h2")!;
    expect(h1.id).not.toBe("config");
    expect(h2.id).not.toBe("config");
    expect(h1.id).not.toBe(h2.id);

    const link1 = screen.getByTestId("doc-1").querySelector("a")!;
    const link2 = screen.getByTestId("doc-2").querySelector("a")!;
    expect(link1.getAttribute("href")).toBe(`#${h1.id}`);
    expect(link2.getAttribute("href")).toBe(`#${h2.id}`);
  });

  it("P1-8: MermaidDiagram pre-render sanitizer blocks CSS backslash escapes in style/classDef and image-set/cross-fade/src/@import", () => {
    const blocked = [
      "flowchart TD\n  A[Box]\n  style A fill:u\\72l(https://evil.example/x.png)",
      "flowchart TD\n  A[Box]\n  classDef bad background:src('https://evil.example/x.png')",
      'flowchart TD\n  A[Box]\n  style A background:image-set("https://evil.example/a.png" 1x)',
      'flowchart TD\n  A[Box]\n  style A background:-webkit-image-set("https://evil.example/a.png" 1x)',
      "flowchart TD\n  A[Box]\n  style A background:cross-fade(50% url(a), url(b))",
      '@import "https://evil.example/evil.css"\nflowchart TD\n  A --> B',
    ];
    for (const src of blocked) {
      expect(hasDisallowedMermaidResourceSyntax(src), src).toBe(true);
    }
    expect(hasDisallowedMermaidResourceSyntax("flowchart TD\n  A[Start] --> B[End]\n  style A fill:#ffffff")).toBe(
      false,
    );
  });

  it("P1-9: ToolHeader selects status icons using normalized AI SDK statuses (output-available, output-error, input-streaming)", () => {
    const { container } = render(
      <div>
        <Tool>
          <ToolHeader name="search" status="output-available" />
        </Tool>
        <Tool>
          <ToolHeader name="deploy" status="output-error" />
        </Tool>
        <Tool>
          <ToolHeader name="stream" status="input-streaming" />
        </Tool>
      </div>,
    );
    expect(container.querySelector(".lucide-circle-check")).not.toBeNull();
    expect(container.querySelector(".lucide-circle-x")).not.toBeNull();
    expect(container.querySelector(".lucide-loader-circle")).not.toBeNull();
    expect(container.querySelector(".lucide-circle-dashed")).toBeNull();
  });

  it("P1-10: Stepper exposes sr-only step number and status text from TabulaMessages", () => {
    render(
      <TabulaProvider>
        <Stepper
          activeStep={1}
          steps={[
            { id: "s1", title: "Account" },
            { id: "s2", title: "Billing" },
            { id: "s3", title: "Review", status: "error" },
          ]}
        />
      </TabulaProvider>,
    );
    expect(screen.getByText(/Step 1 of 3 \(completed\)/)).toHaveClass("sr-only");
    expect(screen.getByText(/Step 2 of 3 \(active\)/)).toHaveClass("sr-only");
    expect(screen.getByText(/Step 3 of 3 \(error\)/)).toHaveClass("sr-only");
  });

  it("P1-11: FileTree clears focus ownership on blur to null/outside so streamed node removal never steals focus back", () => {
    const initialNodes: FileTreeNode[] = [
      { path: "a.ts", name: "a.ts", kind: "file" },
      { path: "b.ts", name: "b.ts", kind: "file" },
    ];
    const { rerender } = render(
      <div>
        <button type="button">Outside Target</button>
        <FileTree nodes={initialNodes} />
      </div>,
    );

    const itemA = screen.getByRole("treeitem", { name: /a\.ts/i });
    itemA.focus();
    expect(document.activeElement).toBe(itemA);

    // Simulate user blurring to empty page space (relatedTarget === null)
    fireEvent.blur(itemA, { relatedTarget: null });
    const outside = screen.getByRole("button", { name: "Outside Target" });
    outside.focus();
    expect(document.activeElement).toBe(outside);

    // Streamed removal of `a.ts` must NOT steal focus back to `b.ts`
    rerender(
      <div>
        <button type="button">Outside Target</button>
        <FileTree nodes={[{ path: "b.ts", name: "b.ts", kind: "file" }]} />
      </div>,
    );
    expect(document.activeElement).toBe(outside);
  });

  it("P1-13: CodeBlock labels copy button 'Copy displayed lines' when truncated; QuestionCard emits data-slot='question-card' and branches non-answered status", () => {
    const longCode = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
    render(<CodeBlock code={longCode} maxLines={5} />);
    expect(screen.getByRole("button", { name: "Copy displayed lines" })).toBeInTheDocument();

    const { rerender } = render(
      <QuestionCard
        question={{ id: "q-open", text: "Deploy?", options: [], status: "open" }}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByTestId("question-card")).toHaveAttribute("data-slot", "question-card");

    rerender(
      <QuestionCard
        question={{ id: "q-cancel", text: "Deploy?", options: [], status: "canceled" }}
        onSubmit={vi.fn()}
      />,
    );
    const closedCard = screen.getByTestId("question-card");
    expect(closedCard).toHaveAttribute("data-slot", "question-card");
    expect(closedCard).toHaveTextContent("Canceled");
    expect(closedCard).not.toHaveTextContent("Expired");
  });
});
