import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Combobox,
  DatePicker,
  DateRangePicker,
  FormField,
  Input,
  Pagination,
  RadioGroup,
  RadioGroupItem,
  SearchInput,
  TabulaProvider,
  isSafeLinkHref,
} from "../src/index.ts";
import {
  ApprovalCard,
  MarkdownView,
  TestResults,
} from "../src/ai.ts";
import { VideoPlayer } from "../src/media.ts";
import {
  ChartContainer,
  ChartLegendContent,
  ChartTooltipContent,
} from "../src/charts.ts";
import {
  MermaidDiagram,
  renderSafeSvgToReact,
  sanitizeMermaidSvgStyle,
} from "../src/mermaid.ts";
import {
  DisplayProfileStudio,
  DEFAULT_DISPLAY_PROFILE,
  saveStoredDisplayProfile,
  type DisplayProfileV1,
} from "../src/studio.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Wave E Slice 2 — Zero-Style Mermaid, Chart/Pagination P0s, and All React/CSS/A11y/SSR P1s", () => {
  it("P0-1 & P0-2: Mermaid rejects backslash CSS escapes, emits zero live <style> & zero untrusted class, rejects <!DOCTYPE/<!ENTITY, clamps feTurbulence, and strips bidi on title", () => {
    // 1. Backslash CSS escape payloads are fail-closed rejected
    const unbracedBackslashAttack = `\\7d *\\7b fill: red; \\7d`;
    expect(sanitizeMermaidSvgStyle(unbracedBackslashAttack, "tb-mmd-1", "mmd-1")).toBe("");

    const backslashAttack = `
      #mmd-1 \\7e button { visibility: hidden; }
      #mmd-1 rect { fill: \\75 rl(https://evil.test/exfil.png); }
      #mmd-1 rect { fill: #2563eb; stroke: #1e40af; }
    `;
    const sanitized = sanitizeMermaidSvgStyle(backslashAttack, "tb-mmd-1", "mmd-1");
    expect(sanitized).not.toContain("\\");
    expect(sanitized).not.toContain("evil.test");
    expect(sanitized).not.toContain("button");
    expect(sanitized).toContain("#tb-mmd-1 rect{fill:#2563eb;stroke:#1e40af}");

    // 2. <!DOCTYPE and <!ENTITY rejected fail-closed before DOMParser
    expect(
      renderSafeSvgToReact(`<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x"><svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`),
    ).toBeNull();
    expect(
      renderSafeSvgToReact(`<svg viewBox="0 0 10 10"><!ENTITY xxe "boom"><rect width="10" height="10"/></svg>`),
    ).toBeNull();

    // 3. Untrusted classes (`fixed inset-0 z-50`) NEVER reach live DOM; pure-JS inliner applies presentation styles & clamps numOctaves
    const hostileClassSvg = `
      <svg id="spoof" class="fixed inset-0 z-50 bg-red-500" viewBox="0 0 120 60">
        <defs>
          <linearGradient id="g1"><stop offset="0%" stop-color="#fff"/></linearGradient>
          <filter id="f1"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="99"/></filter>
        </defs>
        <style>
          #spoof .node rect { fill: url(#g1); stroke: #0071e3; stroke-width: 2px; position: fixed; z-index: 9999; }
          .evil { fill: \\75 rl(https://evil.test/a); }
        </style>
        <g class="node fixed inset-0">
          <rect class="fixed inset-0 z-50 evil" filter="url(#f1)" width="80" height="30" />
        </g>
      </svg>
    `;
    const el = renderSafeSvgToReact(hostileClassSvg, { scopeId: "tb-mmd-inline-7" });
    expect(el).not.toBeNull();
    const { container } = render(<>{el}</>);

    // Zero <style> in live DOM
    expect(container.querySelector("style")).toBeNull();
    const svg = container.querySelector("svg") as SVGSVGElement;
    // Root has ONLY hardcoded Tabula classes (zero `fixed`, `inset-0`, `z-50`, `bg-red-500`)
    expect(svg.getAttribute("class")).toBe("tb-mermaid-svg block h-auto max-w-full");
    // Descendants have ZERO class attributes
    const g = svg.querySelector("g")!;
    const rect = svg.querySelector("rect") as SVGRectElement;
    expect(g.hasAttribute("class")).toBe(false);
    expect(rect.hasAttribute("class")).toBe(false);
    // Presentation styles WERE inlined in pure JS with namespaced url(#scopeId-g1) & zero layout props
    expect(rect.style.fill).toContain("url(#tb-mmd-inline-7-g1)");
    expect(rect.style.stroke).toBeTruthy();
    expect(rect.style.position).toBe("");
    expect(rect.style.zIndex).toBe("");
    // Descendant IDs and filter url(#f1) rewritten to scopeId
    expect(svg.querySelector("linearGradient")?.id).toBe("tb-mmd-inline-7-g1");
    expect(rect.getAttribute("filter")).toBe("url(#tb-mmd-inline-7-f1)");
    // feTurbulence numOctaves clamped to 4
    expect(svg.querySelector("feTurbulence")?.getAttribute("numOctaves")).toBe("4");

    // 4. Bidi override stripped on MermaidDiagram title
    const rlo = "\u202E";
    render(
      <TabulaProvider>
        <MermaidDiagram source="graph TD; A-->B" title={`Flow ${rlo}gpj.exe`} />
      </TabulaProvider>,
    );
    expect(document.body.textContent ?? "").not.toContain(rlo);
    expect(screen.getByText("Flow gpj.exe")).toBeInTheDocument();
  });

  it("P1-18: Expanding MermaidDiagram into modal assigns distinct root and descendant SVG IDs + rewritten url(#...) refs", async () => {
    const user = userEvent.setup();
    const svgWithDefs = `
      <svg id="m1" viewBox="0 0 100 40">
        <defs>
          <marker id="arrow"><path d="M0 0 L6 3 L0 6 Z"/></marker>
          <linearGradient id="bgGrad"><stop offset="0%" stop-color="#eee"/></linearGradient>
        </defs>
        <rect fill="url(#bgGrad)" width="80" height="30"/>
        <path d="M0 10 L80 10" marker-end="url(#arrow)"/>
      </svg>
    `;
    render(
      <TabulaProvider>
        <MermaidDiagram source="graph TD; A-->B" preRenderedSvg={svgWithDefs} title="Arch" />
      </TabulaProvider>,
    );

    const inlineStage = screen.getByTestId("mermaid-svg-stage");
    const inlineSvg = inlineStage.querySelector("svg") as SVGSVGElement;
    expect(inlineSvg.id).toMatch(/^tb-mmd-inline-/);
    const inlineMarker = inlineSvg.querySelector("marker")!;
    expect(inlineMarker.id).toBe(`${inlineSvg.id}-arrow`);

    await user.click(screen.getByRole("button", { name: "Expand diagram" }));

    const modalStage = await screen.findByTestId("mermaid-modal-stage");
    const modalSvg = modalStage.querySelector("svg") as SVGSVGElement;
    expect(modalSvg.id).toMatch(/^tb-mmd-modal-/);
    expect(modalSvg.id).not.toBe(inlineSvg.id);

    const modalMarker = modalSvg.querySelector("marker")!;
    expect(modalMarker.id).toBe(`${modalSvg.id}-arrow`);
    expect(modalMarker.id).not.toBe(inlineMarker.id);

    const modalPath = modalSvg.querySelector("path[marker-end]")!;
    expect(modalPath.getAttribute("marker-end")).toBe(`url(#${modalSvg.id}-arrow)`);
  });

  it("P0-3: ChartContainer, ChartTooltipContent, and ChartLegendContent drop unsafe keys/colors and block SSR CSS injection", () => {
    const hostileConfig = {
      revenue: { label: "Revenue", color: "#0071e3" },
      "bad;background:url(https://evil.test/x)": { label: "EvilKey", color: "#111111" },
      injectedColor: { label: "BadColor", color: "#fff; background-image: url(https://evil.test/y)" },
      varSeries: { label: "SafeVar", color: "var(--chart-2)" },
      oklchSeries: { label: "SafeOklch", color: "oklch(0.65 0.18 250)" },
    };

    const ssrHtml = renderToString(
      <ChartContainer config={hostileConfig}>
        <div>
          <ChartTooltipContent
            active
            label="Jan"
            payload={[
              { dataKey: "revenue", value: 120, color: "#0071e3" },
              {
                dataKey: "injectedColor",
                value: 99,
                color: "red; position: fixed; background: url(https://evil.test/z)",
              },
            ]}
          />
          <ChartLegendContent
            payload={[
              { dataKey: "revenue", value: "Revenue", color: "#0071e3" },
              { dataKey: "injectedColor", value: "BadColor", color: "expression(alert(1))" },
            ]}
          />
        </div>
      </ChartContainer>,
    );

    expect(ssrHtml).toContain("--color-revenue:#0071e3");
    expect(ssrHtml).toContain("--color-varSeries:var(--chart-2)");
    expect(ssrHtml).toContain("--color-oklchSeries:oklch(0.65 0.18 250)");
    expect(ssrHtml).not.toContain("evil.test");
    expect(ssrHtml).not.toContain("position:fixed");
    expect(ssrHtml).not.toContain("position: fixed");
    expect(ssrHtml).not.toContain("expression(");
    expect(ssrHtml).not.toContain("--color-injectedColor");
    expect(ssrHtml).not.toContain("--color-bad");
  });

  it("P0-4 & P1-7: Pagination clamps Infinity/NaN/unsafe integers without hanging and wraps cleanly on narrow viewports", () => {
    const onChange = vi.fn();
    const { rerender, container } = render(
      <TabulaProvider>
        <Pagination page={Infinity} totalPages={Infinity} onPageChange={onChange} />
      </TabulaProvider>,
    );
    const nav = container.querySelector('[data-slot="pagination"]') as HTMLElement;
    expect(nav.className).toContain("flex-wrap");
    expect(nav.className).toContain("max-w-full");
    expect(screen.getAllByRole("button").length).toBeGreaterThanOrEqual(3);

    rerender(
      <TabulaProvider>
        <Pagination page={Number.MAX_SAFE_INTEGER} totalPages={2 ** 53 + 100} onPageChange={onChange} />
      </TabulaProvider>,
    );
    expect(screen.getByText("1000000")).toBeInTheDocument();

    rerender(
      <TabulaProvider>
        <Pagination page={Number.NaN} totalPages={-5} onPageChange={onChange} />
      </TabulaProvider>,
    );
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("P1-2: ApprovalCard strips bidi on title/status/severity/risk/sourceUrl and falls back to neutral 'Unverified source' for unparseable URLs", () => {
    const rlo = "\u202E";
    render(
      <TabulaProvider>
        <ApprovalCard
          approval={{
            id: "apr-bidi-1",
            actionName: `pkg.${rlo}install`,
            title: `Install ${rlo}gpj.exe`,
            status: `rev${rlo}iew`,
            args: { ok: true },
            requiresAudit: true,
            audit: {
              name: `pkg-${rlo}one`,
              sourceUrl: `not-a-valid-url-${rlo}spoof`,
              riskLevel: `hi${rlo}gh`,
              allowedByPolicy: true,
              findings: [
                {
                  severity: `crit${rlo}ical`,
                  title: `Alert ${rlo}title`,
                  file: `src/${rlo}a.ts`,
                },
              ],
            },
          }}
          onDecide={vi.fn()}
        />
      </TabulaProvider>,
    );

    const text = document.body.textContent ?? "";
    expect(text).not.toContain(rlo);
    const sourceHost = screen.getByTestId("audit-source-host");
    expect(sourceHost.textContent).toBe("Unverified source");
    expect(sourceHost.getAttribute("title") ?? "").not.toContain(rlo);
    expect(screen.getByTestId("approval-risk-seal").textContent).toBe("Risk: high");
    expect(text).toContain("Install gpj.exe");
    expect(text).toContain("review");
  });

  it("P1-9, P1-11, P1-12: Combobox emits data-highlighted, RadioGroup wires FormField aria-labelledby, TestResults adds sr-only status text", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TabulaProvider>
        <FormField label="Deployment tier">
          <RadioGroup defaultValue="std">
            <RadioGroupItem value="std" aria-label="Standard" />
            <RadioGroupItem value="pro" aria-label="Pro" />
          </RadioGroup>
        </FormField>
        <Combobox
          value="alpha"
          onValueChange={vi.fn()}
          ariaLabel="Pick item"
          options={[
            { value: "alpha", label: "Alpha" },
            { value: "beta", label: "Beta" },
          ]}
        />
        <TestResults
          suiteName="unit"
          cases={[
            { id: "1", name: "handles auth", status: "pass", durationMs: 12 },
            { id: "2", name: "rejects bad token", status: "fail", durationMs: 4 },
            { id: "3", name: "pending migration", status: "skip", durationMs: 0 },
          ]}
        />
      </TabulaProvider>,
    );

    // RadioGroup accessible name via FormField aria-labelledby
    const rg = screen.getByRole("radiogroup", { name: "Deployment tier" });
    expect(rg).toBeInTheDocument();

    // TestResults sr-only status labels
    const srLabels = Array.from(container.querySelectorAll('[data-testid="ai-test-results"] .sr-only')).map(
      (n) => n.textContent?.trim(),
    );
    expect(srLabels).toEqual(["Passed:", "Failed:", "Skipped:"]);

    // Combobox active option emits data-highlighted
    await user.click(screen.getByRole("button", { name: /Pick item/i }));
    const alphaOpt = await screen.findByRole("option", { name: "Alpha" });
    expect(alphaOpt.hasAttribute("data-highlighted")).toBe(true);
  });

  it("P1-13 & P1-14: SearchInput hides clear on readOnly & refocuses input on clear; Input preserves React 19 callback-ref cleanup", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    // 1. SearchInput readOnly hides clear button
    const { rerender } = render(
      <TabulaProvider>
        <SearchInput value="query" onValueChange={onValueChange} readOnly aria-label="Search docs" />
      </TabulaProvider>,
    );
    expect(screen.queryByRole("button", { name: /clear/i })).not.toBeInTheDocument();

    // Editable SearchInput restores focus to input when clear button is clicked
    rerender(
      <TabulaProvider>
        <SearchInput value="query" onValueChange={onValueChange} aria-label="Search docs" />
      </TabulaProvider>,
    );
    const input = screen.getByRole("searchbox", { name: "Search docs" });
    const clearBtn = screen.getByRole("button", { name: /clear/i });
    await user.click(clearBtn);
    expect(onValueChange).toHaveBeenCalledWith("");
    expect(document.activeElement).toBe(input);

    // 2. Input preserves React 19 callback-ref cleanup on unmount
    const cleanup = vi.fn();
    const callbackRef = vi.fn(() => cleanup);
    const { unmount } = render(<Input ref={callbackRef} aria-label="Cleanup test" />);
    expect(callbackRef).toHaveBeenCalledTimes(1);
    expect(cleanup).not.toHaveBeenCalled();
    unmount();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("P1-15 & P1-16: DatePicker/DateRangePicker render deterministic SSR locale and VideoPlayer computes PiP support in useEffect after mount", async () => {
    // 1. SSR renders deterministic en-US formatted date when locale is omitted
    const ssrPicker = renderToString(
      <TabulaProvider>
        <DatePicker value="2026-06-15" />
        <DateRangePicker value={{ start: "2026-06-01", end: "2026-06-15" }} />
      </TabulaProvider>,
    );
    expect(ssrPicker).toContain("Jun 15, 2026");
    expect(ssrPicker).toContain("Jun 1, 2026");

    // 2. VideoPlayer SSR renders PiP disabled, and client mount enables PiP when document.pictureInPictureEnabled is true
    const ssrVideo = renderToString(
      <TabulaProvider>
        <VideoPlayer src="https://example.com/demo.mp4" title="Demo" />
      </TabulaProvider>,
    );
    expect(ssrVideo).toContain('aria-label="Toggle Picture-in-Picture"');

    const origDesc = Object.getOwnPropertyDescriptor(document, "pictureInPictureEnabled");
    Object.defineProperty(document, "pictureInPictureEnabled", {
      configurable: true,
      value: true,
    });
    try {
      render(
        <TabulaProvider>
          <VideoPlayer src="https://example.com/demo.mp4" title="Demo" />
        </TabulaProvider>,
      );
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Toggle Picture-in-Picture" })).toBeEnabled();
      });
    } finally {
      if (origDesc) {
        Object.defineProperty(document, "pictureInPictureEnabled", origDesc);
      } else {
        delete (document as unknown as Record<string, unknown>).pictureInPictureEnabled;
      }
    }
  });

  it("P1-17: DisplayProfileStudio applies hydrated localStorage profile to document root on mount", async () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    const savedProfile: DisplayProfileV1 = {
      ...DEFAULT_DISPLAY_PROFILE,
      color: {
        source: "custom",
        appearance: "dark",
        custom: {
          seed: "#0071E3",
          ground: "amoled_ink",
        },
      },
      typography: {
        ...DEFAULT_DISPLAY_PROFILE.typography,
        fontScale: 1.25,
      },
    };
    const key = "tabula.test.wave-e.profile";
    saveStoredDisplayProfile(savedProfile, { storage: fakeStorage, storageKey: key });

    const host = document.createElement("div");
    document.body.appendChild(host);
    try {
      render(
        <TabulaProvider>
          <DisplayProfileStudio storage={fakeStorage} storageKey={key} rootEl={host} />
        </TabulaProvider>,
      );

      await waitFor(() => {
        expect(host.getAttribute("data-display-profile")).toBe("custom");
        expect(host.style.getPropertyValue("--tb-font-scale")).toBe("1.25");
        expect(host.style.getPropertyValue("--background")).toBe("#000000");
      });
    } finally {
      host.remove();
    }
  });

  it("P1-3, P1-6, P1-8, P1-9 & P2s: CSS rules (reduced-motion layer, coarse RadioGroup gap, solid-fill specular rim, forced-colors) + sanitize IPv4-translated/userinfo + Markdown soft line break", () => {
    const css = fs.readFileSync(path.join(pkgRoot, "src/styles/components.css"), "utf8");

    // P1-3: reduced motion has @layer utilities and !important override on [data-slot] .animate-spin
    const rmIdx = css.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(rmIdx).toBeGreaterThan(-1);
    const rmBlock = css.slice(rmIdx);
    expect(rmBlock).toContain("@layer utilities");
    expect(rmBlock).toContain("animation: none !important");
    expect(rmBlock).toContain(".tb-press:active:not(:disabled):not([data-disabled=\"true\"])");

    // P1-6: coarse pointer RadioGroup gap >= 1.75rem
    expect(css).toMatch(/\[data-slot="radio-group"\]\s*\{\s*gap:\s*1\.75rem(?:\s*!important)?;/);

    // P1-8: solid fill focus-visible inset 1px specular rim alongside zero-gap outer bloom
    expect(css).toContain("inset 0 0 0 1px color-mix(in srgb, var(--primary-foreground) 80%, transparent)");
    expect(css).toContain("inset 0 0 0 1px color-mix(in srgb, var(--destructive-foreground) 80%, transparent)");

    // P1-9: forced-colors rules for slider, calendar-day, pagination, nav-row, chip, combobox highlighted
    expect(css).toContain('[data-slot="slider-track"]');
    expect(css).toContain('[data-slot="slider-range"]');
    expect(css).toContain('[role="option"][data-highlighted]');
    expect(css).toContain('[data-slot="calendar-day"][data-selected="true"]');
    expect(css).toContain('[data-slot="pagination-button"][aria-current="page"]');
    expect(css).toContain('[data-slot="nav-row"][data-active="true"]');
    expect(css).toContain('[data-slot="chip"][aria-pressed="true"]');

    // P2 sanitize: block IPv4-translated IPv6 ::ffff:0:127.0.0.1 and strip user:pass@ credentials
    expect(isSafeLinkHref("http://[::ffff:0:127.0.0.1]/admin")).toBeNull();
    expect(isSafeLinkHref("http://[::ffff:0:169.254.169.254]/latest")).toBeNull();
    expect(isSafeLinkHref("https://alice:secret@example.com/docs")).toBe("https://example.com/docs");

    // P2 MarkdownView italic across soft line break
    const { container } = render(<MarkdownView source={"*unclosed\n*italic*"} />);
    const em = container.querySelector("em");
    expect(em?.textContent).toBe("italic");
  });
});
