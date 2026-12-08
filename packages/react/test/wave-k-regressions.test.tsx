import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  ConfirmDialog,
  OtpSignInView,
  TabulaProvider,
  useTabula,
} from "../src/index.ts";
import { ApprovalCard, MarkdownView, type ApprovalCardItem } from "../src/ai.ts";
import { applyDisplayProfileToDocument } from "../src/studio.ts";
import {
  clearMermaidCache,
  hasDisallowedMermaidResourceSyntax,
  renderMermaidToSvg,
} from "../src/mermaid.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  clearMermaidCache();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("dir");
  document.documentElement.classList.remove("dark");
});

describe("Wave K Slice A — Claude Mermaid @{...} P1 + All 9 Codex React/Docs P1 Regressions", () => {
  it("P1-1 (Claude): Mermaid rejects quoted/escaped YAML keys, backslashes, external URLs, and imageSquare/roundedImage inside @{ ... } blocks", async () => {
    const bypasses = [
      'flowchart TD\n  A@{ "img": "https://evil.example/pixel.png", "shape": "imageSquare" }',
      'flowchart TD\n  A@{ "\\u0069mg": "https://evil.example/u.png" }',
      "flowchart TD\n  A@{ 'icon': 'logos:aws' }",
      'flowchart TD\n  A@{ shape: imageSquare, label: "x" }',
      'flowchart TD\n  A@{ shape: roundedImage, label: "y" }',
      'flowchart TD\n  A@{ label: "https://evil.example/leak" }',
      'flowchart TD\n  A@{ label: "data:image/png;base64,AA==" }',
      'flowchart TD\n  A@{ label: "a\\nb" }',
    ];
    for (const diagram of bypasses) {
      expect(hasDisallowedMermaidResourceSyntax(diagram)).toBe(true);
      expect(await renderMermaidToSvg(diagram)).toBeNull();
    }
    // Benign flowchart v2 shape metadata still passes
    expect(
      hasDisallowedMermaidResourceSyntax('flowchart TD\n  A@{ shape: rect, label: "Safe Node" }'),
    ).toBe(false);
  });

  it("P1-9 (Codex): Mermaid cache key incorporates resolved classic & handDrawn palette tokens so distinct scopes never reuse the wrong SVG", async () => {
    const scopeA = document.createElement("div");
    scopeA.style.setProperty("--primary", "#112233");
    scopeA.style.setProperty("--accent", "#445566");
    scopeA.style.setProperty("--pencil-stroke", "#222222");
    document.body.appendChild(scopeA);

    const scopeB = document.createElement("div");
    scopeB.style.setProperty("--primary", "#aa0022");
    scopeB.style.setProperty("--accent", "#bbccdd");
    scopeB.style.setProperty("--pencil-stroke", "#884400");
    document.body.appendChild(scopeB);

    try {
      let renderCount = 0;
      const sketchRenderer = vi.fn(async () => `<svg><g data-n="${++renderCount}"/></svg>`);

      const classicA = await renderMermaidToSvg("flowchart TD\n  A --> B", {
        look: "classic",
        scopeEl: scopeA,
        sketchRenderer,
      });
      const classicB = await renderMermaidToSvg("flowchart TD\n  A --> B", {
        look: "classic",
        scopeEl: scopeB,
        sketchRenderer,
      });
      expect(sketchRenderer).toHaveBeenCalledTimes(2);
      expect(classicA).not.toBe(classicB);

      const sketchA = await renderMermaidToSvg("flowchart TD\n  A --> B", {
        look: "handDrawn",
        scopeEl: scopeA,
        sketchRenderer,
      });
      const sketchB = await renderMermaidToSvg("flowchart TD\n  A --> B", {
        look: "handDrawn",
        scopeEl: scopeB,
        sketchRenderer,
      });
      expect(sketchRenderer).toHaveBeenCalledTimes(4);
      expect(sketchA).not.toBe(sketchB);
    } finally {
      scopeA.remove();
      scopeB.remove();
    }
  });

  it("P1-3 (Codex): ApprovalCard fails closed (disables Allow & blocks approve) when argsComplete === false or argsOmitted has positive counts", () => {
    const onDecide = vi.fn();
    const incompleteApproval: ApprovalCardItem = {
      id: "ap-args-incomplete",
      actionName: "shell.exec",
      status: "pending",
      args: { cmd: "rm -rf ..." },
      argsComplete: false,
    };
    const { rerender } = render(<ApprovalCard approval={incompleteApproval} onDecide={onDecide} />);
    const allowBtn = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn).toBeDisabled();
    expect(screen.getByTestId("args-incomplete-warning")).toHaveTextContent(/disabled/i);
    fireEvent.click(allowBtn);
    expect(onDecide).not.toHaveBeenCalled();

    rerender(
      <ApprovalCard
        approval={{
          id: "ap-args-omitted",
          actionName: "shell.exec",
          status: "pending",
          args: { script: "..." },
          argsOmitted: { script: 4096 },
        }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Deny" })).not.toBeDisabled();
  });

  it("P1-4 (Codex): OtpSignInView freezes email input while OTP request is pending and binds verify/resend to the accepted requestedEmail", async () => {
    const user = userEvent.setup();
    let resolveReq!: (v: { resend_after: number }) => void;
    const onRequestCode = vi.fn(
      () =>
        new Promise<{ resend_after: number }>((resolve) => {
          resolveReq = resolve;
        }),
    );
    const onVerifyCode = vi.fn(async () => {});

    render(
      <OtpSignInView
        brand="Demo"
        cardTitle="Sign in"
        footerLabel="Footer"
        onRequestCode={onRequestCode}
        onVerifyCode={onVerifyCode}
      />,
    );

    const emailInput = screen.getByLabelText("Email address") as HTMLInputElement;
    await user.type(emailInput, "alice@example.com");
    await user.click(screen.getByTestId("otp-request-submit"));

    // Email input is disabled while request is in flight
    expect(emailInput).toBeDisabled();

    await act(async () => {
      resolveReq({ resend_after: 0 });
      await Promise.resolve();
    });

    const codeInput = await screen.findByLabelText("One-time verification code");
    await user.type(codeInput, "654321");
    await user.click(screen.getByRole("button", { name: "Verify & Sign in" }));
    expect(onVerifyCode).toHaveBeenCalledWith("alice@example.com", "654321");
  });

  it("P1-5 (Codex): ConfirmDialog ignores stale async onConfirm rejections/completions after close and reopen", async () => {
    const user = userEvent.setup();
    let rejectFirst!: (err: Error) => void;
    const firstConfirm = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectFirst = reject;
        }),
    );
    const secondConfirm = vi.fn(async () => {});

    const { rerender } = render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Delete item"
        description="Permanent deletion"
        confirmLabel="Delete"
        onConfirm={firstConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(firstConfirm).toHaveBeenCalledTimes(1);

    // Parent closes then reopens dialog with a fresh action while first promise is still pending
    rerender(
      <ConfirmDialog
        open={false}
        onOpenChange={() => {}}
        title="Delete item"
        description="Permanent deletion"
        confirmLabel="Delete"
        onConfirm={firstConfirm}
      />,
    );
    rerender(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Delete second item"
        description="Second permanent deletion"
        confirmLabel="Delete"
        onConfirm={secondConfirm}
      />,
    );

    await act(async () => {
      rejectFirst(new Error("Stale first error"));
      await Promise.resolve();
    });

    expect(screen.queryByText("Stale first error")).toBeNull();
    expect(screen.getByRole("button", { name: "Delete" })).not.toBeDisabled();
  });

  it("P1-6 (Codex): AppShell immediately clears inert/aria-hidden when sidebar prop is removed while mobile drawer is open", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <AppShell sidebar={<nav>Side</nav>} header={<span>Top</span>}>
        <div>Primary workspace</div>
      </AppShell>,
    );

    await user.click(screen.getByRole("button", { name: "Toggle navigation" }));
    const main = document.querySelector('[data-slot="app-shell-main"]') as HTMLElement;
    expect(main.hasAttribute("inert")).toBe(true);
    expect(main.getAttribute("aria-hidden")).toBe("true");

    // Remove sidebar while drawer is open -> main must IMMEDIATELY unlock
    rerender(
      <AppShell sidebar={null} header={<span>Top</span>}>
        <div>Primary workspace</div>
      </AppShell>,
    );
    expect(main.hasAttribute("inert")).toBe(false);
    expect(main.getAttribute("aria-hidden")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("P1-7 (Codex): Nested TabulaProvider without rootEl scopes to its own local wrapper and NEVER mutates document.documentElement", () => {
    function InnerDirReader() {
      const { dir } = useTabula();
      return <span data-testid="inner-dir">{dir}</span>;
    }

    const { rerender } = render(
      <TabulaProvider theme="washi" dir="ltr">
        <TabulaProvider theme="sumi" dir="rtl" density="compact">
          <InnerDirReader />
        </TabulaProvider>
      </TabulaProvider>,
    );

    // Outer provider owns <html> cleanly; inner provider never clobbers it
    expect(document.documentElement.getAttribute("data-theme")).toBe("washi");
    expect(document.documentElement.getAttribute("dir")).toBe("ltr");
    expect(document.documentElement.getAttribute("data-density")).toBe("balanced");

    // Inner provider scopes declaratively on its own local [data-tabula-scope]
    const innerDir = screen.getByTestId("inner-dir");
    expect(innerDir).toHaveTextContent("rtl");
    const innerScope = innerDir.closest("[data-tabula-scope]") as HTMLElement | null;
    expect(innerScope).not.toBeNull();
    expect(innerScope?.getAttribute("data-theme")).toBe("sumi");
    expect(innerScope?.getAttribute("dir")).toBe("rtl");
    expect(innerScope?.getAttribute("data-density")).toBe("compact");

    // Unmounting nested provider leaves <html> untouched
    rerender(
      <TabulaProvider theme="washi" dir="ltr">
        <div>Only outer</div>
      </TabulaProvider>,
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("washi");
    expect(document.documentElement.getAttribute("dir")).toBe("ltr");
  });

  it("P1-8 (Codex): applyDisplayProfileToDocument validates before mutating and preserves host-owned inline palette tokens", () => {
    const target = document.createElement("div");
    target.style.setProperty("--primary", "#ff0055");
    target.style.setProperty("--card", "#fafafa");

    // 1. Invalid profile returns false WITHOUT erasing host inline tokens
    const invalidOk = applyDisplayProfileToDocument(
      { schema: "tabula-display-profile.v1", typography: { codeScale: 999 } },
      target,
    );
    expect(invalidOk).toBe(false);
    expect(target.style.getPropertyValue("--primary")).toBe("#ff0055");
    expect(target.style.getPropertyValue("--card")).toBe("#fafafa");

    // 2. Valid non-custom profile also does NOT erase host-owned inline palette tokens Tabula never wrote
    const presetOk = applyDisplayProfileToDocument(
      { schema: "tabula-display-profile.v1", density: "compact" },
      target,
    );
    expect(presetOk).toBe(true);
    expect(target.style.getPropertyValue("--primary")).toBe("#ff0055");
    expect(target.style.getPropertyValue("--card")).toBe("#fafafa");

    // 3. Valid custom profile writes Tabula-owned tokens, and switching back clears ONLY those owned tokens
    const customOk = applyDisplayProfileToDocument(
      {
        schema: "tabula-display-profile.v1",
        color: {
          source: "custom",
          appearance: "light",
          custom: { seed: "#0071E3", ground: "paper" },
        },
      },
      target,
    );
    expect(customOk).toBe(true);
    expect(target.getAttribute("data-display-profile")).toBe("custom");

    const backToPreset = applyDisplayProfileToDocument(
      { schema: "tabula-display-profile.v1", density: "balanced" },
      target,
    );
    expect(backToPreset).toBe(true);
    expect(target.getAttribute("data-display-profile")).toBeNull();
  });

  it("P1-10 (Codex): MarkdownView omits target=_blank on #fragment links and generates deterministic collision-safe heading IDs", () => {
    const md = [
      "# Getting Started",
      "Jump to [Overview](#getting-started) or [External](https://example.com) or [中文](#介绍).",
      "## Getting Started",
      "## 介绍",
    ].join("\n\n");

    render(<MarkdownView source={md} />);

    const fragmentLink = screen.getByRole("link", { name: "Overview" });
    const overviewHref = fragmentLink.getAttribute("href") ?? "";
    expect(overviewHref).toMatch(/^#md-.*-getting-started$/);
    expect(fragmentLink).not.toHaveAttribute("target");
    expect(fragmentLink).not.toHaveAttribute("rel");

    const cjkLink = screen.getByRole("link", { name: "中文" });
    const cjkHref = cjkLink.getAttribute("href") ?? "";
    expect(cjkHref).toMatch(/^#md-.*-介绍$/);
    expect(cjkLink).not.toHaveAttribute("target");

    const externalLink = screen.getByRole("link", { name: "External" });
    expect(externalLink).toHaveAttribute("target", "_blank");
    expect(externalLink).toHaveAttribute("rel", "noopener noreferrer");

    const prefix = overviewHref.slice(1, -("getting-started".length));
    expect(document.getElementById(`${prefix}getting-started`)?.tagName).toBe("H2");
    expect(document.getElementById(`${prefix}getting-started-2`)?.tagName).toBe("H3");
    expect(document.getElementById(`${prefix}介绍`)?.tagName).toBe("H3");
  });

  it("P1-11 (Codex): tailwind.css imports @tabula-ui/tokens/tokens.css and README documents full Tailwind v4 & precompiled CSS setup", () => {
    const tailwindCss = fs.readFileSync(path.join(pkgRoot, "src/styles/tailwind.css"), "utf8");
    expect(tailwindCss).toContain('@import "@tabula-ui/tokens/tokens.css";');
    expect(tailwindCss).toContain('@import "./theme.css";');
    expect(tailwindCss).toContain('@import "./components.css";');

    const readme = fs.readFileSync(path.join(pkgRoot, "README.md"), "utf8");
    expect(readme).toContain("@tabula-ui/tokens/tokens.css");
    expect(readme).toContain("@tabula-ui/react/tailwind.css");
  });
});
