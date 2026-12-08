import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Checkbox,
  ProgressBar,
  TabulaProvider,
} from "../src/index.ts";
import {
  ApprovalCard,
  Commit,
  FileTree,
  FlagshipComposer,
  Tool,
  ToolHeader,
} from "../src/ai.ts";
import {
  MermaidDiagram,
  renderSafeSvgToReact,
  sanitizeMermaidSvgStyle,
} from "../src/mermaid.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Wave D Slice A — P0-1 Mermaid CSS Escape + React/Tokens P1 Regressions", () => {
  it("P0-1: Mermaid preRenderedSvg strips spoofed id='root', blocks sibling/functional combinator escapes, emits zero live <style> tags, and inlines matched presentation styles", () => {
    // 1. Direct CSS sanitizer checks: sibling combinators (~, +), pseudo-functional (:has/:is/:where/:not/:host), and root selectors
    const hostileCss = `
      #root ~ * { display: none; }
      #root + div { opacity: 0; }
      #root { visibility: visible; }
      #root:has(rect) { fill: red; }
      #root rect { fill: #f6f7f9; stroke: #0071e3; }
      .edgePath path { stroke: #4b5563; }
      :is(#root, body) rect { fill: red; }
      * { fill: red; }
    `;
    const scoped = sanitizeMermaidSvgStyle(hostileCss, "tb-mmd-safe-1", "root");
    expect(scoped).not.toContain("~");
    expect(scoped).not.toContain("+");
    expect(scoped).not.toContain("#root");
    expect(scoped).not.toContain(":has");
    expect(scoped).not.toContain(":is");
    expect(scoped).not.toContain("display:none");
    expect(scoped).not.toContain("opacity:0");
    expect(scoped).toContain("#tb-mmd-safe-1{visibility:visible}");
    expect(scoped).toContain("#tb-mmd-safe-1 rect");
    expect(scoped).toContain("fill:#f6f7f9");
    expect(scoped).toContain("#tb-mmd-safe-1 .edgePath path");

    // 2. renderSafeSvgToReact ignores spoofed id="root", emits ZERO <style> in live DOM, and inlines #root rect fill directly
    const maliciousSvg = `<svg id="root" viewBox="0 0 100 40"><style>#root ~ * { display: none; } #root + div { visibility: hidden; } #root { display: none; } #root rect { fill: #123456; }</style><rect width="80" height="30" /></svg>`;
    const rendered = renderSafeSvgToReact(maliciousSvg, { scopeId: "tb-mmd-owned-42" });
    expect(rendered).not.toBeNull();
    const { container } = render(
      <div>
        <div id="root">Host App Root</div>
        <div data-testid="host-sibling">Host Sibling</div>
        {rendered}
      </div>,
    );
    const svg = container.querySelector("svg") as SVGSVGElement;
    expect(svg.id).toBe("tb-mmd-owned-42");
    expect(svg.id).not.toBe("root");
    expect(svg.querySelector("style")).toBeNull();
    const rect = svg.querySelector("rect") as SVGRectElement;
    expect(rect.style.fill).toBeTruthy();

    // 3. Full MermaidDiagram component with preRenderedSvg spoofed id="root" uses React useId-backed scope id & zero live <style>
    const { container: diagContainer } = render(
      <TabulaProvider>
        <MermaidDiagram source="graph TD; A-->B" preRenderedSvg={maliciousSvg} />
      </TabulaProvider>,
    );
    const stageSvg = diagContainer.querySelector('[data-testid="mermaid-svg-stage"] svg') as SVGSVGElement;
    expect(stageSvg).not.toBeNull();
    expect(stageSvg.id).not.toBe("root");
    expect(stageSvg.id).toMatch(/^tb-mmd-inline-/);
    expect(stageSvg.querySelector("style")).toBeNull();
    const stageRect = stageSvg.querySelector("rect") as SVGRectElement;
    expect(stageRect.style.fill).toBeTruthy();
  });

  it("Clean-Room & Packaging: packages/react/LICENSE exists with MIT License and package.json includes LICENSE & README.md", () => {
    const licensePath = path.join(pkgRoot, "LICENSE");
    expect(fs.existsSync(licensePath)).toBe(true);
    expect(fs.readFileSync(licensePath, "utf8")).toContain("MIT License");

    const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"));
    expect(pkgJson.files).toContain("LICENSE");
    expect(pkgJson.files).toContain("README.md");
  });

  it("Bidi Hardening: Commit and ToolHeader strip bidirectional override characters from all untrusted strings", () => {
    const rlo = "\u202E";
    render(
      <div>
        <Commit
          sha={`abc${rlo}def1234567890`}
          message={`Fix ${rlo}gpj.exe`}
          author={`Alice ${rlo}Admin`}
          timestamp={`2m ${rlo}ago`}
          defaultOpen
          files={[{ path: `src/${rlo}fdp.sh`, additions: 3, deletions: 1 }]}
        />
        <Tool defaultOpen>
          <ToolHeader name={`shell.${rlo}exec`} summary={`ran ${rlo}cmd`} status="done" />
        </Tool>
        <Tool tone="flat" defaultOpen>
          <ToolHeader name={`flat.${rlo}tool`} summary={`flat ${rlo}summary`} status="done" />
        </Tool>
      </div>,
    );

    const bodyText = document.body.textContent ?? "";
    expect(bodyText).not.toContain(rlo);
    expect(bodyText).toContain("Fix gpj.exe");
    expect(bodyText).toContain("Alice Admin");
    expect(bodyText).toContain("src/fdp.sh");
    expect(bodyText).toContain("shell.exec");
    expect(bodyText).toContain("ran cmd");
    expect(bodyText).toContain("flat.tool");
    expect(bodyText).toContain("flat summary");
  });

  it("ApprovalCard A->B switch race: stale in-flight onDecide resolution/rejection from approval A does not latch or error approval B", async () => {
    const user = userEvent.setup();
    let rejectA!: (err: Error) => void;
    const onDecide = vi.fn(() => new Promise<void>((_, reject) => {
      rejectA = reject;
    }));

    const approvalA = {
      id: "apr-A",
      actionName: "shell.exec",
      status: "pending" as const,
      args: { cmd: "echo A" },
    };
    const approvalB = {
      id: "apr-B",
      actionName: "fs.write",
      status: "pending" as const,
      args: { path: "b.txt" },
    };

    const { rerender } = render(
      <TabulaProvider>
        <ApprovalCard approval={approvalA} onDecide={onDecide} />
      </TabulaProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Allow" }));
    expect(onDecide).toHaveBeenCalledTimes(1);

    // Switch to approval B while A's promise is still in flight
    rerender(
      <TabulaProvider>
        <ApprovalCard approval={approvalB} onDecide={vi.fn()} />
      </TabulaProvider>,
    );

    // Now reject A's stale promise
    await act(async () => {
      rejectA(new Error("stale A failure"));
      await Promise.resolve();
    });

    // Approval B must remain unlocked (buttons enabled) and free of A's error
    expect(screen.getByRole("button", { name: "Allow" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Deny" })).toBeEnabled();
    expect(screen.queryByText(/stale A failure/)).not.toBeInTheDocument();
  });

  it("FlagshipComposer: disabled=true and sending=true always block submit even when canSend=true", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onChange = vi.fn();

    const { rerender } = render(
      <TabulaProvider>
        <FlagshipComposer
          value="Hello world"
          onChange={onChange}
          onSubmit={onSubmit}
          disabled
          canSend
          onAttachFiles={vi.fn()}
        />
      </TabulaProvider>,
    );

    const textarea = screen.getByRole("textbox");
    expect(textarea).toBeDisabled();
    const submitBtn = screen.getByRole("button", { name: /send/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.keyDown(textarea, { key: "Enter" });
    await user.click(submitBtn);
    expect(onSubmit).not.toHaveBeenCalled();

    // Also when sending=true and canSend=true
    rerender(
      <TabulaProvider>
        <FlagshipComposer
          value="Hello world"
          onChange={onChange}
          onSubmit={onSubmit}
          sending
          canSend
        />
      </TabulaProvider>,
    );
    const submitBtnSending = screen.getByRole("button", { name: /send/i });
    expect(submitBtnSending).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("TabulaProvider: clearing explicit theme removes BOTH provider-owned data-theme and data-appearance", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    try {
      const { rerender } = render(
        <TabulaProvider theme="sumi" rootEl={host}>
          <div>child</div>
        </TabulaProvider>,
      );

      await waitFor(() => {
        expect(host.getAttribute("data-theme")).toBe("sumi");
        expect(host.getAttribute("data-appearance")).toBe("dark");
      });

      // Clear explicit theme (appearance omitted -> "system")
      rerender(
        <TabulaProvider rootEl={host}>
          <div>child</div>
        </TabulaProvider>,
      );

      await waitFor(() => {
        expect(host.hasAttribute("data-theme")).toBe(false);
        expect(host.hasAttribute("data-appearance")).toBe(false);
      });
    } finally {
      host.remove();
    }
  });

  it("ProgressBar: honors custom max for ARIA, badge percentage, and RTL-safe logical width fill (zero physical translateX)", () => {
    const { container } = render(<ProgressBar value={100} max={200} label="Upload" showValue />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuemax", "200");
    expect(screen.getByText("50%")).toBeInTheDocument();

    const indicator = container.querySelector('[data-slot="progress-indicator"]') as HTMLElement;
    expect(indicator).not.toBeNull();
    expect(indicator.style.width).toBe("50%");
    expect(indicator.style.transform).toBe("");
  });

  it("Checkbox: uncontrolled defaultChecked='indeterminate' renders minus icon and switches to check on click", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Checkbox defaultChecked="indeterminate" aria-label="Select all" />,
    );

    expect(container.querySelector('[data-icon="indeterminate"]')).not.toBeNull();
    expect(container.querySelector('[data-icon="checked"]')).toBeNull();

    await user.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect(container.querySelector('[data-icon="indeterminate"]')).toBeNull();
    expect(container.querySelector('[data-icon="checked"]')).not.toBeNull();
  });

  it("FileTree: mirrors ArrowLeft/ArrowRight expand and collapse semantics in RTL direction", () => {
    const origGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = origGetComputedStyle(el, pseudo);
      if (el instanceof HTMLElement && el.getAttribute("role") === "tree") {
        return new Proxy(style, {
          get(target, prop) {
            if (prop === "direction") return "rtl";
            const value = Reflect.get(target, prop);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
      }
      return style;
    });

    const nodes = [
      {
        path: "src",
        name: "src",
        kind: "folder" as const,
        children: [{ path: "src/index.ts", name: "index.ts", kind: "file" as const }],
      },
    ];

    const { container } = render(<FileTree nodes={nodes} />);
    const folder = container.querySelector('[data-tree-path="src"]') as HTMLLIElement;
    folder.focus();
    expect(folder).toHaveAttribute("aria-expanded", "false");

    // In RTL, ArrowLeft expands folder
    fireEvent.keyDown(folder, { key: "ArrowLeft" });
    expect(folder).toHaveAttribute("aria-expanded", "true");
    const child = container.querySelector('[data-tree-path="src/index.ts"]') as HTMLLIElement;
    expect(child).toBeInTheDocument();

    // Second ArrowLeft in RTL descends into first child
    fireEvent.keyDown(folder, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(child);

    // ArrowRight in RTL returns to parent folder
    fireEvent.keyDown(child, { key: "ArrowRight" });
    expect(document.activeElement).toBe(folder);

    // ArrowRight on expanded folder in RTL collapses it
    fireEvent.keyDown(folder, { key: "ArrowRight" });
    expect(folder).toHaveAttribute("aria-expanded", "false");
  });

  it("CSS Polish: forced-colors active state for segmented/tabs, 320px DatePicker touch fit, and scoped @layer reduced-motion", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");

    // Forced colors active state for segmented control and tabs
    expect(css).toContain('[data-slot="segmented-item"][aria-checked="true"]');
    expect(css).toContain('[data-slot="tab"][data-state="active"]');

    // 320px DatePicker touch grid fit
    expect(css).toContain("@media (max-width: 23rem)");
    expect(css).toContain(".tb-calendar-grid-row");

    // Reduced-motion scoped inside @layer components (never global *, *::before, *::after)
    const rmIdx = css.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(rmIdx).toBeGreaterThan(-1);
    const rmSlice = css.slice(rmIdx, rmIdx + 600);
    expect(rmSlice).toContain("[data-slot]");
    expect(rmSlice).not.toMatch(/^\s*\*\s*,/m);
  });
});
