import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  Button,
  Checkbox,
  Combobox,
  CommandPalette,
  DatePicker,
  FileDropzone,
  Input,
  MultiSelect,
  ProgressBar,
  RadioGroup,
  RadioGroupItem,
  TabulaProvider,
  isSafeNavigationHref,
} from "../src/index.ts";
import {
  ApprovalCard,
  FileTree,
  FlagshipComposer,
  MarkdownView,
  QuestionCard,
} from "../src/ai.ts";
import { AudioPlayer, VideoPlayer } from "../src/media.ts";
import {
  MAX_MERMAID_FALLBACK_PREVIEW_CHARS,
  MERMAID_SOURCE_LIMIT,
  MermaidDiagram,
  renderSafeSvgToReact,
  sanitizeMermaidSvgStyle,
} from "../src/mermaid.ts";
import { DisplayProfileStudio } from "../src/studio.ts";
import { UiGalleryPage } from "../src/gallery/index.ts";

const REACT_ROOT = path.resolve(import.meta.dirname, "..");

/** Recursively collects all reachable ESM chunk contents starting from a dist entry file. */
function collectReachableDistGraph(entryRelPath: string): string {
  const distDir = path.join(REACT_ROOT, "dist");
  const visited = new Set<string>();
  const chunks: string[] = [];

  const visit = (relPath: string) => {
    const norm = relPath.replace(/^\.\//, "");
    if (visited.has(norm)) return;
    const fullPath = path.join(distDir, norm);
    if (!fs.existsSync(fullPath)) return;
    visited.add(norm);
    const text = fs.readFileSync(fullPath, "utf8");
    chunks.push(text);
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.\/[^"']+\.js)["']\s*\)?/g)) {
      if (m[1]) visit(m[1]);
    }
  };

  visit(entryRelPath);
  return chunks.join("\n");
}

describe("Wave C Slice 2 — P0-1, P1-1, P1-4, P1-6..25 Regression Suite", () => {
  it("P0-1 & P1-1: dist/gallery.js has ZERO recharts/mermaid edges and dist/ai.js has ZERO mermaid edges; opt-in injection works cleanly", () => {
    const galleryGraph = collectReachableDistGraph("gallery.js");
    expect(galleryGraph).not.toMatch(/(?:from|import\s*\()\s*["']recharts(?:\/[^"']*)?["']/);
    expect(galleryGraph).not.toMatch(/(?:from|import\s*\()\s*["']mermaid(?:\/[^"']*)?["']/);

    const aiGraph = collectReachableDistGraph("ai.js");
    expect(aiGraph).not.toMatch(/(?:from|import\s*\()\s*["']mermaid(?:\/[^"']*)?["']/);

    // UiGalleryPage without chartsSection renders clean opt-in guidance
    const { rerender } = render(
      <TabulaProvider>
        <UiGalleryPage />
      </TabulaProvider>,
    );
    expect(screen.getByText(/Charts & Diagrams \(Optional Peers?\)/i)).toBeTruthy();

    // UiGalleryPage with injected chartsSection renders it cleanly
    rerender(
      <TabulaProvider>
        <UiGalleryPage chartsSection={<div data-testid="injected-charts">Custom Charts</div>} />
      </TabulaProvider>,
    );
    expect(screen.getByTestId("injected-charts")).toBeTruthy();

    // MarkdownView without mermaidRenderer falls back to CodeBlock
    const md = "```mermaid\ngraph TD\n  A --> B\n```";
    const { rerender: rerenderMd } = render(
      <TabulaProvider>
        <MarkdownView source={md} />
      </TabulaProvider>,
    );
    expect(screen.queryByTestId("custom-mermaid-renderer")).toBeNull();
    expect(screen.getByText(/A --> B/)).toBeTruthy();

    // MarkdownView with TabulaProvider mermaidRenderer injects cleanly
    const StubMermaid = ({ source }: { source: string }) => (
      <div data-testid="custom-mermaid-renderer">{source}</div>
    );
    rerenderMd(
      <TabulaProvider mermaidRenderer={StubMermaid}>
        <MarkdownView source={md} />
      </TabulaProvider>,
    );
    expect(screen.getByTestId("custom-mermaid-renderer").textContent).toContain("A --> B");
  });

  it("P1-9: @tabula-ui/react/lib is directive-free (RSC-safe), zero React import, and exports pure helpers + isSafeNavigationHref on root", async () => {
    const libDist = fs.readFileSync(path.join(REACT_ROOT, "dist/lib.js"), "utf8");
    expect(libDist.startsWith('"use client";')).toBe(false);
    expect(libDist).not.toMatch(/from\s+["']react["']/);
    const mod = await import("../dist/lib.js");
    expect(typeof mod.cn).toBe("function");
    expect(typeof mod.isSafeLinkHref).toBe("function");
    expect(typeof mod.isSafeNavigationHref).toBe("function");
    expect(typeof mod.stripBidiOverrides).toBe("function");
    expect(typeof mod.shouldIgnoreEnterForIme).toBe("function");
    expect(Array.isArray(mod.PAIRED_THEMES)).toBe(true);
    expect(typeof isSafeNavigationHref).toBe("function");
  });

  it("P1-4, P1-19, P1-20: Mermaid inlines safe presentation styles with zero live <style> tags, avoids SSR hydration mismatch, and enforces source cap before preprocessing", () => {
    // Scoped presentation sanitizer preserves safe fills/strokes and blocks injection vectors
    const rawCss = `
      #mmd-1 .node rect { fill: #f6f7f9; stroke: #0071e3; stroke-width: 1.5px; }
      .edgePath path { stroke: #4b5563; fill: url(#grad-1); }
      body { background: url(https://evil.test/leak.png); }
      #mmd-1 .bad { fill: expression(alert(1)); background: url(javascript:alert(1)); }
      @import url("https://evil.test/a.css");
    `;
    const safeCss = sanitizeMermaidSvgStyle(rawCss, "mmd-1");
    expect(safeCss).toContain("#mmd-1 .node rect");
    expect(safeCss).toContain("fill:#f6f7f9");
    expect(safeCss).toContain("#mmd-1 .edgePath path");
    expect(safeCss).toContain("url(#grad-1)");
    expect(safeCss).not.toContain("evil.test");
    expect(safeCss).not.toContain("expression");
    expect(safeCss).not.toContain("@import");
    expect(safeCss).not.toContain("body");

    // renderSafeSvgToReact stamps a component-owned root id, emits ZERO <style> tags into live DOM, and inlines matched + inline presentation styles
    const svgEl = renderSafeSvgToReact(
      `<svg id="mmd-1" viewBox="0 0 100 40"><style>#mmd-1 rect{fill:#f6f7f9;stroke:#0071e3}</style><rect style="fill:#eef;stroke:#123;background-image:url(https://evil.test/x)" width="80" height="30" /><text>Label</text></svg>`,
    );
    expect(svgEl).not.toBeNull();
    const { container: svgContainer } = render(<>{svgEl}</>);
    const renderedSvg = svgContainer.querySelector("svg") as SVGSVGElement;
    expect(renderedSvg.id).toMatch(/^tb-mmd-scope-/);
    expect(svgContainer.querySelector("style")).toBeNull();
    const rectEl = svgContainer.querySelector("rect") as SVGRectElement;
    expect(rectEl.style.fill).toBeTruthy();
    expect(rectEl.style.stroke).toBeTruthy();

    // P1-19: SSR renderToString with preRenderedSvg renders deterministic <pre> fallback (no DOMParser hydration drift)
    const ssrHtml = renderToString(
      <TabulaProvider>
        <MermaidDiagram
          source="graph TD; A-->B"
          preRenderedSvg='<svg id="m1" viewBox="0 0 10 10"><text>Hi</text></svg>'
        />
      </TabulaProvider>,
    );
    expect(ssrHtml).toContain("graph TD; A--&gt;B");
    expect(ssrHtml).not.toContain('data-testid="mermaid-svg-stage"');

    // P1-20: Oversized source skips rendering and caps fallback <pre> preview with truncation status
    const hugeSource = "A".repeat(MERMAID_SOURCE_LIMIT + 5000);
    render(
      <TabulaProvider>
        <MermaidDiagram source={hugeSource} />
      </TabulaProvider>,
    );
    const notice = screen.getByTestId("mermaid-source-truncated");
    expect(notice.textContent).toContain("truncated");
    const pre = notice.previousElementSibling as HTMLPreElement;
    expect(pre.textContent!.length).toBeLessThanOrEqual(MAX_MERMAID_FALLBACK_PREVIEW_CHARS);
  });

  it("P1-6, P1-12, P1-13: Pure logical coarse ::after centering, forced-colors binary/progress rules, and --border-control on form controls", () => {
    const css = fs.readFileSync(path.join(REACT_ROOT, "src/styles/components.css"), "utf8");
    const themeCss = fs.readFileSync(path.join(REACT_ROOT, "src/styles/theme.css"), "utf8");

    // P1-6: No physical translate(-50%, -50%) mixed with inset-inline-start on coarse ::after
    expect(css).not.toContain("transform: translate(-50%, -50%)");
    expect(css).toContain("margin-inline-start: calc(var(--touch-target-min) / -2);");

    // P1-12: Forced-colors rules cover radio-indicator, progress, progress-indicator, switch-thumb
    const forcedBlock = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(forcedBlock).toContain('[data-slot="radio-indicator"]');
    expect(forcedBlock).toContain('[data-slot="progress-indicator"]');
    expect(forcedBlock).toContain('[data-slot="progress"]');
    expect(forcedBlock).toContain('[data-slot="switch-thumb"]');

    // P1-13: theme.css maps --color-border-control (binary controls) & --color-border-field (text fields)
    expect(themeCss).toContain("--color-border-control:");
    expect(themeCss).toContain("--color-border-field:");
    const { container } = render(
      <TabulaProvider>
        <Input aria-label="Control border input" />
        <Checkbox aria-label="Control border checkbox" />
        <RadioGroup defaultValue="a">
          <RadioGroupItem value="a" aria-label="Option A" />
        </RadioGroup>
        <ProgressBar value={50} label="Progress" />
      </TabulaProvider>,
    );
    expect(container.querySelector('[data-slot="input"]')?.className).toContain("border-border-field");
    expect(container.querySelector('[data-slot="input"]')?.className).not.toContain("focus:border-border-field-focus");
    expect(css).toContain("box-shadow: var(--shadow-field);");
    expect(container.querySelector('[data-slot="checkbox"]')?.className).toContain("border-border-control");
    expect(container.querySelector('[data-slot="radio-item"]')?.className).toContain("border-border-control");
    expect(container.querySelector('[data-slot="radio-indicator"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="progress-indicator"]')).not.toBeNull();
  });

  it("P1-7, P1-8, P1-15, P1-16, P1-25: MultiSelect high-contrast Create row, Safari IME grace, disabled close, focus restore on tag remove, and reopen on click", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <TabulaProvider>
        <MultiSelect
          creatable
          placeholder="Tags"
          value={["a", "b"]}
          onValueChange={onValueChange}
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta" },
          ]}
        />
      </TabulaProvider>,
    );

    const input = screen.getByRole("combobox", { name: "Tags" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Gamma" } });

    // P1-7: Create option uses text-foreground / text-accent-foreground, NOT text-primary
    const createOpt = screen.getByRole("option", { name: /Create "Gamma"/i });
    expect(createOpt.className).not.toContain("text-primary");

    // P1-8: Safari post-compositionend Enter within 50ms MUST NOT commit
    fireEvent.compositionStart(input);
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
    expect(onValueChange).not.toHaveBeenCalled();

    // P1-25: Escape closes, clicking input reopens
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(input);
    expect(input.getAttribute("aria-expanded")).toBe("true");

    // P1-16: Removing focused tag restores focus to surviving sibling remove button (not body)
    const removeAlpha = screen.getByRole("button", { name: "Remove Alpha" });
    removeAlpha.focus();
    fireEvent.click(removeAlpha);
    expect(onValueChange).toHaveBeenCalledWith(["b"]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Beta" }));

    // P1-15: Toggling disabled=true closes popup immediately
    rerender(
      <TabulaProvider>
        <MultiSelect
          disabled
          creatable
          placeholder="Tags"
          value={["b"]}
          onValueChange={onValueChange}
          options={[{ value: "b", label: "Beta" }]}
        />
      </TabulaProvider>,
    );
    expect(screen.getByRole("combobox", { name: "Tags" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("P1-8, P1-15, P1-18: Combobox trigger uses aria-haspopup=dialog (single combobox role on input), Safari IME grace, and closes on disabled", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <TabulaProvider>
        <Combobox
          value=""
          onValueChange={onValueChange}
          ariaLabel="Pick model"
          options={[{ value: "m1", label: "Model One" }]}
        />
      </TabulaProvider>,
    );

    const trigger = screen.getByRole("button", { name: /^Pick model/ });
    expect(trigger.getAttribute("aria-label")).toContain("Select option...");
    expect(trigger.getAttribute("role")).toBeNull();
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");

    fireEvent.click(trigger);
    // Exactly ONE role="combobox" in DOM (the search input)
    const comboboxes = screen.getAllByRole("combobox");
    expect(comboboxes).toHaveLength(1);

    // Safari post-compositionend Enter within 50ms is ignored
    const searchInput = comboboxes[0]!;
    fireEvent.compositionStart(searchInput);
    fireEvent.compositionEnd(searchInput);
    fireEvent.keyDown(searchInput, { key: "Enter", keyCode: 13 });
    expect(onValueChange).not.toHaveBeenCalled();

    // Toggling disabled closes popup immediately
    rerender(
      <TabulaProvider>
        <Combobox
          disabled
          value=""
          onValueChange={onValueChange}
          ariaLabel="Pick model"
          options={[{ value: "m1", label: "Model One" }]}
        />
      </TabulaProvider>,
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("P1-8 & P1-16: CommandPalette honors Safari IME grace and restores focus to opener on close", () => {
    const onSelect = vi.fn();
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <TabulaProvider>
          <button type="button" onClick={() => setOpen(true)}>
            Launch Palette
          </button>
          <CommandPalette
            open={open}
            onOpenChange={setOpen}
            items={[{ id: "run", label: "Run Task", group: "Ops", onSelect }]}
          />
        </TabulaProvider>
      );
    }

    render(<Harness />);
    const launcher = screen.getByRole("button", { name: "Launch Palette" });
    launcher.focus();
    fireEvent.click(launcher);

    const input = screen.getByPlaceholderText("Search...");
    fireEvent.compositionStart(input);
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
    expect(onSelect).not.toHaveBeenCalled();

    // Close via Escape -> focus returns to launcher button (not document.body)
    fireEvent.keyDown(input, { key: "Escape" });
    expect(document.activeElement).toBe(launcher);
  });

  it("P1-15 & P1-16: DatePicker closes on disabled and restores focus to trigger on Clear; FileTree restores focus when focused node is removed", () => {
    const onDateChange = vi.fn();
    const { rerender: rerenderDate } = render(
      <TabulaProvider>
        <DatePicker defaultValue="2026-05-15" onValueChange={onDateChange} />
      </TabulaProvider>,
    );

    const trigger = screen.getByRole("button", { name: /May 15, 2026/i });
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    // Disabled closes popup
    rerenderDate(
      <TabulaProvider>
        <DatePicker disabled defaultValue="2026-05-15" onValueChange={onDateChange} />
      </TabulaProvider>,
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    // Re-enable and click Clear -> focus returns to trigger button
    rerenderDate(
      <TabulaProvider>
        <DatePicker defaultValue="2026-05-15" onValueChange={onDateChange} />
      </TabulaProvider>,
    );
    const clearBtn = screen.getByRole("button", { name: "Clear date" });
    clearBtn.focus();
    fireEvent.click(clearBtn);
    expect(document.activeElement).toBe(trigger);

    // FileTree focus restoration when focused item is removed
    const { container, rerender: rerenderTree } = render(
      <TabulaProvider>
        <FileTree
          nodes={[
            { path: "a.ts", name: "a.ts", kind: "file" },
            { path: "b.ts", name: "b.ts", kind: "file" },
          ]}
        />
      </TabulaProvider>,
    );
    const itemB = container.querySelector<HTMLLIElement>('[data-tree-path="b.ts"]')!;
    itemB.focus();
    expect(document.activeElement).toBe(itemB);

    rerenderTree(
      <TabulaProvider>
        <FileTree nodes={[{ path: "a.ts", name: "a.ts", kind: "file" }]} />
      </TabulaProvider>,
    );
    const itemA = container.querySelector<HTMLLIElement>('[data-tree-path="a.ts"]')!;
    expect(document.activeElement).toBe(itemA);
  });

  it("P1-17: Button asChild keeps stable DOM node & composes both refs across disabled transitions", () => {
    const buttonRef = React.createRef<HTMLButtonElement>();
    const childRef = React.createRef<HTMLAnchorElement>();
    const childClick = vi.fn();

    const { rerender } = render(
      <TabulaProvider>
        <Button asChild ref={buttonRef} disabled={false}>
          <a ref={childRef} href="https://example.com" onClick={childClick}>
            Action Link
          </a>
        </Button>
      </TabulaProvider>,
    );

    const firstNode = childRef.current;
    expect(firstNode).not.toBeNull();
    expect(buttonRef.current as unknown).toBe(firstNode);

    rerender(
      <TabulaProvider>
        <Button asChild ref={buttonRef} disabled>
          <a ref={childRef} href="https://example.com" onClick={childClick}>
            Action Link
          </a>
        </Button>
      </TabulaProvider>,
    );

    // Same exact DOM element (zero remount) and both refs still populated
    expect(childRef.current).toBe(firstNode);
    expect(buttonRef.current as unknown).toBe(firstNode);
    expect(firstNode?.getAttribute("href")).toBeNull();
    fireEvent.click(firstNode!);
    expect(childClick).not.toHaveBeenCalled();
  });

  it("P1-14: TabulaProvider clears provider-owned data-theme when switching to appearance-only mode", () => {
    const host = document.createElement("div");
    const { rerender } = render(
      <TabulaProvider theme="washi" rootEl={host}>
        <span />
      </TabulaProvider>,
    );
    expect(host.getAttribute("data-theme")).toBe("washi");

    rerender(
      <TabulaProvider appearance="dark" rootEl={host}>
        <span />
      </TabulaProvider>,
    );
    expect(host.getAttribute("data-theme")).toBeNull();
    expect(host.getAttribute("data-appearance")).toBe("dark");
  });

  it("P1-10 & P1-11: ApprovalCard displays omittedCount even when findings=[] and latches decision against double-submit; QuestionCard latches synchronously", async () => {
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const { container, rerender } = render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-omit-only",
            status: "pending",
            actionName: "pkg.install",
            args: {},
            requiresAudit: true,
            audit: {
              name: "pkg",
              riskLevel: "medium",
              scanComplete: true,
              allowedByPolicy: true,
              findings: [],
              omittedCount: 7,
            },
          }}
          onDecide={onDecide}
        />
      </TabulaProvider>,
    );

    // P1-10: Never claims "No security findings reported." when omittedCount > 0
    expect(screen.queryByText(/No security findings reported/i)).toBeNull();
    expect(screen.getByTestId("audit-findings-omitted").textContent).toContain("7");

    // P1-11: Double-clicking Approve after Promise resolves (before status updates) must not re-fire
    const allowBtn = container.querySelector<HTMLButtonElement>('button[data-variant="secondary"]')!;
    fireEvent.click(allowBtn);
    await Promise.resolve();
    await Promise.resolve();
    fireEvent.click(allowBtn);
    expect(onDecide).toHaveBeenCalledTimes(1);

    // New approval ID unlocks latch cleanly
    rerender(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-next",
            status: "pending",
            actionName: "pkg.install",
            args: {},
          }}
          onDecide={onDecide}
        />
      </TabulaProvider>,
    );
    const nextApprove = container.querySelector<HTMLButtonElement>('button[data-variant="default"]')!;
    expect(nextApprove.disabled).toBe(false);

    // QuestionCard synchronous latch against rapid double-click
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <TabulaProvider>
        <QuestionCard
          question={{
            id: "q-1",
            text: "Choose mode",
            status: "open",
            options: [{ label: "Fast" }],
          }}
          onSubmit={onSubmit}
        />
      </TabulaProvider>,
    );
    const optBtn = screen.getByRole("button", { name: "Fast" });
    fireEvent.click(optBtn);
    fireEvent.click(optBtn);
    await Promise.resolve();
    fireEvent.click(optBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("P1-21 & P1-22: DisplayProfileStudio does not read storage during SSR render; FlagshipComposer respects enterAction from provider displayProfile and prop", () => {
    const getItem = vi.fn().mockReturnValue(
      JSON.stringify({ schema: "tabula-display-profile.v1", typography: { fontScale: 1.2 } }),
    );
    const mockStorage = { getItem, setItem: vi.fn() };

    renderToString(
      <TabulaProvider>
        <DisplayProfileStudio storage={mockStorage} />
      </TabulaProvider>,
    );
    expect(getItem).not.toHaveBeenCalled();

    // P1-22: Provider displayProfile enterAction="newline" stops plain Enter submit
    const onSubmit = vi.fn();
    const { rerender } = render(
      <TabulaProvider
        displayProfile={{
          schema: "tabula-display-profile.v1",
          composer: { enterAction: "newline" },
        }}
      >
        <FlagshipComposer value="Hello" onChange={() => {}} onSubmit={onSubmit} />
      </TabulaProvider>,
    );
    const textarea = screen.getByRole("textbox", { name: "Message composer" });
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();

    // Explicit prop enterAction="send" overrides provider
    rerender(
      <TabulaProvider
        displayProfile={{
          schema: "tabula-display-profile.v1",
          composer: { enterAction: "newline" },
        }}
      >
        <FlagshipComposer
          value="Hello"
          enterAction="send"
          onChange={() => {}}
          onSubmit={onSubmit}
        />
      </TabulaProvider>,
    );
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("P1-23 & P1-24: FileDropzone filters accept & enforces multiple=false on drop; AudioPlayer & VideoPlayer sync playing state from native play/pause/error events", () => {
    const onFilesSelected = vi.fn();
    render(
      <TabulaProvider>
        <FileDropzone
          accept="image/*,.md"
          multiple={false}
          onFilesSelected={onFilesSelected}
        />
      </TabulaProvider>,
    );

    const dropzone = screen.getByRole("button", { name: /Drop files here/i });
    const badFile = new File(["bin"], "archive.zip", { type: "application/zip" });
    const img1 = new File(["png1"], "photo1.png", { type: "image/png" });
    const img2 = new File(["png2"], "photo2.png", { type: "image/png" });

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [badFile, img1, img2] },
    });
    expect(onFilesSelected).toHaveBeenCalledTimes(1);
    expect(onFilesSelected).toHaveBeenCalledWith([img1]);

    // P1-24: Native play/pause/error events sync data-playing on AudioPlayer & VideoPlayer
    const { container } = render(
      <TabulaProvider>
        <AudioPlayer src="https://example.com/clip.mp3" title="Clip" />
        <VideoPlayer src="https://example.com/demo.mp4" title="Demo" />
      </TabulaProvider>,
    );

    const audioWrap = container.querySelector('[data-testid="ai-audio-player"]')!;
    const audioEl = container.querySelector("audio")!;
    fireEvent.play(audioEl);
    expect(audioWrap.getAttribute("data-playing")).toBe("true");
    fireEvent.pause(audioEl);
    expect(audioWrap.getAttribute("data-playing")).toBe("false");
    fireEvent.play(audioEl);
    fireEvent.error(audioEl);
    expect(audioWrap.getAttribute("data-playing")).toBe("false");

    const videoWrap = container.querySelector('[data-testid="ai-video-player"]')!;
    const videoEl = container.querySelector("video")!;
    fireEvent.play(videoEl);
    expect(videoWrap.getAttribute("data-playing")).toBe("true");
    fireEvent.pause(videoEl);
    expect(videoWrap.getAttribute("data-playing")).toBe("false");
    fireEvent.play(videoEl);
    fireEvent.error(videoEl);
    expect(videoWrap.getAttribute("data-playing")).toBe("false");
  });
});
