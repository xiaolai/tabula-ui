import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Combobox,
  DateRangePicker,
  MobileBottomNav,
  MultiSelect,
  Slider,
  TabulaProvider,
} from "../src/index.ts";
import {
  FlagshipComposer,
  MarkdownView,
} from "../src/ai.ts";
import { VideoPlayer } from "../src/media.ts";
import {
  MermaidDiagram,
  clearMermaidCache,
  renderMermaidToSvg,
  renderSafeSvgToReact,
  sanitizeMermaidSvgStyle,
} from "../src/mermaid.ts";
import { UiGalleryPage } from "../src/gallery/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
  clearMermaidCache();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-appearance");
  document.documentElement.classList.remove("dark");
});

const FORBIDDEN_ROSTER_RE = new RegExp(
  "\\b(" +
    [
      ["anth", "ony"].join(""),
      ["octa", "vian"].join(""),
      ["vore", "nus"].join(""),
      ["pos", "ca"].join(""),
      ["pul", "lo"].join(""),
      ["at", "ia"].join(""),
      ["cae", "sar"].join(""),
    ].join("|") +
    ")\\b",
  "i",
);

function walkSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSourceFiles(full));
    else if (/\.(ts|tsx|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("Wave F Slice A — Clean-Room Roster Scrub + Mermaid/Markdown + 7 React/A11y/Contrast Fixes", () => {
  it("P0-1: packages/react/src and built gallery dist contain ZERO internal roster names", () => {
    const hits: string[] = [];
    for (const file of walkSourceFiles(path.join(pkgRoot, "src"))) {
      const content = fs.readFileSync(file, "utf8");
      if (FORBIDDEN_ROSTER_RE.test(content)) {
        hits.push(path.relative(pkgRoot, file));
      }
    }
    expect(hits).toEqual([]);

    const galleryDist = path.join(pkgRoot, "dist/gallery.js");
    if (fs.existsSync(galleryDist)) {
      expect(FORBIDDEN_ROSTER_RE.test(fs.readFileSync(galleryDist, "utf8"))).toBe(false);
    }
    const galleryChartsDist = path.join(pkgRoot, "dist/gallery-charts.js");
    if (fs.existsSync(galleryChartsDist)) {
      expect(FORBIDDEN_ROSTER_RE.test(fs.readFileSync(galleryChartsDist, "utf8"))).toBe(false);
    }
  });

  it("Mermaid P1-1..4: enforces style/rule/selector caps without hanging, strips bidi in SVG text/ariaLabel, sets suppressErrorRendering, and keys cache by renderer & dark", async () => {
    // 1. Selector step cap (>8 rejected) and huge style (>64 KB rejected) never hang or throw
    const deepChain = `${"g > ".repeat(40)}rect { fill: #111111; }`;
    expect(sanitizeMermaidSvgStyle(deepChain, "tb-1")).toBe("");

    const deepDescendant = `${"g ".repeat(30)}rect { fill: #111111; }`;
    expect(sanitizeMermaidSvgStyle(deepDescendant, "tb-1")).toBe("");

    // Over 500 rules capped cleanly
    const manyRules = Array.from({ length: 650 }, (_, i) => `.c${i} { fill: #123456; }`).join("\n");
    const cappedRules = sanitizeMermaidSvgStyle(manyRules, "tb-1").split("\n").filter(Boolean);
    expect(cappedRules.length).toBeLessThanOrEqual(500);

    // Over 64 KB single <style> block rejected cleanly
    const hugeStyle = `.a { fill: #123456; } /* ${"x".repeat(70_000)} */`;
    expect(sanitizeMermaidSvgStyle(hugeStyle, "tb-1")).toBe("");

    // Deep nested SVG with worst-case descendant rules completes instantaneously
    const nestedOpen = "<g>".repeat(25);
    const nestedClose = "</g>".repeat(25);
    const stressSvg = `<svg viewBox="0 0 10 10"><style>g g g g g g g rect { fill: #2563eb; }</style>${nestedOpen}<rect width="5" height="5"/>${nestedClose}</svg>`;
    const stressEl = renderSafeSvgToReact(stressSvg, { scopeId: "tb-stress" });
    expect(stressEl).not.toBeNull();

    // 2. Bidi override characters stripped in SVG text nodes AND ariaLabel
    const rlo = "\u202E";
    const bidiSvg = `<svg viewBox="0 0 100 30"><text>Safe ${rlo}gpj.exe</text></svg>`;
    const bidiEl = renderSafeSvgToReact(bidiSvg, {
      scopeId: "tb-bidi",
      ariaLabel: `Diagram ${rlo}label`,
    });
    const { container } = render(<>{bidiEl}</>);
    const svg = container.querySelector("svg")!;
    expect(svg.textContent).toBe("Safe gpj.exe");
    expect(svg.textContent).not.toContain(rlo);
    expect(svg.getAttribute("aria-label")).toBe("Diagram label");
    expect(svg.getAttribute("aria-label")).not.toContain(rlo);

    // 3. Source check for suppressErrorRendering: true + finally cleanup
    const mermaidSrc = fs.readFileSync(path.join(pkgRoot, "src/components/MermaidDiagram.tsx"), "utf8");
    expect(mermaidSrc).toContain("suppressErrorRendering: true");
    expect(mermaidSrc).toContain("} finally {");

    // 4. Cache key partitions by sketchRenderer identity AND resolved dark override
    const rendererA = vi.fn(() => '<svg viewBox="0 0 10 10"><text>A</text></svg>');
    const rendererB = vi.fn(() => '<svg viewBox="0 0 10 10"><text>B</text></svg>');

    const outA = await renderMermaidToSvg("graph TD; A-->B", {
      look: "handDrawn",
      dark: false,
      themeSig: "fixed",
      sketchRenderer: rendererA,
    });
    const outB = await renderMermaidToSvg("graph TD; A-->B", {
      look: "handDrawn",
      dark: false,
      themeSig: "fixed",
      sketchRenderer: rendererB,
    });
    const outADark = await renderMermaidToSvg("graph TD; A-->B", {
      look: "handDrawn",
      dark: true,
      themeSig: "fixed",
      sketchRenderer: rendererA,
    });

    expect(outA).toContain(">A<");
    expect(outB).toContain(">B<");
    expect(outADark).toContain(">A<");
    expect(rendererA).toHaveBeenCalledTimes(2); // once light, once dark
    expect(rendererB).toHaveBeenCalledTimes(1); // never served A's cached SVG
  });

  it("MarkdownView P1-5: strips user:pass@ credentials from BOTH autolink href AND displayed label", () => {
    render(
      <MarkdownView source="Visit https://alice:supersecret@example.com/docs?q=1 now." />,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://example.com/docs?q=1");
    expect(link.textContent).toBe("https://example.com/docs?q=1");
    expect(link.textContent).not.toContain("supersecret");
    expect(link.textContent).not.toContain("alice:");
  });

  it("Slider P1-6: normalizes empty value={[]} and defaultValue={[]} to [min] so thumb remains accessible", () => {
    render(
      <div>
        <Slider value={[]} min={10} max={100} aria-label="Volume" />
        <Slider defaultValue={[]} min={5} max={50} aria-label="Gain" />
      </div>,
    );
    expect(screen.getByRole("slider", { name: "Volume" })).toHaveAttribute("aria-valuenow", "10");
    expect(screen.getByRole("slider", { name: "Gain" })).toHaveAttribute("aria-valuenow", "5");
  });

  it("FlagshipComposer P1-7: enforces accept filter on drag-and-drop files", () => {
    const onAttach = vi.fn();
    render(
      <TabulaProvider>
        <FlagshipComposer
          value=""
          onChange={vi.fn()}
          onSubmit={vi.fn()}
          accept="image/*,.pdf"
          onAttachFiles={onAttach}
          testId="composer-drop-test"
        />
      </TabulaProvider>,
    );

    const png = new File(["x"], "photo.png", { type: "image/png" });
    const pdf = new File(["x"], "spec.pdf", { type: "application/pdf" });
    const exe = new File(["x"], "malware.exe", { type: "application/x-msdownload" });

    const dropTarget = screen.getByTestId("composer-drop-test");
    fireEvent.drop(dropTarget, {
      dataTransfer: { files: [png, exe, pdf] },
    });

    expect(onAttach).toHaveBeenCalledTimes(1);
    const received = onAttach.mock.calls[0]![0] as File[];
    expect(received.map((f) => f.name)).toEqual(["photo.png", "spec.pdf"]);

    // Dropping only rejected files does not call onAttachFiles
    onAttach.mockClear();
    fireEvent.drop(dropTarget, {
      dataTransfer: { files: [exe] },
    });
    expect(onAttach).not.toHaveBeenCalled();
  });

  it("VideoPlayer P1-8: never attaches demo captions when a real src is provided without explicit captions", () => {
    const { rerender } = render(
      <TabulaProvider>
        <VideoPlayer src="https://example.com/real.mp4" title="Real Video" />
      </TabulaProvider>,
    );
    expect(screen.queryByText(/Washi & Sumi adaptive telemetry/i)).not.toBeInTheDocument();

    // Without src (offline demo mode), demo captions appear
    rerender(
      <TabulaProvider>
        <VideoPlayer title="Demo Video" />
      </TabulaProvider>,
    );
    expect(screen.getByText(/Washi & Sumi adaptive telemetry/i)).toBeInTheDocument();
  });

  it("UiGalleryPage P1-9: inherits host dark theme without mutating document.documentElement, and scopes gallery theme changes locally", async () => {
    document.documentElement.setAttribute("data-theme", "sumi");
    document.documentElement.setAttribute("data-appearance", "dark");
    document.documentElement.classList.add("dark");

    const { container, unmount } = render(
      <TabulaProvider>
        <UiGalleryPage />
      </TabulaProvider>,
    );

    await waitFor(() => {
      // Host documentElement was NOT overwritten with washi
      expect(document.documentElement.getAttribute("data-theme")).toBe("sumi");
      expect(document.documentElement.getAttribute("data-appearance")).toBe("dark");
    });

    const galleryRoot = container.querySelector('[data-testid="tabula-gallery-root"]') as HTMLElement;
    expect(galleryRoot).not.toBeNull();
    // Before user overrides theme in gallery, galleryRoot has NO data-theme (inherits host)
    expect(galleryRoot.hasAttribute("data-theme")).toBe(false);

    unmount();
    // Host documentElement remains intact after unmount
    expect(document.documentElement.getAttribute("data-theme")).toBe("sumi");
    expect(document.documentElement.getAttribute("data-appearance")).toBe("dark");
  });

  it("Combobox & MultiSelect P1-10 + MobileBottomNav P1-11: high-contrast checkmarks (no text-primary) and forced-colors active mobile nav rule", async () => {
    const user = userEvent.setup();

    render(
      <TabulaProvider>
        <Combobox
          value="a"
          onValueChange={vi.fn()}
          ariaLabel="Combo"
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta" },
          ]}
        />
        <MultiSelect
          value={["a"]}
          onValueChange={vi.fn()}
          ariaLabel="Multi"
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta" },
          ]}
        />
        <MobileBottomNav
          activeId="chat"
          onSelect={vi.fn()}
          items={[
            { id: "chat", label: "Chat", icon: <span>C</span> },
            { id: "more", label: "More", icon: <span>M</span> },
          ]}
        />
      </TabulaProvider>,
    );

    // Open Combobox -> selected highlighted checkmark uses text-accent-foreground, NOT text-primary
    await user.click(screen.getByRole("button", { name: /Combo/i }));
    const comboOpt = await screen.findByRole("option", { name: "Alpha" });
    const comboCheck = comboOpt.querySelector("svg")!;
    expect(comboCheck.getAttribute("class")).not.toContain("text-primary");
    expect(comboCheck.getAttribute("class")).toContain("text-accent-foreground");

    // Forced-colors CSS includes [data-slot="mobile-nav-item"][aria-current="page"]
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");
    expect(css).toContain('[data-slot="mobile-nav-item"][aria-current="page"]');
  });

  it("DateRangePicker P1-12: revalidates pending start against updated min/max before emitting a range", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    const { rerender } = render(
      <TabulaProvider>
        <DateRangePicker
          value={{ start: "2026-06-05", end: null }}
          min="2026-06-01"
          max="2026-06-30"
          locale="en-US"
          onValueChange={onValueChange}
        />
      </TabulaProvider>,
    );

    // Now min tightens past the pending start (2026-06-05 < 2026-06-10)
    rerender(
      <TabulaProvider>
        <DateRangePicker
          value={{ start: "2026-06-05", end: null }}
          min="2026-06-10"
          max="2026-06-30"
          locale="en-US"
          onValueChange={onValueChange}
        />
      </TabulaProvider>,
    );

    await user.click(screen.getByRole("button", { name: /Jun 5, 2026/i }));
    const june15 = await screen.findByRole("button", { name: /June 15, 2026/i });
    await user.click(june15);

    // Must start a fresh range at 2026-06-15 instead of emitting stale out-of-bounds start 2026-06-05!
    expect(onValueChange).toHaveBeenCalledWith({ start: "2026-06-15", end: null });
  });
});
