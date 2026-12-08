import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  Button,
  DatePicker,
  DateRangePicker,
  TabulaProvider,
  getTabulaRootAttributes,
} from "../src/index.ts";
import { getTabulaRootAttributes as getTabulaRootAttributesFromLib } from "../src/lib.ts";
import {
  ApprovalCard,
  QuestionCard,
  type ApprovalCardItem,
} from "../src/ai.ts";
import {
  clearMermaidCache,
  hasDisallowedMermaidResourceSyntax,
  renderMermaidToSvg,
} from "../src/mermaid.ts";
import { UiGalleryPage } from "../src/gallery/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  clearMermaidCache();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("dir");
});

describe("Wave J Slice A — Mermaid P0-1 + Final 8 React/CSS/SSR/A11y P1 Regressions", () => {
  it("P0-1: Mermaid rejects image/icon/HTML-resource/url() node syntax fail-closed BEFORE invoking mermaid.render() or creating Image loads", async () => {
    const blockedDiagrams = [
      'flowchart TD\n  A@{ img: "https://evil.example/track.png", label: "Node" }',
      "flowchart TD\n  A@{\n    img: 'https://evil.example/multiline.png'\n  }",
      'flowchart TD\n  A@{ icon: "logos:aws", label: "Cloud" }',
      'flowchart TD\n  A@{ shape: image, src: "https://evil.example/x.svg" }',
      'flowchart TD\n  A["<img src=https://evil.example/x.png>"]',
      'flowchart TD\n  A[Box]\n  style A fill:url(https://evil.example/bg.svg)',
    ];

    const imageSrcSetter = vi.fn();
    const OriginalImage = globalThis.Image;
    class SpyImage {
      set src(val: string) {
        imageSrcSetter(val);
      }
    }
    vi.stubGlobal("Image", SpyImage as unknown as typeof Image);

    try {
      const sketchRenderer = vi.fn(async () => "<svg></svg>");
      for (const diagram of blockedDiagrams) {
        expect(hasDisallowedMermaidResourceSyntax(diagram)).toBe(true);
        const out = await renderMermaidToSvg(diagram, { sketchRenderer });
        expect(out).toBeNull();
      }
      expect(sketchRenderer).not.toHaveBeenCalled();
      expect(imageSrcSetter).not.toHaveBeenCalled();

      // Safe Mermaid diagram still passes the pre-render syntax gate
      expect(hasDisallowedMermaidResourceSyntax("flowchart TD\n  A[Start] --> B[End]")).toBe(false);
    } finally {
      vi.stubGlobal("Image", OriginalImage);
    }
  });

  it("P1-3: ApprovalCard fails closed when audit.scanComplete is omitted (undefined) on an audit-required action", () => {
    const onDecide = vi.fn();
    const approval: ApprovalCardItem = {
      id: "ap-omitted-scan",
      actionName: "pkg.install",
      category: "package",
      requiresAudit: true,
      status: "pending",
      args: { pkg: "demo" },
      audit: {
        name: "demo",
        riskLevel: "low",
        allowedByPolicy: true,
        findings: [],
        // scanComplete intentionally omitted!
      },
    };
    render(<ApprovalCard approval={approval} onDecide={onDecide} />);

    const allowBtn = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn).toBeDisabled();
    expect(screen.getByTestId("audit-scan-incomplete")).toBeInTheDocument();
    fireEvent.click(allowBtn);
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("P1-4: QuestionCard ignores stale async submit completions after question.id changes and resets draft", async () => {
    const user = userEvent.setup();
    let resolveFirst!: () => void;
    let rejectSecond!: (err: Error) => void;
    const onSubmitFirst = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const onSubmitSecond = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectSecond = reject;
        }),
    );

    const { rerender } = render(
      <QuestionCard
        question={{ id: "q-1", text: "First question?", options: [{ label: "Yes" }], status: "open" }}
        onSubmit={onSubmitFirst}
      />,
    );

    const input1 = screen.getByLabelText("Answer text") as HTMLInputElement;
    await user.type(input1, "old draft");
    await user.click(screen.getByRole("button", { name: "Yes" }));
    expect(onSubmitFirst).toHaveBeenCalledTimes(1);

    // Switch to q-2 while q-1 submit is still in flight
    rerender(
      <QuestionCard
        question={{ id: "q-2", text: "Second question?", options: [{ label: "Proceed" }], status: "open" }}
        onSubmit={onSubmitSecond}
      />,
    );

    // Draft is reset for q-2 and controls are unlocked
    const input2 = screen.getByLabelText("Answer text") as HTMLInputElement;
    expect(input2.value).toBe("");
    await user.type(input2, "new draft");

    // Late resolution of q-1 must NOT lock q-2 or clear q-2's draft
    await act(async () => {
      resolveFirst();
      await Promise.resolve();
    });
    expect(screen.getByRole("button", { name: "Proceed" })).not.toBeDisabled();
    expect(input2.value).toBe("new draft");

    // Start q-2 submit, switch to q-3, then reject q-2 -> q-3 must NOT show q-2's error
    await user.click(screen.getByRole("button", { name: "Proceed" }));
    rerender(
      <QuestionCard
        question={{ id: "q-3", text: "Third question?", options: [{ label: "Confirm" }], status: "open" }}
        onSubmit={vi.fn()}
      />,
    );
    await act(async () => {
      rejectSecond(new Error("Stale q-2 failure"));
      await Promise.resolve();
    });
    expect(screen.queryByText("Stale q-2 failure")).toBeNull();
    expect(screen.getByRole("button", { name: "Confirm" })).not.toBeDisabled();
  });

  it("P1-5: Disabled/loading Button asChild enforces tabIndex=-1 and aria-disabled=true even when slotted child specifies tabIndex={0} and aria-disabled={false}", () => {
    const ssrHtml = renderToStaticMarkup(
      <Button asChild disabled>
        <a href="/secret" tabIndex={0} aria-disabled={false}>
          Disabled link
        </a>
      </Button>,
    );
    expect(ssrHtml).toContain('tabindex="-1"');
    expect(ssrHtml).toContain('aria-disabled="true"');
    expect(ssrHtml).not.toContain('href="/secret"');

    render(
      <Button asChild loading>
        <a href="/loading" tabIndex={0} aria-disabled={false}>
          Loading link
        </a>
      </Button>,
    );
    const el = screen.getByText("Loading link");
    expect(el).toHaveAttribute("tabindex", "-1");
    expect(el).toHaveAttribute("aria-disabled", "true");
    expect(el).not.toHaveAttribute("href");
  });

  it("P1-6: AppShell keeps a single persistent sidebar instance across mobile drawer open/close without resetting uncontrolled state", async () => {
    const user = userEvent.setup();

    function StatefulSidebar() {
      const [query, setQuery] = React.useState("");
      return (
        <input
          aria-label="Nav search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      );
    }

    render(
      <AppShell sidebar={<StatefulSidebar />} header={<span>Header</span>}>
        <div>Main content</div>
      </AppShell>,
    );

    const inputBefore = screen.getByLabelText("Nav search") as HTMLInputElement;
    await user.type(inputBefore, "kept-across-mobile");
    expect(inputBefore.value).toBe("kept-across-mobile");

    // Open mobile drawer -> exact same DOM input & state preserved, modal dialog role active, only 1 instance
    const openBtn = screen.getByRole("button", { name: "Toggle navigation" });
    await user.click(openBtn);
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.querySelectorAll('input[aria-label="Nav search"]')).toHaveLength(1);
    const inputDuring = screen.getByLabelText("Nav search") as HTMLInputElement;
    expect(inputDuring).toBe(inputBefore);
    expect(inputDuring.value).toBe("kept-across-mobile");

    // Type more inside mobile drawer, then press Escape to close -> state STILL preserved and focus returns to trigger
    await user.type(inputDuring, "-2");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    });
    expect(document.querySelectorAll('input[aria-label="Nav search"]')).toHaveLength(1);
    const inputAfter = screen.getByLabelText("Nav search") as HTMLInputElement;
    expect(inputAfter).toBe(inputBefore);
    expect(inputAfter.value).toBe("kept-across-mobile-2");
    expect(document.activeElement).toBe(openBtn);
  });

  it("P1-7: Empty DatePicker and DateRangePicker clamp initial & reopened view month into [min, max] and disable out-of-bounds month buttons", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <DatePicker placeholder="Future date" min="2035-06-10" max="2035-06-20" />
        <DateRangePicker placeholder="Past range" min="2020-02-05" max="2020-02-15" />
      </div>,
    );

    await user.click(screen.getByRole("button", { name: "Future date" }));
    const futureDialog = await screen.findByRole("dialog", { name: "Future date" });
    expect(futureDialog).toHaveTextContent("June 2035");
    // At least one date cell in the opened grid is enabled and tabbable (tabIndex=0)
    const tabbableFuture = futureDialog.querySelectorAll('button[data-slot="calendar-day"][tabindex="0"]:not([disabled])');
    expect(tabbableFuture.length).toBe(1);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Past range" }));
    const pastDialog = await screen.findByRole("dialog", { name: "Past range" });
    expect(pastDialog).toHaveTextContent("February 2020");
    const tabbablePast = pastDialog.querySelectorAll('button[data-slot="calendar-day"][tabindex="0"]:not([disabled])');
    expect(tabbablePast.length).toBe(1);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
  });

  it("P1-8: components.css includes forced-colors persistent selection and focus-visible distinction for pressed IconButtons", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    expect(css).toContain('[data-slot="icon-button"][aria-pressed="true"]');
    expect(css).toContain('[data-slot="icon-button"][aria-pressed="true"]:focus-visible');
  });

  it("P1-9: getTabulaRootAttributes is exported from index & /lib, and TabulaProvider emits SSR theme/dir attributes on first paint before hydration", () => {
    const attrs = getTabulaRootAttributes({ theme: "nord-dark", dir: "rtl", density: "compact" });
    expect(attrs).toEqual({
      dir: "rtl",
      className: "dark",
      "data-theme": "nord-dark",
      "data-appearance": "dark",
      "data-density": "compact",
      style: { "--tb-density-pad": "0.5rem" },
    });
    expect(getTabulaRootAttributesFromLib({ theme: "washi", dir: "ltr" })).toEqual({
      dir: "ltr",
      "data-theme": "washi",
      "data-appearance": "light",
    });

    const ssrMarkup = renderToStaticMarkup(
      <TabulaProvider theme="nord-dark" dir="rtl">
        <main>First paint</main>
      </TabulaProvider>,
    );
    expect(ssrMarkup).toContain('data-theme="nord-dark"');
    expect(ssrMarkup).toContain('data-appearance="dark"');
    expect(ssrMarkup).toContain('dir="rtl"');
    expect(ssrMarkup).toContain('class="dark"');
    expect(ssrMarkup).toContain("First paint");
  });

  it("P1-13: UiGalleryPage fallback instructions accurately list both recharts and mermaid optional peers", () => {
    render(<UiGalleryPage />);
    const chartsNotice = document.getElementById("cat-charts");
    expect(chartsNotice).not.toBeNull();
    expect(chartsNotice?.textContent).toContain("recharts");
    expect(chartsNotice?.textContent).toContain("mermaid");
    expect(chartsNotice?.textContent).toContain("@tabula-ui/react/gallery-charts");
  });
});
