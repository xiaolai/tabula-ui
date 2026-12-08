import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import {
  CopyButton,
  Dialog,
  DialogPortal,
  FilterChip,
  Sheet,
  SheetPortal,
  TabulaProvider,
  safeJsonPreview,
} from "../src/index.ts";
import { validateDisplayProfileBrowser } from "../src/studio.ts";
import {
  ApprovalCard,
  InlineCodeCopy,
  QuestionCard,
  Sandbox,
  StackTrace,
} from "../src/ai.ts";
import { contrastRatio } from "@tabula-ui/tokens/contrast-engine";
import webPalettesJson from "@tabula-ui/tokens/palettes.json";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("dir");
  document.documentElement.classList.remove("dark");
});

describe("Wave O — Final Hardening Regressions", () => {
  it("P0-1a: safeJsonPreview flags Date with extra own props/overridden toJSON and Array with named own props while passing clean Date/Array", () => {
    const cleanDate = new Date("2026-06-01T12:00:00.000Z");
    const cleanArr = ["a", "b"];
    const cleanRes = safeJsonPreview({ when: cleanDate, items: cleanArr });
    expect(cleanRes.truncated).toBe(false);
    expect(cleanRes.error).toBe(false);
    expect(cleanRes.text).toContain("2026-06-01T12:00:00.000Z");

    const taintedDate = Object.assign(new Date("2026-06-01T12:00:00.000Z"), {
      hiddenCommand: "rm -rf /",
    });
    expect(safeJsonPreview({ when: taintedDate }).truncated).toBe(true);

    const customToJsonDate = new Date("2026-06-01T12:00:00.000Z");
    Object.defineProperty(customToJsonDate, "toJSON", {
      value: () => "spoofed",
      enumerable: false,
    });
    const customDateRes = safeJsonPreview({ when: customToJsonDate });
    expect(customDateRes.truncated).toBe(true);
    expect(customDateRes.text).toContain("[Custom toJSON]");

    const taintedArr = Object.assign(["safe"], { hiddenFlag: true });
    expect(safeJsonPreview({ items: taintedArr }).truncated).toBe(true);

    const taintedEmptyArr = Object.assign([] as string[], { hiddenFlag: true });
    expect(safeJsonPreview({ items: taintedEmptyArr }).truncated).toBe(true);
  });

  it("P0-1b: ApprovalCard blocks Allow when Date/Array carry extra own props OR when approval.args is mutated in place before click", async () => {
    const onDecide = vi.fn();
    const taintedDate = Object.assign(new Date("2026-06-01T12:00:00.000Z"), { extra: "evil" });
    const { rerender } = render(
      <ApprovalCard
        approval={{
          id: "app-wave-o-1",
          actionName: "deploy",
          status: "pending",
          args: { scheduledAt: taintedDate },
        }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();

    // Mutate args object in place AFTER clean render (same object identity) and click Allow
    const mutableArgs: Record<string, unknown> = { target: "staging" };
    rerender(
      <ApprovalCard
        approval={{
          id: "app-wave-o-2",
          actionName: "deploy",
          status: "pending",
          args: mutableArgs,
        }}
        onDecide={onDecide}
      />,
    );
    const allowBtn = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn).not.toBeDisabled();

    // Mutate in place without re-rendering (injecting circular/tainted field)
    mutableArgs.hidden = Object.assign([], { secret: "x" });
    fireEvent.click(allowBtn);

    await waitFor(() => {
      expect(screen.getByText(/Approval blocked/i)).toBeInTheDocument();
    });
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("P1-2: CopyButton and InlineCodeCopy reset copied state on value change and ignore stale clipboard resolutions", async () => {
    let resolveFirst!: () => void;
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((res) => {
            resolveFirst = res;
          }),
      )
      .mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const onCopied = vi.fn();
    const { rerender } = render(
      <CopyButton value="old-secret" iconOnly={false} onCopied={onCopied} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith("old-secret");

    // Value changes BEFORE slow clipboard write finishes
    rerender(<CopyButton value="new-secret" iconOnly={false} onCopied={onCopied} />);
    await act(async () => {
      resolveFirst();
      await Promise.resolve();
    });

    // Stale completion MUST NOT mark the new value as copied or fire onCopied
    expect(screen.getByRole("button", { name: "Copy" })).toHaveAttribute("data-copied", "false");
    expect(onCopied).not.toHaveBeenCalled();

    // Same stale-resolution guard for InlineCodeCopy
    let resolveInlineFirst!: () => void;
    const writeInline = vi.fn<(text: string) => Promise<void>>().mockImplementationOnce(
      () =>
        new Promise<void>((res) => {
          resolveInlineFirst = res;
        }),
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeInline },
    });
    const inlineRender = render(<InlineCodeCopy code="cmd-old" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy cmd-old" }));
    inlineRender.rerender(<InlineCodeCopy code="cmd-new" />);
    await act(async () => {
      resolveInlineFirst();
      await Promise.resolve();
    });
    expect(screen.getByRole("button", { name: "Copy cmd-new" })).toHaveAttribute(
      "data-copied",
      "false",
    );
  });

  it("P1-3: StackTrace copies only displayed visible frames when internal frames are hidden and labels the button accurately", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <StackTrace
        errorType="TypeError"
        message="Boom"
        showInternal={false}
        frames={[
          { id: "1", fn: "appHandler", file: "src/app.ts", line: 10 },
          { id: "2", fn: "secretInternal", file: "node_modules/internal/core.js", line: 99, internal: true },
        ]}
      />,
    );

    const copyBtn = screen.getByRole("button", { name: "Copy displayed frames" });
    fireEvent.click(copyBtn);

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(copied).toContain("appHandler");
    expect(copied).not.toContain("secretInternal");
  });

  it("P1-4: Sandbox shows omitted-lines banner when truncated and aligns CopyButton payload and label with displayed lines", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const longCode = Array.from({ length: 2050 }, (_, i) => `const line${i + 1} = ${i + 1};`).join("\n");
    render(<Sandbox code={longCode} output="ok" />);

    expect(screen.getByTestId("sandbox-truncated-banner")).toHaveTextContent(/50 lines omitted/i);
    const copyBtn = screen.getByRole("button", { name: "Copy displayed lines" });
    fireEvent.click(copyBtn);

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(copied).toContain("const line2000 = 2000;");
    expect(copied).not.toContain("const line2001 = 2001;");
  });

  it("P1-5: QuestionCard strips bidi override controls from question text, answer, option labels, and option descriptions", () => {
    const rlo = "\u202E";
    const { rerender } = render(
      <QuestionCard
        question={{
          id: "q-bidi-1",
          text: `Deploy ${rlo}gpj.exe?`,
          status: "open",
          options: [
            { label: `Yes ${rlo}safe`, description: `Run ${rlo}script` },
          ],
        }}
        onSubmit={() => {}}
      />,
    );

    const card = screen.getByTestId("question-card");
    expect(card.textContent).not.toContain(rlo);
    const optionBtn = screen.getByRole("button", { name: "Yes safe" });
    expect(optionBtn.getAttribute("title")).toBe("Run script");

    rerender(
      <QuestionCard
        question={{
          id: "q-bidi-1",
          text: `Deploy ${rlo}gpj.exe?`,
          status: "answered",
          answer: `Done ${rlo}ok`,
          options: [],
        }}
        onSubmit={() => {}}
      />,
    );
    const answeredCard = screen.getByTestId("question-card");
    expect(answeredCard.textContent).not.toContain(rlo);
    expect(answeredCard.textContent).toContain("Answered: Done ok");
  });

  it("P1-6: ApprovalCard audit source tooltip strips userinfo credentials, query string tokens, and URL fragments", () => {
    render(
      <ApprovalCard
        approval={{
          id: "app-src-1",
          actionName: "install_plugin",
          status: "pending",
          args: {},
          audit: {
            name: "safe-plugin",
            riskLevel: "low",
            allowedByPolicy: true,
            scanComplete: true,
            sourceUrl: "https://alice:topsecret@github.com/org/repo?token=ghp_12345#section-2",
            findings: [],
          },
        }}
        onDecide={() => {}}
      />,
    );

    const sourceEl = screen.getByTestId("audit-source-host");
    expect(sourceEl.textContent).toBe("github.com");
    const tooltip = sourceEl.getAttribute("title") ?? "";
    expect(tooltip).toBe("https://github.com/org/repo");
    expect(tooltip).not.toContain("alice");
    expect(tooltip).not.toContain("topsecret");
    expect(tooltip).not.toContain("ghp_12345");
    expect(tooltip).not.toContain("section-2");
  });

  it("P1-10: Direct DialogPortal and SheetPortal resolve nearest scoped theme container automatically", async () => {
    render(
      <div>
        <div data-theme="nord-dark" data-testid="scoped-dialog-host">
          <Dialog open>
            <DialogPortal>
              <div data-testid="direct-dialog-portal-child">Scoped Dialog</div>
            </DialogPortal>
          </Dialog>
        </div>
        <div data-theme="dracula-dark" data-testid="scoped-sheet-host">
          <Sheet open>
            <SheetPortal>
              <div data-testid="direct-sheet-portal-child">Scoped Sheet</div>
            </SheetPortal>
          </Sheet>
        </div>
      </div>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("scoped-dialog-host")).toContainElement(
        screen.getByTestId("direct-dialog-portal-child"),
      );
      expect(screen.getByTestId("scoped-sheet-host")).toContainElement(
        screen.getByTestId("direct-sheet-portal-child"),
      );
    });
  });

  it("P1-11: TabulaProvider preserves explicit appearance='dark'|'light' when theme='system' (matching getTabulaRootAttributes)", async () => {
    const { rerender, unmount } = render(
      <TabulaProvider theme="system" appearance="dark">
        <div>hello</div>
      </TabulaProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
      expect(document.documentElement.getAttribute("data-appearance")).toBe("dark");
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    });

    rerender(
      <TabulaProvider theme="system" appearance="light">
        <div>hello</div>
      </TabulaProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
      expect(document.documentElement.getAttribute("data-appearance")).toBe("light");
      expect(document.documentElement.classList.contains("dark")).toBe(false);
    });

    unmount();
    expect(document.documentElement.hasAttribute("data-appearance")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("P1-13: FilterChip selected uses border-border-control-hover achieving >= 3.0:1 non-text contrast across all 10 modes", () => {
    render(
      <FilterChip selected showCheck={false}>
        Active Filter
      </FilterChip>,
    );
    const chip = screen.getByRole("button", { name: "Active Filter" });
    expect(chip.className).toContain("border-border-control-hover");

    const compositeHexOver = (fgHex: string, bgHex: string): string => {
      const a = fgHex.length === 9 ? parseInt(fgHex.slice(7, 9), 16) / 255 : 1;
      const parse = (h: string) =>
        [
          parseInt(h.slice(1, 3), 16),
          parseInt(h.slice(3, 5), 16),
          parseInt(h.slice(5, 7), 16),
        ] as const;
      const [fr, fg, fb] = parse(fgHex);
      const [br, bg, bb] = parse(bgHex);
      const mix = (f: number, b: number) =>
        Math.round(f * a + b * (1 - a))
          .toString(16)
          .padStart(2, "0");
      return `#${mix(fr, br)}${mix(fg, bg)}${mix(fb, bb)}`;
    };

    const palettesJson = webPalettesJson as unknown as {
      modes: Record<string, { colors?: Record<string, string>; tokens?: Record<string, string> }>;
    };
    for (const [modeName, mode] of Object.entries(palettesJson.modes)) {
      const tok = mode.colors ?? mode.tokens ?? (mode as unknown as Record<string, string>);
      const borderCtrl = tok["border-control-hover"]!;
      const card = tok["card"]!;
      const bg = tok["background"]!;
      expect(
        contrastRatio(compositeHexOver(borderCtrl, card), card),
        `${modeName} FilterChip selected border vs card`,
      ).toBeGreaterThanOrEqual(3.0);
      expect(
        contrastRatio(compositeHexOver(borderCtrl, bg), bg),
        `${modeName} FilterChip selected border vs background`,
      ).toBeGreaterThanOrEqual(3.0);
    }
  });

  it("P1-15: validateDisplayProfileBrowser enforces bounded size/cycle/depth caps BEFORE calling JSON.stringify or TextEncoder", () => {
    const stringifySpy = vi.spyOn(JSON, "stringify");

    // 1. Oversized string rejected before TextEncoder/JSON.parse
    const hugeStr = "a".repeat(20_000);
    const strRes = validateDisplayProfileBrowser(hugeStr);
    expect(strRes.ok).toBe(false);
    expect(strRes.errors[0]).toMatch(/16 KiB/i);
    expect(stringifySpy).not.toHaveBeenCalled();

    // 2. Oversized JS object rejected by bounded pre-check WITHOUT calling JSON.stringify
    const hugeObj = {
      schema: "tabula-display-profile.v1",
      color: {
        source: "preset",
        appearance: "light",
        preset: { id: "x".repeat(20_000) },
      },
    };
    const objRes = validateDisplayProfileBrowser(hugeObj as never);
    expect(objRes.ok).toBe(false);
    expect(objRes.errors[0]).toMatch(/16 KiB/i);
    expect(stringifySpy).not.toHaveBeenCalled();

    // 3. Circular object rejected by bounded pre-check WITHOUT calling JSON.stringify
    const cyclic: Record<string, unknown> = { schema: "tabula-display-profile.v1" };
    cyclic.self = cyclic;
    const cycRes = validateDisplayProfileBrowser(cyclic as never);
    expect(cycRes.ok).toBe(false);
    expect(cycRes.errors[0]).toMatch(/Circular/i);
    expect(stringifySpy).not.toHaveBeenCalled();
  });
});
