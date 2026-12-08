import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  CommandPalette,
  DatePicker,
  DateRangePicker,
  Popover,
  PopoverContent,
  PopoverTrigger,
  TabulaProvider,
  isSafeLinkHref,
  isSafeNavigationHref,
} from "../src/index.ts";
import {
  ApprovalCard,
  FlagshipComposer,
  PromptInputModelSelect,
  type ApprovalCardItem,
} from "../src/ai.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.removeAttribute("data-density");
});

describe("Wave I Slice A — React/A11y/Security/Portal/CSS/Clean-Room Regressions", () => {
  it("P1-1: isSafeLinkHref and isSafeNavigationHref allow CJK/RTL Unicode and %HH fragments while rejecting bidi overrides and unsafe delimiters", () => {
    const validFragments = [
      "#介绍",
      "#セクション-1",
      "#섹션_2",
      "#مقدمة",
      "#section-a%20b",
      "#café-résumé",
      "#heading.1:sub",
    ];
    for (const frag of validFragments) {
      expect(isSafeLinkHref(frag)).toBe(frag);
      expect(isSafeNavigationHref(frag)).toBe(frag);
    }

    const invalidFragments = [
      "#",
      "#bad\u202Etext",
      "#bad\u2066isolate",
      "#bad\u061Cmark",
      "#a b",
      "#<script>",
      "#a%2G",
      "#a\"b",
    ];
    for (const frag of invalidFragments) {
      expect(isSafeLinkHref(frag)).toBeNull();
      expect(isSafeNavigationHref(frag)).toBeNull();
    }
  });

  it("P1-2: CommandPalette combobox search input exposes a non-empty accessible name", () => {
    render(
      <CommandPalette
        open
        onOpenChange={() => {}}
        placeholder="Jump to command..."
        items={[{ id: "open", group: "File", label: "Open file", onSelect: () => {} }]}
      />,
    );
    const input = screen.getByRole("combobox");
    expect(input).toHaveAccessibleName("Jump to command...");
  });

  it("P1-3: ApprovalCard fails closed when audit.scanComplete === false even if allowedByPolicy === true", () => {
    const onDecide = vi.fn();
    const approval: ApprovalCardItem = {
      id: "ap-incomplete-scan",
      actionName: "pkg.install",
      category: "package",
      requiresAudit: true,
      status: "pending",
      args: { pkg: "demo" },
      audit: {
        name: "demo",
        riskLevel: "low",
        scanComplete: false,
        findings: [],
        allowedByPolicy: true,
      },
    };
    render(<ApprovalCard approval={approval} onDecide={onDecide} />);

    const allowBtn = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn).toBeDisabled();
    fireEvent.click(allowBtn);
    expect(onDecide).not.toHaveBeenCalled();

    // Deny remains enabled so the operator can still reject the incomplete scan
    const denyBtn = screen.getByRole("button", { name: "Deny" });
    expect(denyBtn).not.toBeDisabled();
  });

  it("P1-5: DatePicker and DateRangePicker popovers expose accessible dialog names", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <DatePicker placeholder="Departure date" />
        <DateRangePicker placeholder="Travel window" />
      </div>,
    );

    await user.click(screen.getByRole("button", { name: "Departure date" }));
    expect(await screen.findByRole("dialog", { name: "Departure date" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Travel window" }));
    expect(await screen.findByRole("dialog", { name: "Travel window" })).toBeInTheDocument();
  });

  it("P1-6: TabulaProvider.portalContainer takes precedence when <html> has data-theme", async () => {
    const customHost = document.createElement("div");
    customHost.setAttribute("data-testid", "custom-portal-host");
    document.body.appendChild(customHost);
    document.documentElement.setAttribute("data-theme", "washi");

    try {
      render(
        <TabulaProvider theme="washi" portalContainer={customHost}>
          <Popover open>
            <PopoverTrigger asChild>
              <button type="button">Open popover</button>
            </PopoverTrigger>
            <PopoverContent aria-label="Scoped popover">
              <span data-testid="scoped-popover-body">Inside custom host</span>
            </PopoverContent>
          </Popover>
        </TabulaProvider>,
      );

      const body = await screen.findByTestId("scoped-popover-body");
      expect(customHost.contains(body)).toBe(true);
    } finally {
      customHost.remove();
    }
  });

  it("P1-7: AppShell preserves uncontrolled desktop sidebar state across collapse/expand while preventing duplicate DOM when mobile drawer opens", async () => {
    const user = userEvent.setup();

    function StatefulSidebar() {
      const [draft, setDraft] = React.useState("");
      return (
        <input
          aria-label="Sidebar filter"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      );
    }

    function Harness() {
      const [collapsed, setCollapsed] = React.useState(false);
      return (
        <AppShell
          sidebar={<StatefulSidebar />}
          sidebarCollapsed={collapsed}
          onSidebarCollapsedChange={setCollapsed}
          header={<span>Header</span>}
        >
          <div>Main content</div>
        </AppShell>
      );
    }

    render(<Harness />);

    const input = screen.getByLabelText("Sidebar filter") as HTMLInputElement;
    await user.type(input, "washi-tokens");
    expect(input.value).toBe("washi-tokens");

    // Collapse desktop sidebar: aside stays mounted (hidden + inert) so input state survives
    const [toggleMobile, toggleDesktop] = screen.getAllByRole("button", {
      name: "Toggle navigation",
    });
    expect(toggleMobile).toBeDefined();
    expect(toggleDesktop).toBeDefined();
    await user.click(toggleDesktop!);
    const aside = document.querySelector('[data-slot="app-shell-sidebar"]') as HTMLElement | null;
    expect(aside).not.toBeNull();
    expect(aside?.hidden).toBe(true);
    expect(aside?.hasAttribute("inert")).toBe(true);

    // Re-expand desktop sidebar: typed state is intact
    await user.click(toggleDesktop!);
    expect(aside?.hidden).toBe(false);
    expect(aside?.hasAttribute("inert")).toBe(false);
    expect((screen.getByLabelText("Sidebar filter") as HTMLInputElement).value).toBe("washi-tokens");

    // Open mobile drawer: desktop aside unmounts so there is still only one sidebar input
    await user.click(toggleMobile!);
    await waitFor(() => {
      expect(document.querySelectorAll('input[aria-label="Sidebar filter"]').length).toBe(1);
    });
  });

  it("P1-8: PromptInputModelSelect works in observed-uncontrolled mode (onOpenChange without open)", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onSelect = vi.fn();
    render(
      <PromptInputModelSelect
        label="Sonnet"
        value="sonnet"
        options={[
          { value: "sonnet", label: "Sonnet" },
          { value: "opus", label: "Opus" },
        ]}
        onSelect={onSelect}
        onOpenChange={onOpenChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Select LLM profile" }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(await screen.findByText("Opus")).toBeInTheDocument();
  });

  it("P1-9: FlagshipComposer file picker onChange filters files through accept pattern", () => {
    const onAttachFiles = vi.fn();
    const { container } = render(
      <FlagshipComposer
        value=""
        onChange={() => {}}
        onSubmit={() => {}}
        onAttachFiles={onAttachFiles}
        accept="image/*,.pdf"
      />,
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();

    const goodPng = new File(["png"], "diagram.png", { type: "image/png" });
    const goodPdf = new File(["pdf"], "spec.pdf", { type: "application/pdf" });
    const badExe = new File(["mz"], "malware.exe", { type: "application/x-msdownload" });

    fireEvent.change(input, { target: { files: [goodPng, badExe, goodPdf] } });
    expect(onAttachFiles).toHaveBeenCalledTimes(1);
    expect(onAttachFiles.mock.calls[0]?.[0].map((f: File) => f.name)).toEqual([
      "diagram.png",
      "spec.pdf",
    ]);

    // When all picked files violate accept, onAttachFiles must NOT be called
    onAttachFiles.mockClear();
    fireEvent.change(input, { target: { files: [badExe] } });
    expect(onAttachFiles).not.toHaveBeenCalled();
  });

  it("P1-10 & P1-15: components.css scopes all menu/option role selectors under Tabula slots, and gallery has zero internal product terms", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    const lines = css.split("\n").map((line) => line.trim());
    for (const line of lines) {
      expect(line).not.toMatch(/^\[role="(option|menuitem|menuitemradio|menuitemcheckbox)"\]/);
    }

    const galleryDir = path.join(pkgRoot, "src/gallery");
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });
    for (const file of walk(galleryDir)) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/\b(platformd|verify-embed)\b/i);
    }
  });
});
