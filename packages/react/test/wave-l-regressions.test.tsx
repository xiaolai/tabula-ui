import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AppShell,
  Popover,
  PopoverContent,
  PopoverTrigger,
  TabulaProvider,
} from "../src/index.ts";
import { ApprovalCard, MarkdownView, parseMarkdownBlocks } from "../src/ai.ts";
import { ChartContainer } from "../src/charts.ts";
import { MermaidDiagram } from "../src/mermaid.ts";
import { contrastRatio } from "@tabula-ui/tokens/contrast-engine";
import webPalettesJson from "@tabula-ui/tokens/palettes.json";

function composite50Over(fgHex: string, bgHex: string): string {
  const parse = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ] as const;
  const [fr, fg, fb] = parse(fgHex);
  const [br, bg, bb] = parse(bgHex);
  const blend = (a: number, b: number) => Math.round(a * 0.5 + b * 0.5).toString(16).padStart(2, "0");
  return `#${blend(fr, br)}${blend(fg, bg)}${blend(fb, bb)}`;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("dir");
  document.documentElement.classList.remove("dark");
});

describe("Wave L — 2 P0s + 9 React P1 Regressions from Wave K Blind Audit", () => {
  it("P0-1: MarkdownView bounds ragged pipe tables (<= 64 cols, <= 500 rows, <= 5,000 cells) without allocating 20M cells", () => {
    // 1,000-column header x 20,000 short rows (~86 KB, under 100 KB cap)
    const wideHeaders = Array.from({ length: 1_000 }, (_, i) => `h${i}`).join("|");
    const sep = Array.from({ length: 1_000 }, () => "---").join("|");
    const shortRows = Array.from({ length: 20_000 }, () => "a|b").join("\n");
    const adversarial = `${wideHeaders}\n${sep}\n${shortRows}`;

    const t0 = performance.now();
    const parsed = parseMarkdownBlocks(adversarial);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(250);
    const tableBlock = parsed.blocks.find((b) => b.type === "table");
    expect(tableBlock).toBeDefined();
    if (tableBlock?.type === "table") {
      expect(tableBlock.headers.length).toBeLessThanOrEqual(64);
      expect(tableBlock.rows.length).toBeLessThanOrEqual(500);
      expect(tableBlock.headers.length * tableBlock.rows.length).toBeLessThanOrEqual(5_000);
      expect(tableBlock.truncated).toBe(true);
    }

    render(<MarkdownView source={adversarial} />);
    expect(screen.getByTestId("markdown-table-truncated")).toBeInTheDocument();
  });

  it("P0-2: ApprovalCard computes argsPreview eagerly and fails closed when local safeJsonPreview truncates or errors", () => {
    const onDecide = vi.fn();

    // 1. Oversized args (> 16 KiB) truncated locally by safeJsonPreview even with argsComplete omitted
    const giantPayload = { script: "x".repeat(25_000) };
    const { rerender } = render(
      <ApprovalCard
        approval={{
          id: "ap-local-trunc",
          actionName: "shell.exec",
          status: "pending",
          args: giantPayload,
        }}
        onDecide={onDecide}
      />,
    );
    const allowBtn = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn).toBeDisabled();
    expect(screen.getByTestId("args-incomplete-warning")).toBeInTheDocument();
    fireEvent.click(allowBtn);
    expect(onDecide).not.toHaveBeenCalled();

    // 2. Throwing getter triggers argsPreview.error -> fails closed
    const poisonArgs = {};
    Object.defineProperty(poisonArgs, "boom", {
      enumerable: true,
      get() {
        throw new Error("getter exploded");
      },
    });
    rerender(
      <ApprovalCard
        approval={{
          id: "ap-local-err",
          actionName: "shell.exec",
          status: "pending",
          args: poisonArgs,
        }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
    expect(screen.getByTestId("args-incomplete-warning")).toHaveTextContent(/safely serialized/i);
  });

  it("P1-1: MarkdownView heading slugifier is strictly O(n) linear on 100 KB of '[' and avoids Install / Install / Install-2 ID collisions", () => {
    const adversarialHeading = `# ${"[".repeat(100_000)}`;
    const t0 = performance.now();
    render(<MarkdownView source={adversarialHeading} />);
    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(150);

    const md = ["# Install", "## Install", "## Install-2"].join("\n\n");
    const { container } = render(<MarkdownView source={md} idPrefix="doc" />);
    const headings = Array.from(container.querySelectorAll("h2, h3, h4, h5"));
    const ids = headings.map((h) => h.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toEqual(["doc-install", "doc-install-2", "doc-install-2-2"]);
  });

  it("P1-3: ApprovalCard strips bidi controls from audit.commit CopyButton and disables copy for non-hex commit strings", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const rlo = "\u202E";
    const { rerender } = render(
      <ApprovalCard
        approval={{
          id: "ap-commit-valid",
          actionName: "pkg.install",
          status: "pending",
          args: {},
          requiresAudit: true,
          audit: {
            name: "demo",
            riskLevel: "low",
            scanComplete: true,
            allowedByPolicy: true,
            commit: `${rlo}abcdef1234567890`,
            findings: [],
          },
        }}
        onDecide={vi.fn()}
      />,
    );

    const copyBtn = screen.getByRole("button", { name: "Copy commit hash" });
    expect(copyBtn).not.toBeDisabled();
    fireEvent.click(copyBtn);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("abcdef1234567890"));

    // Non-hex payload disables CopyButton
    rerender(
      <ApprovalCard
        approval={{
          id: "ap-commit-bad",
          actionName: "pkg.install",
          status: "pending",
          args: {},
          requiresAudit: true,
          audit: {
            name: "demo",
            riskLevel: "low",
            scanComplete: true,
            allowedByPolicy: true,
            commit: `abc1234; rm -rf /`,
            findings: [],
          },
        }}
        onDecide={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Copy commit hash" })).toBeDisabled();
  });

  it("P1-4: MermaidDiagram toolbar CopyButton strips bidi controls before writing to clipboard", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const poisonedSource = `flowchart TD\n  A[Start \u202Egpj.exe] --> B[End]`;
    render(<MermaidDiagram source={poisonedSource} />);

    const copyBtn = screen.getByRole("button", { name: "Copy" });
    fireEvent.click(copyBtn);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0]?.[0] ?? "";
    expect(copied).not.toContain("\u202E");
    expect(copied).toBe("flowchart TD\n  A[Start gpj.exe] --> B[End]");
  });

  it("P1-5: TabulaProvider keeps a stable wrapper element when toggling theme='system' <-> theme='washi' so descendants do not remount", async () => {
    const user = userEvent.setup();

    function StatefulChild() {
      const [text, setText] = React.useState("");
      return (
        <input
          aria-label="Persistent field"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      );
    }

    function Harness() {
      const [theme, setTheme] = React.useState<"system" | "washi">("system");
      return (
        <TabulaProvider theme={theme}>
          <button type="button" onClick={() => setTheme((t) => (t === "system" ? "washi" : "system"))}>
            Toggle theme
          </button>
          <StatefulChild />
        </TabulaProvider>
      );
    }

    render(<Harness />);
    const inputBefore = screen.getByLabelText("Persistent field") as HTMLInputElement;
    await user.type(inputBefore, "keep-me");
    expect(inputBefore.value).toBe("keep-me");

    await user.click(screen.getByRole("button", { name: "Toggle theme" }));
    const inputAfter = screen.getByLabelText("Persistent field") as HTMLInputElement;
    expect(inputAfter).toBe(inputBefore);
    expect(inputAfter.value).toBe("keep-me");
  });

  it("P1-6: usePortalContainer resolves custom TabulaProvider.rootEl directly on initial mount even before passive effects apply data-theme", async () => {
    const customRoot = document.createElement("div");
    customRoot.setAttribute("data-testid", "custom-unthemed-root");
    document.body.appendChild(customRoot);

    try {
      render(
        <TabulaProvider theme="sumi" rootEl={customRoot}>
          <Popover open>
            <PopoverTrigger asChild>
              <button type="button">Trigger</button>
            </PopoverTrigger>
            <PopoverContent aria-label="Root-scoped popover">
              <span data-testid="root-portal-body">Inside customRoot</span>
            </PopoverContent>
          </Popover>
        </TabulaProvider>,
      );

      const body = await screen.findByTestId("root-portal-body");
      expect(customRoot.contains(body)).toBe(true);
    } finally {
      customRoot.remove();
    }
  });

  it("P1-7: AppShell closes mobile drawer, clears inert, and restores focus cleanly when viewport crosses lg (1024px)", async () => {
    const user = userEvent.setup();
    let listeners: Array<(ev: MediaQueryListEvent) => void> = [];
    let isDesktop = false;

    const mockMatchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(min-width: 1024px)" ? isDesktop : false,
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: (ev: MediaQueryListEvent) => void) => {
        listeners.push(cb);
      },
      removeEventListener: (_type: string, cb: (ev: MediaQueryListEvent) => void) => {
        listeners = listeners.filter((l) => l !== cb);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    vi.stubGlobal("matchMedia", mockMatchMedia);

    render(
      <AppShell
        sidebar={<nav>Sidebar links</nav>}
        sidebarCollapsed={false}
        onSidebarCollapsedChange={() => {}}
        header={<span>Header</span>}
      >
        <div>Main content</div>
      </AppShell>,
    );

    const [mobileToggle, desktopToggle] = screen.getAllByRole("button", { name: "Toggle navigation" });
    await user.click(mobileToggle!);

    const main = document.querySelector('[data-slot="app-shell-main"]') as HTMLElement;
    expect(main.hasAttribute("inert")).toBe(true);
    expect(screen.getByRole("dialog", { name: "Navigation" })).toBeInTheDocument();

    // Simulate widening viewport past lg (1024px)
    isDesktop = true;
    await act(async () => {
      for (const listener of [...listeners]) {
        listener({ matches: true, media: "(min-width: 1024px)" } as MediaQueryListEvent);
      }
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    });
    expect(main.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(desktopToggle);
  });

  it("P1-8: AccordionTrigger hover keeps >= 4.5:1 AA contrast across all 10 modes (including Sumi on background and card)", () => {
    render(
      <Accordion type="single" collapsible>
        <AccordionItem value="a">
          <AccordionTrigger>Section Title</AccordionTrigger>
          <AccordionContent>Body</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );
    const trigger = screen.getByRole("button", { name: "Section Title" });
    expect(trigger.className).not.toContain("hover:text-primary");
    expect(trigger.className).toContain("text-foreground");

    // Mathematical contrast proof across all 10 canonical modes for foreground over accent/50 composited on background & card
    const palettesJson = webPalettesJson as unknown as {
      modes: Record<string, { colors?: Record<string, string>; tokens?: Record<string, string> }>;
    };
    const modeEntries = Object.entries(palettesJson.modes);
    expect(modeEntries.length).toBe(10);
    for (const [modeName, mode] of modeEntries) {
      const tok = mode.colors ?? mode.tokens ?? (mode as unknown as Record<string, string>);
      const fg = tok["foreground"]!;
      const accent = tok["accent"]!;
      for (const baseKey of ["background", "card"] as const) {
        const base = tok[baseKey]!;
        const hoverBg = composite50Over(accent, base);
        const ratio = contrastRatio(fg, hoverBg);
        expect(ratio, `${modeName} foreground on accent/50 over ${baseKey}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("P1-9: ChartContainer forwards consumer id to the wrapper DOM element while preserving data-chart", () => {
    render(
      <ChartContainer id="revenue-chart" config={{ rev: { label: "Rev", color: "#0071E3" } }}>
        <svg />
      </ChartContainer>,
    );
    const el = document.getElementById("revenue-chart");
    expect(el).not.toBeNull();
    expect(el?.getAttribute("data-slot")).toBe("chart");
    expect(el?.getAttribute("data-chart")).toBe("chart-revenue-chart");
  });

  it("P1-11: MarkdownView truncation notice uses deterministic en-US formatting ('100,000') regardless of locale", () => {
    const oversized = "a".repeat(100_050);
    render(<MarkdownView source={oversized} />);
    expect(screen.getByRole("status")).toHaveTextContent("Content truncated at 100,000 characters.");
  });
});
