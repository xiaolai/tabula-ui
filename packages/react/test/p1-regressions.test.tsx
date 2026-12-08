import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Dropdown,
  FormField,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Slider,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TabulaProvider,
  Textarea,
} from "../src/index.ts";
import { ApprovalCard, ComposerOptionMenu, type ApprovalCardItem } from "../src/ai.ts";
import { DisplayProfileStudio } from "../src/studio.ts";

describe("P1-01: FormField context wiring & no dangling aria-describedby", () => {
  it("wires id, aria-describedby, aria-invalid, and aria-required to plain ReactNode children", () => {
    render(
      <FormField label="Workspace Name" required hint="Public handle" error="Already taken">
        <Input placeholder="tabula" />
      </FormField>,
    );

    const input = screen.getByLabelText(/Workspace Name/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");

    // hintId MUST NOT be emitted when error is present (zero dangling IDREF!)
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain("-error");
    expect(describedBy).not.toContain("-hint");
    for (const idRef of describedBy.split(/\s+/).filter(Boolean)) {
      expect(document.getElementById(idRef)).not.toBeNull();
    }
  });

  it("emits hintId only when !error && hint", () => {
    render(
      <FormField label="Bio" hint="Max 120 chars">
        <Textarea />
      </FormField>,
    );

    const textarea = screen.getByLabelText("Bio");
    const describedBy = textarea.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain("-hint");
    expect(document.getElementById(describedBy)).toHaveTextContent("Max 120 chars");
  });

  it("also supports render-prop children with required", () => {
    render(
      <FormField label="Token" required error="Missing token">
        {({ id, describedBy, invalid, required }) => (
          <input id={id} aria-describedby={describedBy} aria-invalid={invalid} aria-required={required} />
        )}
      </FormField>,
    );
    const el = screen.getByLabelText(/Token/i);
    expect(el).toHaveAttribute("aria-invalid", "true");
    expect(el).toHaveAttribute("aria-required", "true");
  });
});

describe("P1-02: ConfirmDialog reset, busy lock, form Enter submit, rejection Alert & i18n", () => {
  it("resets typed phrase when controlled open flips false -> true and handles rejection + i18n", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error("Server refused delete")).mockResolvedValueOnce(undefined);
    const onOpenChange = vi.fn();

    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <TabulaProvider
          messages={{
            confirm: "Delete Forever",
            cancel: "Keep Item",
            typePhraseToConfirm: (p) => `Enter ${p} below`,
          }}
        >
          <button type="button" onClick={() => setOpen((v) => !v)}>
            Toggle
          </button>
          <ConfirmDialog
            open={open}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
            title="Delete Workspace"
            description="This cannot be undone."
            confirmPhrase="DELETE"
            onConfirm={onConfirm}
          />
        </TabulaProvider>
      );
    }

    render(<Harness />);
    expect(screen.getByText("Enter DELETE below")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep Item" })).toBeInTheDocument();

    const confirmBtn = screen.getByRole("button", { name: "Delete Forever" });
    expect(confirmBtn).toBeDisabled();

    const phraseInput = screen.getByPlaceholderText("DELETE");
    await user.type(phraseInput, "DELETE");
    expect(confirmBtn).toBeEnabled();

    // Submit via Enter inside <form> -> catches rejection into inline Alert!
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Server refused delete");
    });

    // Controlled close -> reopen MUST clear typed phrase & error!
    await user.click(screen.getByRole("button", { name: "Keep Item" }));
    await user.click(screen.getByRole("button", { name: "Toggle" }));

    expect(screen.getByPlaceholderText("DELETE")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Delete Forever" })).toBeDisabled();
    expect(screen.queryByText("Server refused delete")).not.toBeInTheDocument();
  });

  it("blocks Escape / close while busy", async () => {
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog
        open={true}
        busy={true}
        onOpenChange={onOpenChange}
        title="Running"
        description="Please wait"
        onConfirm={() => {}}
      />,
    );
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("P1-03: Dropdown & ComposerOptionMenu real Radix roving focus & keyboard footer", () => {
  it("Dropdown uses Radix menu without unfocused aria-activedescendant and selects options", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Dropdown
        label="Model"
        value="fast"
        onSelect={onSelect}
        menuLabel="Choose model"
        options={[
          { value: "fast", label: "Fast" },
          { value: "deep", label: "Deep" },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Model" });
    await user.click(trigger);

    const menu = await screen.findByRole("menu");
    expect(menu).not.toHaveAttribute("aria-activedescendant");

    const deepItem = screen.getByRole("menuitemradio", { name: "Deep" });
    await user.click(deepItem);
    expect(onSelect).toHaveBeenCalledWith("deep");
  });

  it("ComposerOptionMenu renders keyboard-reachable footer and zero unfocused aria-activedescendant", async () => {
    const user = userEvent.setup();
    const onPin = vi.fn();

    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <ComposerOptionMenu
          open={open}
          onOpenChange={setOpen}
          title="Prompts"
          items={[
            { value: "a", label: "Review diff" },
            { value: "b", label: "Write tests" },
          ]}
          onSelect={() => {}}
          footer={
            <button type="button" onClick={onPin}>
              Pin helper
            </button>
          }
          renderTrigger={(triggerProps) => (
            <button type="button" {...triggerProps}>
              Open Prompts
            </button>
          )}
        />
      );
    }

    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open Prompts" }));
    const menu = await screen.findByRole("menu");
    expect(menu).not.toHaveAttribute("aria-activedescendant");

    const pinBtn = screen.getByRole("button", { name: "Pin helper" });
    pinBtn.focus();
    expect(document.activeElement).toBe(pinBtn);
    await user.click(pinBtn);
    expect(onPin).toHaveBeenCalledTimes(1);
  });
});

describe("P1-04: Slider uncontrolled tracking, multi-thumb range, labels & data-disabled", () => {
  it("renders multi-thumb range sliders with aria-valuetext and formatted range badge", () => {
    render(
      <Slider
        label="Budget Range"
        defaultValue={[20, 80]}
        min={0}
        max={100}
        formatValue={(v) => `$${v}`}
      />,
    );

    expect(screen.getByText("$20 – $80")).toBeInTheDocument();
    const thumbs = screen.getAllByRole("slider");
    expect(thumbs).toHaveLength(2);
    expect(thumbs[0]).toHaveAttribute("aria-valuetext", "$20");
    expect(thumbs[1]).toHaveAttribute("aria-valuetext", "$80");
  });

  it("updates displayed value badge when uncontrolled slider changes via keyboard", async () => {
    const user = userEvent.setup();
    render(
      <Slider
        label="Volume"
        defaultValue={[50]}
        min={0}
        max={100}
        step={10}
        formatValue={(v) => `${v}%`}
      />,
    );
    expect(screen.getByText("50%")).toBeInTheDocument();
    const thumb = screen.getByRole("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText("60%")).toBeInTheDocument();
    expect(thumb).toHaveAttribute("aria-valuetext", "60%");
  });

  it("sets data-disabled when disabled", () => {
    const { container } = render(<Slider label="Locked" defaultValue={[40]} disabled />);
    expect(container.querySelector('[data-slot="slider"]')).toHaveAttribute("data-disabled");
  });
});

describe("P1-05: ApprovalCard camelCase VM, 40-cap + omittedCount, double-submit guard, error Alert & unknown risk", () => {
  it("caps 55 findings to 40 BEFORE sort, folds +15 into omittedCount, coerces null severity, guards double-submit & handles circular args", async () => {
    const user = userEvent.setup();
    let resolveDecision!: () => void;
    const onDecide = vi.fn(
      () =>
        new Promise<void>((res) => {
          resolveDecision = res;
        }),
    );

    const circular: Record<string, unknown> = { ok: true, big: BigInt(99) };
    circular["self"] = circular;

    const manyFindings = Array.from({ length: 55 }, (_, i) => ({
      severity: i === 0 ? null : i % 2 === 0 ? "high" : "low",
      title: `Finding ${i}`,
      file: `src/f${i}.ts`,
    }));

    const approval: ApprovalCardItem = {
      id: "ap-1",
      actionName: "pkg.install",
      category: "package",
      requiresAudit: true,
      status: "pending",
      args: circular,
      audit: {
        name: "audit-pkg",
        riskLevel: "unknown",
        scanComplete: true,
        findings: manyFindings,
        omittedCount: 5,
        allowedByPolicy: true,
      },
    };

    render(<ApprovalCard approval={approval} onDecide={onDecide} />);

    // role="group" + aria-labelledby
    const card = screen.getByTestId("approval-card");
    expect(card).toHaveAttribute("role", "group");
    expect(card).toHaveAttribute("aria-labelledby");

    // unknown risk has distinct warn badge + dashed border (not ok/low)
    const seal = screen.getByTestId("approval-risk-seal");
    expect(seal).toHaveAttribute("data-risk-level", "unknown");
    expect(seal.className).toContain("border-dashed");

    // 5 server omitted + 15 client truncated = 20 omitted!
    expect(screen.getByTestId("audit-findings-omitted")).toHaveTextContent("20");

    // Technical details safely serializes circular + BigInt without crashing, and Wave M P0-1 fails closed on cyclic args
    await user.click(screen.getByTestId("approval-technical-details-toggle"));
    const body = screen.getByTestId("approval-technical-details-body");
    expect(body).toHaveTextContent("[Circular]");
    expect(body).toHaveTextContent("99n");
    expect(screen.getByRole("button", { name: "Allow" })).toBeDisabled();

    // Synchronous double-click on a clean, non-cyclic approval fires onDecide ONLY ONCE!
    render(
      <ApprovalCard
        approval={{
          ...approval,
          id: "ap-1-clean",
          args: { pkg: "audit-pkg" },
        }}
        onDecide={onDecide}
      />,
    );
    const cleanAllowBtn = screen.getAllByRole("button", { name: "Allow" })[1]!;
    fireEvent.click(cleanAllowBtn);
    fireEvent.click(cleanAllowBtn);
    expect(onDecide).toHaveBeenCalledTimes(1);

    resolveDecision();
    // Wave C P1-11: ApprovalCard remains latched disabled after resolution until parent updates approval.id/status
    await waitFor(() => expect(cleanAllowBtn).toBeDisabled());
    expect(onDecide).toHaveBeenCalledTimes(1);
  });

  it("renders inline error Alert when onDecide rejects", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockRejectedValue(new Error("Policy engine offline"));
    render(
      <ApprovalCard
        approval={{ id: "ap-2", actionName: "run.cmd", status: "pending", args: { cmd: "ls" } }}
        onDecide={onDecide}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => {
      expect(screen.getByTestId("approval-decision-error")).toHaveTextContent("Policy engine offline");
    });
  });
});

describe("P1-06: DisplayProfileStudio per-mode customFg, injected storage/rootEl, cross-tab & throwing storage fallback", () => {
  it("applies to injected rootEl even when storage.setItem throws, includes platform_dynamic, and syncs on cross-tab storage event", async () => {
    const user = userEvent.setup();
    const targetRoot = document.createElement("div");
    targetRoot.setAttribute("data-theme", "sumi");
    document.body.appendChild(targetRoot);

    const throwingStorage: Pick<Storage, "getItem" | "setItem"> = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    const onChange = vi.fn();
    render(
      <DisplayProfileStudio
        storage={throwingStorage}
        storageKey="custom.profile.key"
        rootEl={targetRoot}
        onChange={onChange}
      />,
    );

    // Per-mode foreground in dark mode uses #F3F4F6, NOT light #111827!
    const fgInput = screen.getByLabelText(/Foreground Override \(dark\)/i) as HTMLInputElement;
    expect(fgInput.value).toBe("#F3F4F6");

    // Auto-remediate & apply still succeeds for the session even though storage throws
    await user.click(screen.getByRole("button", { name: /Auto-Remediate & Apply/i }));
    expect(onChange).toHaveBeenCalled();
    expect(targetRoot.getAttribute("data-display-profile")).toBe("custom");
    expect(screen.getByRole("status")).toHaveTextContent(/storage unavailable/i);

    // Cross-tab storage event updates state
    const remoteProfile = JSON.stringify({
      schema: "tabula-display-profile.v1",
      density: "compact",
      typography: { fontScale: 1.25 },
    });
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "custom.profile.key",
        newValue: remoteProfile,
      }),
    );
    await waitFor(() => {
      expect(targetRoot.style.getPropertyValue("--tb-font-scale")).toBe("1.25");
    });

    targetRoot.remove();
  });
});

describe("P1-07: Table focusable scroll region & 100% data-slot coverage", () => {
  it("renders focusable region wrapper and data-slot on every Table sub-component", () => {
    const { container } = render(
      <Table scrollLabel="Metrics table">
        <TableCaption>Q4 Metrics</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Metric</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Latency</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const scroll = screen.getByRole("region", { name: "Metrics table" });
    expect(scroll).toHaveAttribute("tabindex", "0");
    expect(container.querySelector('[data-slot="table"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="table-header"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="table-body"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="table-row"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="table-head"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="table-cell"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="table-caption"]')).not.toBeNull();
  });
});

describe("P1-08: Button asChild disabled/loading propagation & activation blocking", () => {
  it("propagates aria-disabled, data-disabled, tabIndex=-1 and blocks click/Enter/Space on slotted anchor", () => {
    const onClick = vi.fn();
    render(
      <Button asChild disabled onClick={onClick}>
        <a href="/settings">Settings</a>
      </Button>,
    );

    const link = screen.getByText("Settings");
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("data-disabled", "true");
    expect(link).toHaveAttribute("tabindex", "-1");

    const clickEv = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(clickEv);
    expect(clickEv.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();

    const enterEv = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    link.dispatchEvent(enterEv);
    expect(enterEv.defaultPrevented).toBe(true);
  });

  it("ensures loading overrides caller aria-busy and blocks asChild activation", () => {
    render(
      <Button asChild loading aria-busy={false}>
        <a href="/deploy">Deploy</a>
      </Button>,
    );
    const link = screen.getByText("Deploy");
    expect(link).toHaveAttribute("aria-busy", "true");
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("tabindex", "-1");
  });
});

describe("P1-09: Portals mount inside nearest [data-theme] / [data-tabula-scope] ancestor", () => {
  it("mounts Popover and Dialog portals inside nested [data-theme='nord-dark'] scope instead of document.body", async () => {
    const user = userEvent.setup();
    render(
      <div data-testid="scoped-host" data-theme="nord-dark">
        <Popover>
          <PopoverTrigger asChild>
            <Button>Open Scoped Popover</Button>
          </PopoverTrigger>
          <PopoverContent>Scoped Popover Body</PopoverContent>
        </Popover>

        <Dialog>
          <DialogTrigger asChild>
            <Button>Open Scoped Dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Scoped Dialog Title</DialogTitle>
          </DialogContent>
        </Dialog>

        <Select defaultValue="a">
          <SelectTrigger aria-label="Scoped select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a">Alpha</SelectItem>
          </SelectContent>
        </Select>
      </div>,
    );

    const scopedHost = screen.getByTestId("scoped-host");

    await user.click(screen.getByRole("button", { name: "Open Scoped Popover" }));
    const popBody = await screen.findByText("Scoped Popover Body");
    expect(scopedHost.contains(popBody)).toBe(true);

    await user.click(screen.getByRole("button", { name: "Open Scoped Dialog" }));
    const dlgTitle = await screen.findByText("Scoped Dialog Title");
    expect(scopedHost.contains(dlgTitle)).toBe(true);
  });
});
