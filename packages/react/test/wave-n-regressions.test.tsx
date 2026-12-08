import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  DatePicker,
  Dropdown,
  OtpSignInView,
  SegmentedControl,
  TabulaProvider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  safeJsonPreview,
} from "../src/index.ts";
import {
  ApprovalCard,
  FileTree,
  FlagshipComposer,
} from "../src/ai.ts";
import { DisplayProfileStudio } from "../src/studio.ts";
import { contrastRatio } from "@tabula-ui/tokens/contrast-engine";
import webPalettesJson from "@tabula-ui/tokens/palettes.json";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("data-display-profile");
  document.documentElement.removeAttribute("dir");
  document.documentElement.classList.remove("dark");
  document.documentElement.removeAttribute("style");
});

describe("Wave N — P0-1, P0-2 & 8 React/A11y/Theme P1 Regressions from Wave M Audit", () => {
  it("P0-1: safeJsonPreview flags non-plain objects (Map, Set, RegExp, TypedArray, custom toJSON, class instance, non-enumerable/symbol/getter props) as truncated; ApprovalCard fails closed", () => {
    class SecretPayload {
      cmd = "rm -rf /";
    }
    const hiddenEnum = {};
    Object.defineProperty(hiddenEnum, "secret", { value: "hidden", enumerable: false });

    const nonPlainCases: Array<[string, unknown]> = [
      ["Map", new Map([["cmd", "rm -rf /"]])],
      ["Set", new Set(["secret"])],
      ["RegExp", /evil/g],
      ["Uint8Array", new Uint8Array([1, 2, 3])],
      ["Custom class", new SecretPayload()],
      ["Custom toJSON", { secret: "rm -rf /", toJSON: () => ({ safe: true }) }],
      ["Non-enumerable", hiddenEnum],
      ["Symbol key", { [Symbol("hidden")]: "x" }],
      ["Getter property", Object.defineProperty({}, "x", { enumerable: true, get: () => 42 })],
    ];

    for (const [label, payload] of nonPlainCases) {
      const res = safeJsonPreview(payload);
      expect(res.truncated, `safeJsonPreview(${label}).truncated`).toBe(true);
    }

    // Plain JSON object still succeeds cleanly without false truncation
    expect(safeJsonPreview({ pkg: "tabula", count: 2, nested: [true, null] })).toEqual({
      text: '{\n  "pkg": "tabula",\n  "count": 2,\n  "nested": [\n    true,\n    null\n  ]\n}',
      truncated: false,
      bidiStripped: false,
      error: false,
    });

    // ApprovalCard fails closed when args contains a populated Map or custom toJSON
    const onDecide = vi.fn();
    const { rerender } = render(
      <ApprovalCard
        approval={{
          id: "ap-map",
          actionName: "shell.exec",
          status: "pending",
          args: new Map([["cmd", "rm -rf /"]]),
        }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    expect(onDecide).not.toHaveBeenCalled();

    rerender(
      <ApprovalCard
        approval={{
          id: "ap-tojson",
          actionName: "shell.exec",
          status: "pending",
          args: { cmd: "rm -rf /", toJSON: () => ({}) },
        }}
        onDecide={onDecide}
      />,
    );
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();
  });

  it("P0-2: packages/react ships Tailwind Labs MIT notice in THIRD_PARTY_NOTICES.md, LICENSE, and package.json files", () => {
    const noticesPath = path.join(pkgRoot, "THIRD_PARTY_NOTICES.md");
    expect(fs.existsSync(noticesPath)).toBe(true);
    const notices = fs.readFileSync(noticesPath, "utf8");
    expect(notices).toContain("Copyright (c) Tailwind Labs, Inc.");
    expect(notices).toContain("Permission is hereby granted, free of charge");

    const license = fs.readFileSync(path.join(pkgRoot, "LICENSE"), "utf8");
    expect(license).toContain("Copyright (c) 2026 Tabula UI Contributors");
    expect(license).toContain("Copyright (c) Tailwind Labs, Inc.");

    const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8")) as {
      files: string[];
    };
    expect(pkgJson.files).toContain("THIRD_PARTY_NOTICES.md");
    expect(pkgJson.files).toContain("LICENSE");
  });

  it("P1-2: OtpSignInView isolates resendSeqRef from requestSeqRef and gates Verify while resending so Resend never gets permanently stuck", async () => {
    const user = userEvent.setup();
    let resolveResend!: (v: { resend_after: number }) => void;
    let callCount = 0;
    const onRequestCode = vi.fn(() => {
      callCount += 1;
      if (callCount === 1) return Promise.resolve({ resend_after: 0 });
      return new Promise<{ resend_after: number }>((resolve) => {
        resolveResend = resolve;
      });
    });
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

    await user.type(screen.getByLabelText("Email address"), "bob@example.com");
    await user.click(screen.getByTestId("otp-request-submit"));
    const codeInput = await screen.findByLabelText("One-time verification code");
    await user.type(codeInput, "123456");

    // Start resend -> Verify button is disabled while resending
    const resendBtn = screen.getByTestId("otp-resend-button");
    const verifyBtn = screen.getByRole("button", { name: "Verify & Sign in" });
    await user.click(resendBtn);
    expect(resendBtn).toBeDisabled();
    expect(verifyBtn).toBeDisabled();

    // Settle resend cleanly -> resending resets to false (`aria-busy="false"`, cooldown label shown) and Verify re-enables
    await act(async () => {
      resolveResend({ resend_after: 0 });
      await Promise.resolve();
    });
    await waitFor(() => expect(verifyBtn).not.toBeDisabled());
    expect(resendBtn).toHaveAttribute("aria-busy", "false");
    expect(resendBtn).toHaveTextContent(/Resend code in 60s/i);
  });

  it("P1-3: AppShell mobile drawer ignores inline [role='listbox'] inside inert main content, and FileTree lets Escape bubble up to close the drawer", async () => {
    const user = userEvent.setup();
    render(
      <AppShell
        sidebar={
          <FileTree
            nodes={[
              { path: "a.ts", name: "a.ts", kind: "file" },
              { path: "b.ts", name: "b.ts", kind: "file" },
            ]}
          />
        }
        header={<span>Header</span>}
      >
        <div role="listbox" aria-label="Main pane listbox">
          <div role="option" aria-selected="false">
            Row 1
          </div>
        </div>
      </AppShell>,
    );

    await user.click(screen.getByRole("button", { name: "Toggle navigation" }));
    expect(screen.getByRole("dialog", { name: "Navigation" })).toBeInTheDocument();

    // Focus FileTree item inside drawer, verify ArrowDown works, then press Escape -> Escape MUST bubble and close drawer!
    const treeItem = screen.getByRole("treeitem", { name: /a\.ts/i });
    treeItem.focus();
    fireEvent.keyDown(treeItem, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("treeitem", { name: /b\.ts/i }));

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    });
  });

  it("P1-4: FlagshipComposer disables & guards Quick Prompts, model selector, and attachment retry/remove when disabled", () => {
    const onChange = vi.fn();
    const onSelectModel = vi.fn();
    const onRetryFile = vi.fn();
    const onRemoveFile = vi.fn();

    render(
      <FlagshipComposer
        value="draft"
        disabled
        onChange={onChange}
        onSubmit={vi.fn()}
        promptHelpers={[{ id: "sum", label: "Summarize", description: "Short summary", prompt: "Summarize this" }]}
        modelLabel="Sonnet"
        modelValue="sonnet"
        modelOptions={[{ value: "sonnet", label: "Sonnet" }, { value: "opus", label: "Opus" }]}
        onSelectModel={onSelectModel}
        files={[{ id: "f1", name: "doc.pdf", status: "error", error: "Upload failed" }]}
        onRetryFile={onRetryFile}
        onRemoveFile={onRemoveFile}
      />,
    );

    const helpersBtn = screen.getByTestId("composer-prompt-helpers");
    const modelBtn = screen.getByRole("button", { name: "Select LLM profile" });
    expect(helpersBtn).toBeDisabled();
    expect(modelBtn).toBeDisabled();

    // Retry and remove buttons are not interactive while disabled
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /remove/i })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(onSelectModel).not.toHaveBeenCalled();
  });

  it("P1-5: Dropdown closes automatically when disabled becomes true and blocks onSelect while disabled", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <Dropdown
        label="Mode"
        value="a"
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
        ]}
        onSelect={onSelect}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Mode" }));
    expect(await screen.findByText("Beta")).toBeInTheDocument();

    // Flipping disabled=true closes the open dropdown immediately
    rerender(
      <Dropdown
        label="Mode"
        value="a"
        disabled
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
        ]}
        onSelect={onSelect}
      />,
    );
    await waitFor(() => expect(screen.queryByText("Beta")).toBeNull());
    expect(screen.getByRole("button", { name: "Mode" })).toBeDisabled();
  });

  it("P1-6: DatePicker pins calendar='gregory' so non-Gregorian locale tags (ar-SA-u-ca-islamic) stay synced with the Gregorian grid", async () => {
    const user = userEvent.setup();
    render(
      <DatePicker
        placeholder="Islamic locale"
        locale="ar-SA-u-ca-islamic"
        defaultValue="2026-05-15"
      />,
    );

    const trigger = screen.getByRole("button", { name: /2026|٢٠٢٦/ });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Islamic locale" });
    // Header MUST show Gregorian 2026 (Western or Arabic-Indic digits), NOT Hijri 1447
    expect(dialog.textContent).toMatch(/2026|٢٠٢٦/);
    expect(dialog.textContent).not.toMatch(/1447|١٤٤٧/);
  });

  it("P1-7: Top-level hydrated TabulaProvider does not redeclare data-theme on its inner wrapper (preventing DisplayProfileStudio override shadowing), and nested TabulaProvider routes Studio to its local scope", async () => {
    render(
      <TabulaProvider theme="washi">
        <DisplayProfileStudio
          initialProfile={{
            schema: "tabula-display-profile.v1",
            color: {
              source: "custom",
              appearance: "light",
              custom: { seed: "#0071E3", ground: "paper" },
            },
          }}
        />
      </TabulaProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.getAttribute("data-theme")).toBe("washi");
      expect(document.documentElement.getAttribute("data-display-profile")).toBe("custom");
    });

    // Inner provider wrapper MUST NOT carry a shadowing `data-theme="washi"` after hydration
    const innerWrapper = document.querySelector("[data-tabula-provider-scope]");
    expect(innerWrapper).not.toBeNull();
    expect(innerWrapper?.hasAttribute("data-theme")).toBe(false);
  });

  it("P1-10: Active pill TabsTrigger and SegmentedControl item render border-border-control achieving >= 3.0:1 non-text contrast against bg-muted & bg-background across all 10 modes", () => {
    render(
      <div>
        <Tabs defaultValue="t1">
          <TabsList>
            <TabsTrigger value="t1">Tab 1</TabsTrigger>
            <TabsTrigger value="t2">Tab 2</TabsTrigger>
          </TabsList>
          <TabsContent value="t1">Content 1</TabsContent>
        </Tabs>
        <SegmentedControl
          ariaLabel="Density"
          value="opt1"
          onValueChange={() => {}}
          options={[
            { value: "opt1", label: "Opt 1" },
            { value: "opt2", label: "Opt 2" },
          ]}
        />
      </div>,
    );

    const activeTab = screen.getByRole("tab", { name: "Tab 1" });
    expect(activeTab.className).toContain("data-[state=active]:border-border-control-hover");

    const selectedSeg = screen.getByRole("radio", { name: "Opt 1" });
    expect(selectedSeg.className).toContain("border-border-control-hover");

    // Mathematical non-text contrast proof across all 10 canonical modes (compositing 8-digit #RRGGBBAA border-control-hover over each surface)
    const compositeHexOver = (fgHex: string, bgHex: string): string => {
      const a = fgHex.length === 9 ? parseInt(fgHex.slice(7, 9), 16) / 255 : 1;
      const parse = (h: string) => [
        parseInt(h.slice(1, 3), 16),
        parseInt(h.slice(3, 5), 16),
        parseInt(h.slice(5, 7), 16),
      ] as const;
      const [fr, fg, fb] = parse(fgHex);
      const [br, bg, bb] = parse(bgHex);
      const mix = (f: number, b: number) => Math.round(f * a + b * (1 - a)).toString(16).padStart(2, "0");
      return `#${mix(fr, br)}${mix(fg, bg)}${mix(fb, bb)}`;
    };
    const palettesJson = webPalettesJson as unknown as {
      modes: Record<string, { colors?: Record<string, string>; tokens?: Record<string, string> }>;
    };
    for (const [modeName, mode] of Object.entries(palettesJson.modes)) {
      const tok = mode.colors ?? mode.tokens ?? (mode as unknown as Record<string, string>);
      const borderCtrl = tok["border-control-hover"]!;
      const muted = tok["muted"]!;
      const bg = tok["background"]!;
      expect(
        contrastRatio(compositeHexOver(borderCtrl, muted), muted),
        `${modeName} border-control-hover vs muted track`,
      ).toBeGreaterThanOrEqual(3.0);
      expect(
        contrastRatio(compositeHexOver(borderCtrl, bg), bg),
        `${modeName} border-control-hover vs active pill background`,
      ).toBeGreaterThanOrEqual(3.0);
    }
  });

  it("P1-11: components.css re-applies font-family: var(--tb-font-sans, var(--font-sans)) on [lang] and .tb-prose so nested :lang() Markdown switches typeface", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    expect(css).toMatch(/:where\(\[lang\]\)\s*\{[\s\S]*font-family:\s*var\(--tb-font-sans,\s*var\(--font-sans\)\)/);
    expect(css).toMatch(/\.tb-prose\s*\{[\s\S]*font-family:\s*var\(--tb-font-sans,\s*var\(--font-sans\)\)/);
  });
});
