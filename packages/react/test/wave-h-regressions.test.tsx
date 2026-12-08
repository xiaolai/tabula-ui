import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  Combobox,
  CommandPalette,
  ConfirmDialog,
  MultiSelect,
  OtpSignInView,
  SecretInput,
  TabulaProvider,
  Textarea,
  safeJsonPreview,
} from "../src/index.ts";
import {
  ApprovalCard,
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  FlagshipComposer,
  MarkdownEditor,
  formatApprovalTimeRemaining,
} from "../src/ai.ts";
import {
  clearMermaidCache,
  renderMermaidToSvg,
  stripMermaidDirectives,
} from "../src/mermaid.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  clearMermaidCache();
});

describe("Wave H Slice 2 — Mermaid P0 + All 14 React/IME/Focus/Ref/Bounds P1 Regressions", () => {
  it("P0-1 & P1-5: peerDependencies enforce mermaid ^12.4.1 & recharts ^3.0.0; Mermaid strips spaced --- frontmatter & %%{}%% in fixed-point loop and fails closed on unclosed fences", async () => {
    const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"));
    expect(pkgJson.peerDependencies.mermaid).toBe("^12.4.1");
    expect(pkgJson.peerDependencies.recharts).toBe("^3.0.0");

    // Spaced opening/closing YAML frontmatter fences + nested directive after frontmatter
    const spacedFrontmatter = [
      "---   ",
      "config:",
      '  themeCSS: "* { background: url(https://evil.example/x) }"',
      "  ---  ",
      "%%{init: {'themeCSS': 'body{display:none}'}}%%",
      "--- \t",
      "title: stacked",
      "--- \t",
      "flowchart TD",
      "  A --> B",
    ].join("\n");

    const cleaned = stripMermaidDirectives(spacedFrontmatter);
    expect(cleaned).toBe("flowchart TD\n  A --> B");
    expect(cleaned).not.toContain("themeCSS");
    expect(cleaned).not.toContain("evil.example");

    // Unclosed leading YAML frontmatter fence fails closed (never invokes renderer)
    const rendererSpy = vi.fn(() => '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
    const unclosed = "--- \nconfig:\n  themeCSS: '* { color: red }'\nflowchart TD\n  A --> B";
    const result = await renderMermaidToSvg(unclosed, {
      look: "handDrawn",
      sketchRenderer: rendererSpy,
    });
    expect(result).toBeNull();
    expect(rendererSpy).not.toHaveBeenCalled();
  });

  it("P1-6: TabulaProvider keeps host snapshot ownership across theme='system' and restores host theme on unmount", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-theme", "nord-dark");
    host.setAttribute("data-appearance", "dark");
    host.classList.add("dark");
    document.body.appendChild(host);

    try {
      const { unmount } = render(
        <TabulaProvider theme="system" rootEl={host}>
          <div>child</div>
        </TabulaProvider>,
      );

      await waitFor(() => {
        expect(host.hasAttribute("data-theme")).toBe(false);
        expect(host.hasAttribute("data-appearance")).toBe(false);
      });

      unmount();

      expect(host.getAttribute("data-theme")).toBe("nord-dark");
      expect(host.getAttribute("data-appearance")).toBe("dark");
      expect(host.classList.contains("dark")).toBe(true);
    } finally {
      host.remove();
    }
  });

  it("P1-8: DatePicker 320px narrow-screen calendar rules use !important in @layer components to beat Tailwind p-3/gap-1", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    const narrowIdx = css.indexOf("@media (max-width: 23rem)");
    expect(narrowIdx).toBeGreaterThan(-1);
    const narrowBlock = css.slice(narrowIdx, narrowIdx + 300);
    expect(narrowBlock).toContain("padding: 0.125rem !important");
    expect(narrowBlock).toContain("gap: 1px !important");
  });

  it("P1-9: Textarea, SecretInput, MultiSelect, and MarkdownEditor preserve React 19 callback-ref cleanup functions", () => {
    const cleanups = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    const refs = cleanups.map((fn) => vi.fn(() => fn));

    const { unmount } = render(
      <TabulaProvider>
        <Textarea ref={refs[0]} aria-label="Bio" />
        <SecretInput ref={refs[1]} aria-label="Token" />
        <MultiSelect
          ref={refs[2]}
          value={[]}
          onValueChange={vi.fn()}
          ariaLabel="Tags"
          options={[{ value: "a", label: "Alpha" }]}
        />
        <MarkdownEditor ref={refs[3]} value="hi" onChange={vi.fn()} />
      </TabulaProvider>,
    );

    for (const r of refs) expect(r).toHaveBeenCalledTimes(1);
    for (const c of cleanups) expect(c).not.toHaveBeenCalled();

    unmount();

    for (const c of cleanups) expect(c).toHaveBeenCalledTimes(1);
  });

  it("P1-10: Combobox and CommandPalette preserve native Home/End text editing in search inputs", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <TabulaProvider>
        <CommandPalette
          open
          onOpenChange={vi.fn()}
          items={[
            { id: "1", label: "One", group: "Actions", onSelect: vi.fn() },
            { id: "2", label: "Two", group: "Actions", onSelect: vi.fn() },
            { id: "3", label: "Three", group: "Actions", onSelect: vi.fn() },
          ]}
        />
      </TabulaProvider>,
    );

    // CommandPalette search input: Home/End must NOT be prevented
    const paletteInput = screen.getByRole("combobox");
    const homeEv = new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true });
    const endEv = new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true });
    const shiftEndEv = new KeyboardEvent("keydown", {
      key: "End",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    paletteInput.dispatchEvent(homeEv);
    paletteInput.dispatchEvent(endEv);
    paletteInput.dispatchEvent(shiftEndEv);
    expect(homeEv.defaultPrevented).toBe(false);
    expect(endEv.defaultPrevented).toBe(false);
    expect(shiftEndEv.defaultPrevented).toBe(false);
    unmount();

    // Combobox search input: open and verify Home/End are NOT prevented
    render(
      <TabulaProvider>
        <Combobox
          value="a"
          onValueChange={vi.fn()}
          ariaLabel="Model"
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta" },
            { value: "c", label: "Gamma" },
          ]}
        />
      </TabulaProvider>,
    );
    await user.click(screen.getByRole("button", { name: /Model/i }));
    const comboSearch = await screen.findByRole("combobox");
    const comboHomeEv = new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true });
    const comboEndEv = new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true });
    comboSearch.dispatchEvent(comboHomeEv);
    comboSearch.dispatchEvent(comboEndEv);
    expect(comboHomeEv.defaultPrevented).toBe(false);
    expect(comboEndEv.defaultPrevented).toBe(false);
  });

  it("P1-11 & P1-12: FlagshipComposer runs IME guard before consumer onKeyDown & continues Enter send; ConfirmDialog guards phrase submit against IME Enter", () => {
    const onSubmit = vi.fn();
    const consumerKeyDown = vi.fn();
    const onConfirm = vi.fn();

    const { unmount } = render(
      <TabulaProvider>
        <FlagshipComposer
          value="Hello"
          onChange={vi.fn()}
          onSubmit={onSubmit}
          onKeyDown={consumerKeyDown}
        />
      </TabulaProvider>,
    );

    const textarea = screen.getByRole("textbox", { name: "Message composer" });
    // During IME composition: Enter must NOT invoke consumerKeyDown or onSubmit
    fireEvent.compositionStart(textarea);
    fireEvent.keyDown(textarea, { key: "Enter", keyCode: 229 });
    expect(consumerKeyDown).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.compositionEnd(textarea);

    // Clean Enter (advance past Safari post-composition grace window)
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 500);
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(consumerKeyDown).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    unmount();

    // ConfirmDialog IME guard: typing phrase and hitting Enter right after compositionEnd does NOT submit
    vi.restoreAllMocks();
    render(
      <TabulaProvider>
        <ConfirmDialog
          open
          onOpenChange={vi.fn()}
          title="Delete workspace"
          description="Confirm deletion"
          confirmPhrase="DELETE"
          onConfirm={onConfirm}
        />
      </TabulaProvider>,
    );
    const phraseInput = screen.getByPlaceholderText("DELETE");
    fireEvent.change(phraseInput, { target: { value: "DELETE" } });
    fireEvent.compositionStart(phraseInput);
    fireEvent.compositionEnd(phraseInput);
    const enterEv = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    phraseInput.dispatchEvent(enterEv);
    expect(enterEv.defaultPrevented).toBe(true);
    fireEvent.submit(phraseInput.closest("form")!);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("P1-13 & P1-14: AppShell skip-link focuses <main tabIndex={-1}> and unmounts duplicate desktop sidebar when mobile sheet opens", async () => {
    const user = userEvent.setup();
    render(
      <TabulaProvider>
        <AppShell
          mainId="main-zone"
          sidebar={<div data-testid="unique-sidebar-item" id="sidebar-nav-only">Nav</div>}
        >
          <div>Page content</div>
        </AppShell>
      </TabulaProvider>,
    );

    const main = document.getElementById("main-zone")!;
    expect(main).toHaveAttribute("tabindex", "-1");
    const skipLink = screen.getByRole("link", { name: /skip to content/i });
    fireEvent.click(skipLink);
    expect(document.activeElement).toBe(main);

    // Initially only 1 sidebar mounted
    expect(screen.getAllByTestId("unique-sidebar-item")).toHaveLength(1);

    // Open mobile drawer -> desktop copy unmounts so still only 1 sidebar in DOM!
    await user.click(screen.getByRole("button", { name: /toggle navigation/i }));
    await waitFor(() => {
      expect(screen.getAllByTestId("unique-sidebar-item")).toHaveLength(1);
    });
  });

  it("P1-15 & P1-16: OtpSignInView uses unique useId() and moves focus on step transitions; ConversationScrollButton moves focus before hiding", async () => {
    const user = userEvent.setup();

    // 1. OtpSignInView unique IDs + focus movement on email -> code -> email
    const onRequestCode = vi.fn(async () => ({ resend_after: 0 }));
    render(
      <div>
        <OtpSignInView
          brand="App A"
          cardTitle="Sign in A"
          footerLabel="Footer A"
          onRequestCode={onRequestCode}
          onVerifyCode={vi.fn(async () => {})}
        />
        <OtpSignInView
          brand="App B"
          cardTitle="Sign in B"
          footerLabel="Footer B"
          onRequestCode={vi.fn(async () => {})}
          onVerifyCode={vi.fn(async () => {})}
        />
      </div>,
    );

    const emailInputs = screen.getAllByLabelText("Email address");
    expect(emailInputs).toHaveLength(2);
    expect(emailInputs[0]!.id).not.toBe(emailInputs[1]!.id);
    expect(emailInputs[0]!.id).not.toBe("otp-email");

    await user.type(emailInputs[0]!, "alex@example.com");
    await user.click(screen.getAllByTestId("otp-request-submit")[0]!);

    const codeInput = await screen.findByLabelText("One-time verification code");
    expect(document.activeElement).toBe(codeInput);

    await user.click(screen.getByRole("button", { name: "Change email" }));
    await waitFor(() => {
      const restoredEmail = screen.getAllByLabelText("Email address")[0]!;
      expect(document.activeElement).toBe(restoredEmail);
    });

    // 2. ConversationScrollButton preserves focus when hiding on click
    function Harness() {
      const [showBtn, setShowBtn] = React.useState(true);
      return (
        <div className="relative">
          <Conversation data-testid="conv-scroll">
            <ConversationContent>
              <div>Message 1</div>
            </ConversationContent>
          </Conversation>
          <ConversationScrollButton visible={showBtn} onClick={() => setShowBtn(false)} />
        </div>
      );
    }

    render(
      <TabulaProvider>
        <Harness />
      </TabulaProvider>,
    );
    const scrollBtn = screen.getByRole("button", { name: "Jump to latest" });
    scrollBtn.focus();
    expect(document.activeElement).toBe(scrollBtn);

    await user.click(scrollBtn);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(screen.getByTestId("conv-scroll"));
  });

  it("P1-17 & P1-18: ApprovalCard fails closed on NaN/Infinity nowProvider; safeJsonPreview bounds huge payloads incrementally before full serialization", async () => {
    // 1. Non-finite nowMs fails closed
    expect(formatApprovalTimeRemaining("2099-01-01T00:00:00Z", Number.NaN)).toEqual({
      label: "Expired",
      expired: true,
    });
    expect(formatApprovalTimeRemaining("2099-01-01T00:00:00Z", Number.POSITIVE_INFINITY)).toEqual({
      label: "Expired",
      expired: true,
    });

    render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-nan",
            actionName: "shell.exec",
            status: "pending",
            args: { cmd: "ls" },
            expiresAt: "2099-01-01T00:00:00Z",
          }}
          nowProvider={() => Number.NaN}
          onDecide={vi.fn()}
        />
      </TabulaProvider>,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
    });

    // 2. safeJsonPreview aborts traversal immediately upon hitting byte/node cap (proves zero full-object walk)
    let getterReads = 0;
    const huge: Record<string, unknown> = {};
    for (let i = 0; i < 50_000; i += 1) {
      Object.defineProperty(huge, `k${i}`, {
        enumerable: true,
        get() {
          getterReads += 1;
          return `value-${i}-padding-text`;
        },
      });
    }
    const t0 = performance.now();
    const res = safeJsonPreview(huge, 512);
    const elapsed = performance.now() - t0;

    expect(res.truncated).toBe(true);
    expect(res.error).toBe(false);
    expect(res.text).toContain("[truncated]");
    expect(getterReads).toBeLessThan(100);
    expect(elapsed).toBeLessThan(100);

    // Shared non-cyclic DAG ref serializes cleanly; true cycle prints [Circular]
    const shared = { a: 1 };
    const dag = safeJsonPreview({ x: shared, y: shared });
    expect(dag.text).not.toContain("[Circular]");
    const cyclic: Record<string, unknown> = { ok: true };
    cyclic.self = cyclic;
    const cycRes = safeJsonPreview(cyclic);
    expect(cycRes.text).toContain("[Circular]");
  });
});
