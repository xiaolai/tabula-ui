import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { oklchToSrgbHex } from "@tabula-ui/tokens/contrast-engine";
import {
  parseCssColor,
  requireCssColor,
  compositeOver,
  compositeForegroundAndBackground,
  computeContrast,
  parseBoxShadowColors,
  UnresolvedColorError,
  runStaticCheck,
  ALL_THEMES,
  validateThemes,
  parseViewports,
  resolveZoomConfig,
  loadCanonicalThemeSignatures,
  assertThemeRootResolved,
  evaluateColorScheme,
  evaluateThemePaletteSignature,
  evaluateNestedThemeOverride,
  evaluateRuntimeDataSlots,
  sanitizeAuditUrl,
  isSensitiveAutocompleteValue,
  redactSensitiveSampleText,
  selectTextSamplePoints,
  resolvePointerNoneBackdropOverlap,
  evaluateTextContrastSamples,
  evaluateTabTraversalCoverage,
  evaluateFocusProbeSample,
  evaluateHoverProbeSample,
  evaluateSwitchProbeSample,
  evaluateInvalidFocusSample,
  evaluateDestructiveMenuSample,
  evaluateMenuProbeResults,
  computeTouchHitRect,
  selectVisibleHoverCandidates,
  evaluateTouchTargetsAndOverlap,
  CALENDAR_OPEN_POPUP_SELECTOR,
  CALENDAR_IN_OPEN_POPUP_SELECTOR,
  resolveCalendarPopupScope,
  evaluateCalendarProbeResult,
  REFLOW_EXEMPT_CONTAINER_SELECTOR,
  evaluateOverflowAndClipping,
  navigateWithFallback,
} from "../src/index.mjs";
import { parseCliArgs } from "../bin/tabula-check.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_BIN = path.resolve(__dirname, "../bin/tabula-check.mjs");

function withTempFixture(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tabula-check-test-"));
  try {
    for (const [relPath, content] of Object.entries(files)) {
      const full = path.join(dir, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, "utf8");
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ============================================================================
// 1. STATIC AST & CSS BYPASS FIXTURE SUITE
// ============================================================================

test("static: catches raw HTML controls outside primitives-dir while allowing hidden/sr-only file input", () => {
  withTempFixture(
    {
      "src/pages/BadForm.tsx": `
        export function BadForm() {
          return (
            <div>
              <input type="text" />
              <select><option>A</option></select>
              <textarea />
              <button>Save</button>
              <table><tbody><tr><td>Cell</td></tr></tbody></table>
              <dialog open>Hi</dialog>
              <progress value={50} max={100} />
              <details><summary>More</summary></details>
              <input type="file" />
              <input type="file" hidden />
              <input type="file" className="sr-only" />
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const rawViolations = res.violations.filter((v) => v.rule === "raw-html-control");
      // 8 disallowed tags + 1 visible <input type="file"> = 9 violations; 2 hidden/sr-only file inputs allowed
      assert.equal(rawViolations.length, 9, JSON.stringify(rawViolations, null, 2));
    }
  );
});

test("static: catches raw role='menuitem' and role='option' bypasses outside primitives-dir", () => {
  withTempFixture(
    {
      "src/pages/BadMenu.tsx": `
        export function BadMenu({ active }: { active: boolean }) {
          return (
            <div>
              <div role="menuitem">Delete</div>
              <li role="option">Choice 1</li>
              <span role={active ? "menuitemcheckbox" : "menuitemradio"}>Toggle</span>
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const rawViolations = res.violations.filter((v) => v.rule === "raw-html-control");
      assert.equal(rawViolations.length, 4, JSON.stringify(rawViolations, null, 2));
    }
  );
});

test("static: enforces per-exported-component data-slot coverage inside primitives-dir", () => {
  withTempFixture(
    {
      "src/components/ui/button.tsx": `
        import * as React from "react";
        export function Button(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
          return <button data-slot="button" {...props} />;
        }
        // Bypass: second exported component in same file omits data-slot!
        export function ButtonGroup({ children }: { children: React.ReactNode }) {
          return <div className="flex gap-2">{children}</div>;
        }
        // Bypass: forwardRef exported via export list omits data-slot!
        const IconSlot = React.forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>(
          function IconSlot(props, ref) {
            return <span ref={ref} {...props} />;
          }
        );
        // Non-component helper must NOT false-positive
        export function buttonVariants() {
          return "inline-flex items-center";
        }
        export { IconSlot };
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const missing = res.violations.filter((v) => v.rule === "missing-data-slot");
      assert.equal(missing.length, 2, JSON.stringify(missing, null, 2));
      assert.ok(missing.some((v) => v.message.includes("ButtonGroup")));
      assert.ok(missing.some((v) => v.message.includes("IconSlot")));
      assert.equal(res.stats.componentsChecked, 3);
    }
  );
});

test("static: catches @layer base bare button leak, post-@import bare input, and bare code/pre/kbd", () => {
  withTempFixture(
    {
      "src/styles/bad.css": `
        @import "tailwindcss";
        input { border: 1px solid red; }
        @layer base {
          button:focus-visible { outline: 0; }
        }
        code, pre, kbd { font-family: monospace; }
        :where(select, textarea) { appearance: none; }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const bare = res.violations.filter((v) => v.rule === "css-bare-element");
      // input + button + code + pre + kbd + :where(select, textarea)
      assert.ok(bare.length >= 6, JSON.stringify(bare, null, 2));
    }
  );
});

test("static: catches unlayered [data-slot=...] and @layer base [data-slot=...] rules", () => {
  withTempFixture(
    {
      "src/styles/unlayered.css": `
        [data-slot="button"] {
          border-color: var(--border);
        }
        @layer base {
          [data-slot="input"] {
            background: var(--field-bg);
          }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const unlayered = res.violations.filter((v) => v.rule === "css-unlayered-slot");
      assert.equal(unlayered.length, 2, JSON.stringify(unlayered, null, 2));
    }
  );
});

test("static: catches outline-offset / ring-offset / outline-ring / ring-ring in CSS & TSX, allows forced-colors", () => {
  withTempFixture(
    {
      "src/styles/rings.css": `
        @layer components {
          [data-slot="button"]:focus-visible {
            outline: 2px solid var(--ring);
            outline-offset: 2px;
            --tw-ring-offset-width: 2px;
          }
          [data-slot="chip"] {
            @apply focus-visible:outline-ring/50 ring-ring;
          }
        }
        @media (forced-colors: active) {
          @layer components {
            [data-slot="button"]:focus-visible {
              outline: 2px solid Highlight;
              outline-offset: 0;
            }
          }
        }
      `,
      "src/components/ui/card.tsx": `
        export function Card() {
          return <div data-slot="card" className="focus-visible:outline-offset-2 ring-offset-background ring-ring/50" />;
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const ringViolations = res.violations.filter((v) => v.rule === "css-forbidden-ring");
      // CSS: outline-offset: 2px, --tw-ring-offset-width, outline-ring/50, ring-ring (4)
      // TSX: focus-visible:outline-offset-2, ring-offset-background, ring-ring/50 (3)
      // forced-colors outline-offset: 0 MUST be allowed!
      assert.equal(ringViolations.length, 7, JSON.stringify(ringViolations, null, 2));
    }
  );
});

test("static: catches physical RTL utilities & CSS and respects /* tabula-allow-physical */", () => {
  withTempFixture(
    {
      "src/components/ui/rtl-test.tsx": `
        const styles = cva("pl-4 pr-2 text-left", {
          variants: { align: { end: "ml-auto border-l-2 sm:right-2 -mr-1" } },
        });
        export function RtlBox() {
          return (
            <div data-slot="rtl-box" className="text-right left-0">
              {/* tabula-allow-physical */}
              <span className="left-0 pl-2">Allowed physical</span>
              <p>Prose text mentioning left-to-right and pl-4 must not false-positive</p>
            </div>
          );
        }
      `,
      "src/styles/rtl.css": `
        @layer components {
          .tb-item {
            padding-left: 12px;
            margin-right: 8px;
            text-align: left;
            /* tabula-allow-physical */
            left: 0;
          }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const rtlTs = res.violations.filter((v) => v.rule === "physical-rtl-class");
      const rtlCss = res.violations.filter((v) => v.rule === "physical-rtl-css");
      // TSX: pl-4, pr-2, text-left, ml-auto, border-l-2, sm:right-2, -mr-1, text-right, left-0 = 9
      assert.equal(rtlTs.length, 9, JSON.stringify(rtlTs, null, 2));
      // CSS: padding-left, margin-right, text-align: left = 3 (left: 0 allowlisted!)
      assert.equal(rtlCss.length, 3, JSON.stringify(rtlCss, null, 2));
    }
  );
});

test("static: enforces consumer hand-rolled surfaces, strict-portability, and aria-activedescendant focusability", () => {
  withTempFixture(
    {
      "src/pages/Dashboard.tsx": `
        export function Dashboard({ activeId }: { activeId: string }) {
          document.documentElement.setAttribute("data-theme", "sumi");
          const saved = localStorage.getItem("theme");
          return (
            <section className="rounded-xl border bg-card p-4">
              <div role="menu" aria-activedescendant={activeId} />
              <div role="listbox" tabIndex={-1} aria-activedescendant={activeId} />
              <div role="menu" tabIndex={0} aria-activedescendant={activeId} />
              <span>{saved}</span>
            </section>
          );
        }
      `,
      "src/lib/tabula-provider.tsx": `
        export function applyRoot() {
          document.documentElement.setAttribute("data-theme", "washi");
          return localStorage.getItem("tabula-theme");
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({
        root,
        mode: "consumer",
        strictPortability: true,
      });
      assert.equal(res.ok, false);
      assert.equal(
        res.violations.filter((v) => v.rule === "consumer-hand-rolled-surface").length,
        1
      );
      assert.equal(
        res.violations.filter((v) => v.rule === "portability-global-access").length,
        2 // only Dashboard.tsx; tabula-provider.tsx is allowlisted!
      );
      assert.equal(
        res.violations.filter((v) => v.rule === "a11y-activedescendant-nonfocusable").length,
        2 // missing tabIndex and tabIndex={-1}; tabIndex={0} passes!
      );
    }
  );
});

test("static: clean passing workspace produces ZERO false positives", () => {
  withTempFixture(
    {
      "src/components/ui/button.tsx": `
        import * as React from "react";
        export const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(
          function Button(props, ref) {
            return <button ref={ref} data-slot="button" className="ps-4 pe-4 text-start" {...props} />;
          }
        );
      `,
      "src/pages/Home.tsx": `
        import { Button } from "../components/ui/button";
        export function Home() {
          return (
            <main className="ms-auto me-auto ps-4 pe-4">
              <Button>Submit</Button>
              <input type="file" className="sr-only" />
              <div role="menu" tabIndex={0} aria-activedescendant="opt-1" />
            </main>
          );
        }
      `,
      "src/styles/components.css": `
        @layer components {
          [data-slot="button"] {
            padding-inline: 1rem;
            text-align: start;
            outline: 0;
          }
          [data-slot="button"]:focus-visible {
            box-shadow: 0 0 0 2px var(--focus-bloom-accent);
          }
          [data-slot="input-shell"] {
            & input {
              border: 0;
            }
          }
          .tb-prose code {
            font-family: var(--tb-font-mono);
          }
          .gv-surface button {
            cursor: pointer;
          }
        }
        @media (forced-colors: active) {
          @layer components {
            [data-slot="button"]:focus-visible {
              outline: 2px solid Highlight;
              outline-offset: 0;
            }
          }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({
        root,
        mode: "library",
        primitivesDir: "components/ui",
        strictPortability: true,
      });
      assert.equal(res.ok, true, JSON.stringify(res.violations, null, 2));
      assert.equal(res.violations.length, 0);
      assert.equal(res.stats.tsFilesChecked, 2);
      assert.equal(res.stats.cssFilesChecked, 1);
      assert.equal(res.stats.componentsChecked, 1);
    }
  );
});

// ============================================================================
// 2. COLOR PARSER & CONTRAST ENGINE SUITE
// ============================================================================

test("color-parser: resolves rgb(), rgba(), color(srgb), oklch(), and nested color-mix() accurately", () => {
  // Modern CSS Color 4 rgb()
  const cRgb = requireCssColor("rgb(0 113 227 / 50%)");
  assert.equal(cRgb.hex, "#0071e3");
  assert.ok(Math.abs(cRgb.a - 0.5) < 0.01);

  // Chromium computed color(srgb ...)
  const cSrgb = requireCssColor("color(srgb 0 0.443137 0.890196 / 0.3)");
  assert.equal(cSrgb.hex, "#0071e3");
  assert.ok(Math.abs(cSrgb.a - 0.3) < 0.01);

  // OKLCH accuracy checked directly against @tabula-ui/tokens/contrast-engine
  const cOklch = requireCssColor("oklch(0.62 0.16 250)");
  const refHex = oklchToSrgbHex(0.62, 0.16, 250).toLowerCase();
  assert.equal(cOklch.hex, refHex);

  // OKLCH with percentage L and angle turn + alpha
  const cOklchPct = requireCssColor("oklch(62% 0.16 250deg / 50%)");
  assert.equal(cOklchPct.hex, refHex);
  assert.ok(Math.abs(cOklchPct.a - 0.5) < 0.01);

  // Nested color-mix(in srgb, ...)
  const cMix = requireCssColor(
    "color-mix(in srgb, color-mix(in srgb, #000000 50%, #ffffff 50%) 50%, #ffffff 50%)"
  );
  // 50% black+white = ~128, mixed 50% with 255 = ~191 (#bfbfbf / #c0c0c0)
  assert.ok(Math.abs(cMix.r - 191) <= 1, `Expected ~191, got ${cMix.r}`);
  assert.ok(Math.abs(cMix.g - 191) <= 1);
  assert.ok(Math.abs(cMix.b - 191) <= 1);

  // color-mix with transparent reduces alpha cleanly
  const cMixAlpha = requireCssColor("color-mix(in srgb, #0071e3 30%, transparent)");
  assert.equal(cMixAlpha.hex, "#0071e3");
  assert.ok(Math.abs(cMixAlpha.a - 0.3) < 0.01);

  // Compositing + WCAG contrast ratio
  const composited = compositeOver(cSrgb, "#ffffff");
  const ratio = computeContrast("#000000", "#ffffff");
  assert.ok(Math.abs(ratio - 21) < 0.01);
  assert.ok(composited.r > 150 && composited.b > 220);
});

test("color-parser: hard-fails on unresolved CSS colors (zero silent drops)", () => {
  for (const bad of ["var(--primary)", "currentcolor", "CanvasText", "color(unknown 1 0 0)", "bogus()"]) {
    assert.equal(parseCssColor(bad), null, `Expected null for ${bad}`);
    assert.throws(() => requireCssColor(bad, "test"), UnresolvedColorError);
  }
});

test("color-parser: parses complex box-shadow strings with color(srgb ...) and nested color-mix()", () => {
  const shadows = parseBoxShadowColors(
    "0px 0px 0px 2px color(srgb 0 0.443137 0.890196 / 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.1)"
  );
  assert.equal(shadows.length, 2);
  assert.equal(shadows[0].spread, 2);
  assert.equal(shadows[0].inset, false);
  assert.equal(shadows[0].color?.hex, "#0071e3");
  assert.equal(shadows[1].inset, true);
  assert.equal(shadows[1].color?.hex, "#ffffff");

  // Chromium getComputedStyle() color-first order + color-mix(in oklch, ...) + display-p3
  const chromeShadows = parseBoxShadowColors(
    "color(srgb 0 0.443137 0.890196 / 0.72) 0px 0px 0px 2px"
  );
  assert.equal(chromeShadows.length, 1);
  assert.equal(chromeShadows[0].spread, 2);
  assert.equal(chromeShadows[0].color?.hex, "#0071e3");

  const mixOklch = requireCssColor("color-mix(in oklch, oklch(0.6 0.15 250) 60%, #ffffff 40%)");
  assert.equal(mixOklch.a, 1);
  assert.ok(/^#[0-9a-f]{6}$/.test(mixOklch.hex));

  const p3 = requireCssColor("color(display-p3 0.2 0.5 0.9 / 0.8)");
  assert.ok(Math.abs(p3.a - 0.8) < 0.01);
  assert.ok(/^#[0-9a-f]{6}$/.test(p3.hex));
});

test("static: fails cleanly on nonexistent --src path and passes real @tabula-ui/tokens CSS", () => {
  const missing = runStaticCheck({
    root: path.resolve(__dirname, ".."),
    src: ["does-not-exist-dir"],
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.violations[0].rule, "missing-target-path");

  // Verify real M1 @tabula-ui/tokens compiled CSS passes static CSS hygiene with 0 violations!
  const tokensCssDir = path.resolve(__dirname, "../../tokens/dist/web/tokens.css");
  if (fs.existsSync(tokensCssDir)) {
    const tokensRes = runStaticCheck({
      root: path.resolve(__dirname, "../.."),
      src: [path.resolve(__dirname, "../../tokens/dist/web")],
      styles: [tokensCssDir],
    });
    assert.equal(tokensRes.ok, true, JSON.stringify(tokensRes.violations, null, 2));
    assert.ok(tokensRes.stats.cssFilesChecked >= 1);
  }
});

// ============================================================================
// 3. DOM PROBE EVALUATORS SUITE
// ============================================================================

test("dom-evaluators: theme catalog, color-scheme, and runtime data-slot sweep", () => {
  // Default viewports include 1440x900, 375x812, and WCAG 1.4.10 320x568
  const defaultVps = parseViewports();
  assert.deepEqual(
    defaultVps.map((v) => v.label),
    ["1440x900", "375x812", "320x568"]
  );
  assert.equal(defaultVps[2].hasTouch, true);

  assert.equal(ALL_THEMES.length, 10);
  assert.equal(parseViewports("1440x900,375x812").length, 2);
  assert.equal(parseViewports("375x812")[0].hasTouch, true);

  // Broken color-scheme caught (never masked by inline override)
  assert.equal(evaluateColorScheme("sumi", "light").length, 1);
  assert.equal(evaluateColorScheme("sumi", "dark").length, 0);

  // Zero controls bypass caught
  assert.equal(evaluateRuntimeDataSlots([], 1)[0].rule, "zero-controls-checked");

  // Missing data-slot on link & menuitem caught; arbitrary ancestor slot rejected; input-shell allowed
  const slotViolations = evaluateRuntimeDataSlots([
    { selector: "button[data-slot='button']", tag: "button", dataSlot: "button", parentDataSlot: null },
    { selector: "input", tag: "input", dataSlot: null, parentDataSlot: "input-shell" },
    { selector: "a", tag: "a", dataSlot: null, parentDataSlot: "card" }, // arbitrary parent card NOT allowed
    { selector: "div[role='menuitem']", tag: "div", role: "menuitem", dataSlot: null, parentDataSlot: "menu" },
  ]);
  assert.equal(slotViolations.length, 2, JSON.stringify(slotViolations, null, 2));
});

test("dom-evaluators: focus bloom contrast, double focus indicator, and unresolved color hard-fail", () => {
  // Faint 1.3:1 bloom fails
  const faint = evaluateFocusProbeSample({
    selector: "button[data-slot='button']",
    boxShadow: "0px 0px 0px 2px color(srgb 0 0.443 0.89 / 0.2)",
    outlineStyle: "none",
    outlineWidth: "0px",
    outlineColor: "rgba(0, 0, 0, 0)",
    outlineOffset: "0px",
    hostBgLayers: [{ color: "rgb(255, 255, 255)", opacity: 1 }],
  });
  assert.equal(faint.length, 1);
  assert.equal(faint[0].rule, "focus-bloom-contrast");

  // Double outline + bloom caught (Slider/FilterChip regression!)
  const doubled = evaluateFocusProbeSample({
    selector: "span[data-slot='slider-thumb']",
    boxShadow: "0px 0px 0px 2px rgb(0, 113, 227)",
    outlineStyle: "solid",
    outlineWidth: "2px",
    outlineColor: "rgb(0, 113, 227)",
    outlineOffset: "0px",
    hostBgLayers: [{ color: "rgb(255, 255, 255)", opacity: 1 }],
  });
  assert.ok(doubled.some((v) => v.rule === "double-focus-indicator"));

  // Unresolved color hard-fails
  const unresolved = evaluateFocusProbeSample({
    selector: "button",
    boxShadow: "0px 0px 0px 2px var(--focus-bloom-accent)",
    outlineStyle: "none",
    outlineWidth: "0px",
    hostBgLayers: [{ color: "rgb(255, 255, 255)", opacity: 1 }],
  });
  assert.equal(unresolved[0].rule, "unresolved-color");

  // Clean >= 3.0:1 zero-gap bloom passes!
  const clean = evaluateFocusProbeSample({
    selector: "button[data-slot='button']",
    boxShadow: "0px 0px 0px 2px rgb(0, 113, 227)",
    outlineStyle: "none",
    outlineWidth: "0px",
    outlineColor: "rgba(0, 0, 0, 0)",
    outlineOffset: "0px",
    hostBgLayers: [{ color: "rgb(255, 255, 255)", opacity: 1 }],
  });
  assert.equal(clean.length, 0);
});

test("dom-evaluators: text contrast, hover, switch toggle, invalid border, destructive menu, touch & zoom", () => {
  // Text contrast unresolved & low contrast
  const textRes = evaluateTextContrastSamples([
    { selector: ".bad-badge", text: "Info", fgColor: "#999999", bgLayers: [{ color: "#ffffff" }] },
    { selector: ".bad-var", text: "Var", fgColor: "var(--broken)", bgLayers: [{ color: "#ffffff" }] },
    { selector: ".good-text", text: "OK", fgColor: "#111214", bgLayers: [{ color: "#ffffff" }] },
  ]);
  assert.equal(textRes.length, 2);
  assert.equal(textRes[0].rule, "text-contrast");
  assert.equal(textRes[1].rule, "unresolved-color");

  // Hover probe: Sumi failing hover vs passing hover
  assert.equal(
    evaluateHoverProbeSample({
      selector: "button[data-slot='button']",
      fgColor: "#ffffff",
      bgLayers: [{ color: "#2b8af0" }],
    })[0].rule,
    "hover-contrast"
  );
  assert.equal(
    evaluateHoverProbeSample({
      selector: "button[data-slot='button']",
      fgColor: "#ffffff",
      bgLayers: [{ color: "#005ec4" }],
    }).length,
    0
  );

  // Switch OFF & ON probe
  const badSwitch = evaluateSwitchProbeSample({
    selector: "button[data-slot='switch']",
    off: { trackColor: "#d0d4da", thumbColor: "#ffffff", hostBgLayers: [{ color: "#f5f5f5" }] },
    on: { trackColor: "#005ec4", thumbColor: "#ffffff", hostBgLayers: [{ color: "#f5f5f5" }] },
  });
  assert.ok(badSwitch.some((v) => v.rule === "switch-track-contrast"));

  const goodSwitch = evaluateSwitchProbeSample({
    selector: "button[data-slot='switch']",
    off: { trackColor: "#6e7480", thumbColor: "#ffffff", hostBgLayers: [{ color: "#f5f5f5" }] },
    on: { trackColor: "#005ec4", thumbColor: "#ffffff", hostBgLayers: [{ color: "#f5f5f5" }] },
  });
  assert.equal(goodSwitch.length, 0);

  // Invalid focus border erased to neutral gray -> caught!
  const badInvalid = evaluateInvalidFocusSample({
    selector: "input[aria-invalid='true']",
    restBorderColor: "#dc2626",
    focusBorderColor: "#64748b",
    hostBgLayers: [{ color: "#ffffff" }],
  });
  assert.equal(badInvalid[0].rule, "invalid-focus-border");

  const goodInvalid = evaluateInvalidFocusSample({
    selector: "input[aria-invalid='true']",
    restBorderColor: "#dc2626",
    focusBorderColor: "#dc2626",
    hostBgLayers: [{ color: "#ffffff" }],
    focusSample: {
      selector: "input[aria-invalid='true']",
      boxShadow: "0 0 0 2px #dc2626",
      outlineStyle: "none",
      outlineWidth: "0px",
      hostBgLayers: [{ color: "#ffffff" }],
    },
  });
  assert.equal(goodInvalid.length, 0);

  // Destructive menu item focus contrast
  assert.equal(
    evaluateDestructiveMenuSample({
      selector: "[data-slot='menu-item'][data-tone='destructive']",
      fgColor: "#d9534f",
      bgLayers: [{ color: "#eee8d5" }],
    })[0].rule,
    "destructive-menu-focus-contrast"
  );
  assert.equal(
    evaluateDestructiveMenuSample({
      selector: "[data-slot='menu-item'][data-tone='destructive']",
      fgColor: "#991b1b",
      bgLayers: [{ color: "#fef2f2" }],
    }).length,
    0
  );

  // Touch target size & overlapping sibling hit rects
  const touchViolations = evaluateTouchTargetsAndOverlap([
    { selector: "button.small", parentGroupId: "g1", hitRect: { left: 0, top: 100, right: 32, bottom: 132 } },
    { selector: "button.a", parentGroupId: "g2", hitRect: { left: 0, top: 0, right: 44, bottom: 44 } },
    { selector: "button.b", parentGroupId: "g2", hitRect: { left: 40, top: 0, right: 84, bottom: 44 } },
    { selector: "a.inline", parentGroupId: "g3", isInlineProseLink: true, hitRect: { left: 0, top: 0, right: 20, bottom: 18 } },
  ]);
  assert.ok(touchViolations.some((v) => v.rule === "touch-target-size"));
  assert.ok(touchViolations.some((v) => v.rule === "touch-target-overlap"));
  assert.equal(touchViolations.length, 2);

  // Overflow & clipped text
  const overflowViolations = evaluateOverflowAndClipping({
    scrollWidth: 420,
    clientWidth: 375,
    clippedControls: [
      { selector: "button[data-slot='tabs-trigger']", text: "Display Profile", scrollWidth: 120, clientWidth: 80, scrollHeight: 36, clientHeight: 36 },
    ],
  });
  assert.equal(overflowViolations.length, 2);
  assert.equal(overflowViolations[0].rule, "horizontal-overflow");
  assert.equal(overflowViolations[1].rule, "clipped-text");
});

// ============================================================================
// 4. CLI SUBCOMMANDS, ARGUMENT PARSING & EXIT CODES
// ============================================================================

test("cli: parses static, dom, and all flags cleanly and exits non-zero on violations", () => {
  const parsedDom = parseCliArgs([
    "dom",
    "--url",
    "http://localhost:3000",
    "--all-themes",
    "--viewports",
    "1440x900,375x812",
    "--zoom",
    "200",
    "--json",
  ]);
  assert.equal(parsedDom.command, "dom");
  assert.deepEqual(parsedDom.options.urls, ["http://localhost:3000"]);
  assert.equal(parsedDom.options.allThemes, true);
  assert.equal(parsedDom.options.skipAxe, false);
  assert.equal(parsedDom.options.zoom, 200);
  assert.equal(parsedDom.options.json, true);

  // End-to-end CLI process test on clean fixture -> exit 0 + JSON
  withTempFixture(
    {
      "src/components/ui/badge.tsx": `export function Badge() { return <span data-slot="badge" className="ps-2 pe-2" />; }`,
    },
    (root) => {
      const out = execFileSync("node", [CLI_BIN, "static", "--root", root, "--json"], {
        encoding: "utf8",
      });
      const json = JSON.parse(out);
      assert.equal(json.ok, true);
      assert.equal(json.command, "static");
      assert.equal(json.static.violations.length, 0);
    }
  );

  // End-to-end CLI process test on violating fixture -> exit 1 + JSON
  withTempFixture(
    {
      "src/pages/Bad.tsx": `export function Bad() { return <input type="text" className="pl-4" />; }`,
    },
    (root) => {
      let exitCode = 0;
      let stdout = "";
      try {
        execFileSync("node", [CLI_BIN, "static", "--root", root, "--json"], {
          encoding: "utf8",
        });
      } catch (err) {
        exitCode = err.status;
        stdout = err.stdout;
      }
      assert.equal(exitCode, 1);
      const json = JSON.parse(stdout);
      assert.equal(json.ok, false);
      assert.ok(json.static.violations.length >= 2);
    }
  );
});

// ============================================================================
// 5. STAGE 4 BLIND AUDIT CLOSURE SUITE (P1 #8, #9, #19 + ALL P2 HARDENING)
// ============================================================================

test("stage4 P1-08a: catches React.createElement / createElement / jsx raw HTML controls & roles", () => {
  withTempFixture(
    {
      "src/pages/DynamicControls.tsx": `
        import React, { createElement } from "react";
        export function DynamicControls() {
          return React.createElement(
            "div",
            { className: "flex gap-2" },
            React.createElement("button", { onClick: () => {} }, "Save"),
            createElement("input", { type: "text" }),
            jsx("div", { role: "menuitem" }, "Delete"),
            jsxs("li", { role: "option" }, "One"),
            // Narrow exception still allowed: hidden file input
            createElement("input", { type: "file", hidden: true }),
            React.createElement("input", { type: "file", className: "sr-only" })
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const raw = res.violations.filter((v) => v.rule === "raw-html-control");
      assert.equal(raw.length, 4, JSON.stringify(raw, null, 2));
    }
  );
});

test("stage4 P1-08b: catches physical CSS shorthands, arbitrary Tailwind [margin-left:...], and inline styles", () => {
  withTempFixture(
    {
      "src/styles/shorthands.css": `
        @layer components {
          .tb-bad-shorthands {
            margin: 0 12px 0 0;
            padding: 0 0 0 1rem;
            inset: 0 0 0 auto;
            border-width: 1px 2px 1px 0;
            border-radius: 8px 0 0 8px;
            background-position: left center;
            /* Symmetric shorthands MUST pass (0 false positives) */
            margin: 0 12px;
            padding: 8px 16px 8px 16px;
            border-radius: 8px 8px 0 0;
            /* tabula-allow-physical */
            margin: 0 4px 0 0;
          }
        }
      `,
      "src/pages/ArbitraryRtl.tsx": `
        export function ArbitraryRtl() {
          return (
            <div
              className="[margin-left:12px] [left:0] [margin:0_12px_0_0] [padding-inline-start:8px]"
              style={{ marginLeft: 8, textAlign: "left", padding: "0 12px 0 0", paddingInline: 8 }}
            />
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root });
      assert.equal(res.ok, false);
      const rtlCss = res.violations.filter((v) => v.rule === "physical-rtl-css");
      const rtlClass = res.violations.filter((v) => v.rule === "physical-rtl-class");
      // CSS: 6 asymmetric shorthands + TSX inline style: 3 (marginLeft, textAlign, padding) = 9
      assert.equal(rtlCss.length, 9, JSON.stringify(rtlCss, null, 2));
      // TSX arbitrary classes: [margin-left:12px], [left:0], [margin:0_12px_0_0] = 3 ([padding-inline-start:8px] allowed!)
      assert.equal(rtlClass.length, 3, JSON.stringify(rtlClass, null, 2));
    }
  );
});

test("stage4 P1-19: --mode consumer NEVER silently exempts components/ui and catches arbitrary rounded-[...]", () => {
  withTempFixture(
    {
      "src/components/ui/Raw.tsx": `
        export function Raw() {
          return (
            <div className="border rounded-[var(--radius-control)] bg-card p-4">
              <button className="ms-2">Raw Consumer Button</button>
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);
      assert.equal(res.primitivesDir, null);
      assert.equal(res.violations.filter((v) => v.rule === "raw-html-control").length, 1);
      assert.equal(res.violations.filter((v) => v.rule === "consumer-hand-rolled-surface").length, 1);
      // Consumer mode must NOT emit library missing-data-slot noise
      assert.equal(res.violations.filter((v) => v.rule === "missing-data-slot").length, 0);

      // Verify CLI --mode consumer also enforces without silent exemption
      let exitCode = 0;
      let stdout = "";
      try {
        execFileSync("node", [CLI_BIN, "static", "--root", root, "--mode", "consumer", "--json"], {
          encoding: "utf8",
        });
      } catch (err) {
        exitCode = err.status;
        stdout = err.stdout;
      }
      assert.equal(exitCode, 1);
      const cliJson = JSON.parse(stdout);
      assert.equal(cliJson.static.primitivesDir, null);
      assert.equal(
        cliJson.static.violations.filter((v) => v.rule === "raw-html-control").length,
        1
      );
    }
  );
});

test("stage4 P1-09: DOM focus bloom enforces rest-vs-focus diff, >= 1.5px geometry, and Tab coverage", () => {
  // 1. Resting shadow unchanged on focus -> FAILS focus-no-visual-change
  const unchanged = evaluateFocusProbeSample({
    selector: "button[data-slot='button']",
    restBoxShadow: "0px 0px 0px 2px rgb(0, 113, 227)",
    boxShadow: "0px 0px 0px 2px rgb(0, 113, 227)",
    outlineStyle: "none",
    outlineWidth: "0px",
    hostBgLayers: [{ color: "#ffffff", opacity: 1 }],
  });
  assert.equal(unchanged.length, 1);
  assert.equal(unchanged[0].rule, "focus-no-visual-change");

  // 2. Blurred elevation shadow (0 4px 12px 0) -> FAILS focus-bloom-geometry
  const blurredElevation = evaluateFocusProbeSample({
    selector: "button[data-slot='button']",
    restBoxShadow: "none",
    boxShadow: "0px 4px 12px 0px rgba(0, 0, 0, 0.45)",
    outlineStyle: "none",
    outlineWidth: "0px",
    hostBgLayers: [{ color: "#ffffff", opacity: 1 }],
  });
  assert.equal(blurredElevation.length, 1);
  assert.equal(blurredElevation[0].rule, "focus-bloom-geometry");

  // 3. 1px border shadow (0 0 0 1px) -> FAILS focus-bloom-geometry
  const hairline = evaluateFocusProbeSample({
    selector: "button[data-slot='button']",
    restBoxShadow: "none",
    boxShadow: "0px 0px 0px 1px rgb(0, 113, 227)",
    outlineStyle: "none",
    outlineWidth: "0px",
    hostBgLayers: [{ color: "#ffffff", opacity: 1 }],
  });
  assert.equal(hairline.length, 1);
  assert.equal(hairline[0].rule, "focus-bloom-geometry");

  // 4. Resting elevation shadow PLUS newly-added 2px focus bloom -> PASSES!
  const validWithRestShadow = evaluateFocusProbeSample({
    selector: "button[data-slot='button']",
    restBoxShadow: "0px 1px 2px 0px rgba(0, 0, 0, 0.12)",
    boxShadow: "0px 1px 2px 0px rgba(0, 0, 0, 0.12), 0px 0px 0px 2px rgb(0, 113, 227)",
    outlineStyle: "none",
    outlineWidth: "0px",
    hostBgLayers: [{ color: "#ffffff", opacity: 1 }],
  });
  assert.equal(validWithRestShadow.length, 0, JSON.stringify(validWithRestShadow, null, 2));

  // 5. Incomplete Tab traversal coverage -> FAILS focus-traversal-incomplete
  assert.equal(
    evaluateTabTraversalCoverage({
      totalTabbable: 80,
      visitedCount: 40,
      cycled: false,
      hitCap: true,
      maxTabStops: 40,
    })[0].rule,
    "focus-traversal-incomplete"
  );
  assert.equal(
    evaluateTabTraversalCoverage({
      totalTabbable: 5,
      visitedCount: 0,
      cycled: false,
      hitCap: false,
      nullSkips: 3,
    })[0].rule,
    "focus-traversal-incomplete"
  );
  assert.equal(
    evaluateTabTraversalCoverage({
      totalTabbable: 12,
      visitedCount: 12,
      cycled: true,
      hitCap: false,
    }).length,
    0
  );
});

test("stage4 P2 hardening: :not() bare-element bypass, bracket portability, src/dist, empty src, and --zoom 0", () => {
  // :not(.tb-*) and :not([data-slot]) bare elements + bracket portability + src/dist/Raw2.tsx
  withTempFixture(
    {
      "src/styles/not-bypass.css": `
        button:not(.tb-x) { outline: 0; }
        :not([data-slot]) input { border: 0; }
      `,
      "src/pages/PortabilityBypass.tsx": `
        export function Bypass() {
          const s1 = window["localStorage"].getItem("k");
          const s2 = sessionStorage.getItem("k");
          const { documentElement } = document;
          const de = document["documentElement"];
          return <span>{String(s1)}{String(s2)}{String(documentElement)}{String(de)}</span>;
        }
      `,
      "src/dist/Raw2.tsx": `
        export function Raw2() {
          return <button>Hidden in src/dist</button>;
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer", strictPortability: true });
      assert.equal(res.ok, false);
      assert.equal(res.violations.filter((v) => v.rule === "css-bare-element").length, 2);
      assert.equal(res.violations.filter((v) => v.rule === "portability-global-access").length, 4);
      assert.equal(res.violations.filter((v) => v.rule === "raw-html-control").length, 1);
    }
  );

  // Empty --src directory must FAIL with no-files-matched (never false PASS!)
  withTempFixture({ "src/.keep": "" }, (root) => {
    const res = runStaticCheck({ root, src: ["src"] });
    assert.equal(res.ok, false);
    assert.equal(res.violations[0].rule, "no-files-matched");
  });

  // --zoom 0 disables zoom reflow; --zoom 200 covers ALL requested themes
  const zoomOff = resolveZoomConfig({ zoom: 0 }, ALL_THEMES);
  assert.equal(zoomOff.zoomPercent, 0);
  assert.equal(zoomOff.enabled, false);
  assert.deepEqual(zoomOff.themes, []);

  const zoomAll = resolveZoomConfig({ zoom: 200 }, ALL_THEMES);
  assert.equal(zoomAll.enabled, true);
  assert.equal(zoomAll.themes.length, 10);

  const parsedZoomZero = parseCliArgs(["dom", "--url", "http://localhost:3000", "--zoom", "0"]);
  assert.equal(parsedZoomZero.options.zoom, 0);
});

test("stage4 wave-b2 P1-02: evaluateTabTraversalCoverage fails on abortedOnNulls and hitCap even when visitedCount > 0", () => {
  // Aborted after 3 consecutive null/zero-rect steps after visiting some controls -> MUST FAIL!
  const aborted = evaluateTabTraversalCoverage({
    totalTabbable: 10,
    visitedCount: 3,
    cycled: false,
    hitCap: false,
    abortedOnNulls: true,
    droppedNullSteps: 3,
  });
  assert.equal(aborted.length, 1);
  assert.equal(aborted[0].rule, "focus-traversal-incomplete");
  assert.match(aborted[0].message, /consecutive null\/zero-rect/i);

  // Hit cap on final step (even if final step was null/dropped) with visitedCount > 0 -> MUST FAIL!
  const capped = evaluateTabTraversalCoverage({
    totalTabbable: 20,
    visitedCount: 15,
    cycled: false,
    hitCap: true,
    abortedOnNulls: false,
    maxTabStops: 16,
    droppedNullSteps: 1,
  });
  assert.equal(capped.length, 1);
  assert.equal(capped[0].rule, "focus-traversal-incomplete");
  assert.match(capped[0].message, /maxTabStops/i);

  // Complete cycle with transient null skip -> PASSES!
  const cleanCycle = evaluateTabTraversalCoverage({
    totalTabbable: 10,
    visitedCount: 10,
    cycled: true,
    hitCap: false,
    abortedOnNulls: false,
    droppedNullSteps: 1,
  });
  assert.equal(cleanCycle.length, 0);
});

test("stage4 wave-b2 P2: catches aliased React createElement / jsx / namespace imports without false positives", () => {
  withTempFixture(
    {
      "src/pages/AliasedFactory.tsx": `
        import * as R from "react";
        import { createElement as ce } from "react";
        import { jsx as _j, jsxs as _js } from "react/jsx-runtime";
        import { make as notReact } from "./helpers";

        export function AliasedFactory() {
          const { createElement: h } = R;
          return (
            <div>
              {ce("button", null, "Aliased Button")}
              {R.createElement("input", { type: "text" })}
              {R["createElement"]("textarea", null)}
              {_j("select", {})}
              {_js("div", { role: "menuitem" })}
              {h("dialog", { open: true })}
              {/* Non-React helper MUST NOT false-positive */}
              {notReact("button", { label: "ok" })}
              {/* Narrow hidden file input exception still honored */}
              {ce("input", { type: "file", hidden: true })}
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);
      const raw = res.violations.filter((v) => v.rule === "raw-html-control");
      // ce("button"), R.createElement("input"), R["createElement"]("textarea"), _j("select"), _js("div", role:menuitem), h("dialog") = 6
      assert.equal(raw.length, 6, JSON.stringify(raw, null, 2));
    }
  );
});

// ============================================================================
// 6. WAVE C SLICE 3 REGRESSION SUITE (P1-2, P1-3, P1-26..30)
// ============================================================================

test("wave-c P1-03: catches shorthand/computed/spread inline RTL, .join()/tv(), symlinks with cycles, and TS parse errors", () => {
  withTempFixture(
    {
      "src/pages/InlineRtlBypass.tsx": `
        export function InlineRtlBypass({ marginLeft, box }: { marginLeft: number; box: Record<string, unknown> }) {
          const badge = tv({ base: "ml-2 border-l-2" });
          return (
            <div
              className={["flex", "pl-4"].join(" ")}
              style={{
                marginLeft,
                ["paddingRight"]: 8,
                [\`left\`]: 0,
                ...box,
                marginInlineStart: 4,
              }}
            >
              <span className={[true && "mr-2"].filter(Boolean).join(" ")}>{String(badge)}</span>
              {/* tabula-allow-physical */}
              <span style={{ ...box }} />
            </div>
          );
        }
      `,
      "src/pages/BrokenSyntax.tsx": `
        export function BrokenSyntax() {
          return <div ;; }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);
      const rtlCss = res.violations.filter((v) => v.rule === "physical-rtl-css");
      const rtlClass = res.violations.filter((v) => v.rule === "physical-rtl-class");
      const parseErrs = res.violations.filter((v) => v.rule === "ts-parse-error");
      // style={{ marginLeft, ["paddingRight"]: 8, [`left`]: 0, ...box }} = 4 (second ...box is allowlisted)
      assert.equal(rtlCss.length, 4, JSON.stringify(rtlCss, null, 2));
      // tv: ml-2, border-l-2; .join: pl-4; .filter.join: mr-2 = 4
      assert.equal(rtlClass.length, 4, JSON.stringify(rtlClass, null, 2));
      assert.ok(parseErrs.length >= 1, JSON.stringify(parseErrs, null, 2));
    }
  );

  // Symlink traversal + cyclic symlink guard
  const externalDir = fs.mkdtempSync(path.join(os.tmpdir(), "tabula-symlink-target-"));
  try {
    fs.writeFileSync(
      path.join(externalDir, "LinkedBad.tsx"),
      `export function LinkedBad() { return <button className="pl-4">Linked</button>; }`,
      "utf8"
    );
    withTempFixture(
      {
        "src/pages/Clean.tsx": `export function Clean() { return <div className="ps-4">OK</div>; }`,
      },
      (root) => {
        fs.symlinkSync(externalDir, path.join(root, "src/linked-pkg"));
        // Deliberate symlink cycle back to src/
        fs.symlinkSync(path.join(root, "src"), path.join(root, "src/cycle-loop"));
        const res = runStaticCheck({ root, mode: "consumer" });
        assert.equal(res.ok, false);
        assert.ok(
          res.violations.some((v) => v.rule === "raw-html-control" && v.file.includes("LinkedBad.tsx")),
          JSON.stringify(res.violations, null, 2)
        );
      }
    );
  } finally {
    fs.rmSync(externalDir, { recursive: true, force: true });
  }
});

test("wave-c P1-02/P1-28/P1-29/P1-30: subset-cycle trap, strict themes, background-image, stuck switch, and templates ^1.0.0", () => {
  // P1-2: Subset-cycle trap fails when cycled && visitedCount < expectedReachable
  const trap = evaluateTabTraversalCoverage({
    totalTabbable: 10,
    visitedCount: 2,
    cycled: true,
  });
  assert.equal(trap.length, 1);
  assert.equal(trap[0].rule, "focus-traversal-incomplete");
  assert.match(trap[0].message, /subset focus trap/i);

  // Radio group collapse (10 inputs -> 6 reachable stops, all 6 visited) passes
  const radioCollapsed = evaluateTabTraversalCoverage({
    totalTabbable: 10,
    expectedReachable: 6,
    visitedCount: 6,
    cycled: true,
  });
  assert.equal(radioCollapsed.length, 0);

  // P1-28: Strict theme validation rejects typos/case mismatches (exit 2 via CLI)
  assert.deepEqual(validateThemes(["washi", "sumi"]), ["washi", "sumi"]);
  assert.throws(() => validateThemes(["Sumi"]), /Unknown theme/i);
  assert.throws(() => validateThemes(["sumii"]), /Unknown theme/i);
  assert.throws(() => parseCliArgs(["dom", "--url", "http://localhost:3000", "--themes", "Sumi"]));
  let themeExit = 0;
  try {
    execFileSync("node", [CLI_BIN, "dom", "--url", "http://localhost:3000", "--themes", "sumii"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    themeExit = err.status;
  }
  assert.equal(themeExit, 2);

  // P1-29: Non-solid background-image fails unless data-contrast-verified="true"
  const gradFail = evaluateTextContrastSamples([
    {
      selector: ".hero-title",
      text: "Hero",
      fgColor: "#111214",
      bgLayers: [{ color: "rgba(0,0,0,0)", backgroundImage: "linear-gradient(#000, #333)" }],
    },
  ]);
  assert.equal(gradFail.length, 1);
  assert.equal(gradFail[0].rule, "unverifiable-background-image");

  const gradVerified = evaluateTextContrastSamples([
    {
      selector: ".hero-title",
      text: "Hero",
      fgColor: "#111214",
      contrastVerified: true,
      bgLayers: [{ color: "#ffffff", backgroundImage: "linear-gradient(#fff, #f8fafc)" }],
    },
  ]);
  assert.equal(gradVerified.length, 0);

  // Opaque solid card/composer layer occludes ancestor background-image behind it -> PASSES!
  const occludedGrad = evaluateTextContrastSamples([
    {
      selector: 'textarea[data-slot="composer-textarea"]::placeholder',
      text: "Ask anything",
      fgColor: "#4b5563",
      bgLayers: [
        { color: "rgba(0,0,0,0)", backgroundImage: "linear-gradient(to top, #fff 78%, transparent)" },
        { color: "#ffffff", opacity: 1, backgroundImage: "none" },
        { color: "rgba(0,0,0,0)", opacity: 1, backgroundImage: "none" },
      ],
    },
  ]);
  assert.equal(occludedGrad.length, 0);

  const hoverGradFail = evaluateHoverProbeSample({
    selector: "button[data-slot='button']",
    fgColor: "#ffffff",
    bgLayers: [{ color: "rgba(0,0,0,0)", backgroundImage: "url(/hero.png)" }],
  });
  assert.equal(hoverGradFail[0].rule, "unverifiable-background-image");

  const menuGradFail = evaluateDestructiveMenuSample({
    selector: "[data-slot='menu-item'][data-tone='destructive']",
    fgColor: "#991b1b",
    bgLayers: [{ color: "#fef2f2", backgroundImage: "linear-gradient(#000, #111)" }],
  });
  assert.equal(menuGradFail[0].rule, "unverifiable-background-image");

  // P1-30a: Stuck switch that fails to toggle fails with switch-toggle-noop
  const stuckSwitch = evaluateSwitchProbeSample({
    selector: "button[data-slot='switch']",
    beforeChecked: false,
    afterChecked: false,
    toggled: false,
    off: { trackColor: "#6e7480", thumbColor: "#ffffff", hostBgLayers: [{ color: "#f5f5f5" }] },
  });
  assert.ok(stuckSwitch.some((v) => v.rule === "switch-toggle-noop"));

  // P1-30c: Starter templates use ^1.0.0 (zero workspace:* protocol)
  const repoRoot = path.resolve(__dirname, "../../..");
  for (const rel of ["templates/vite-react/package.json", "templates/vanilla-sidecar/package.json"]) {
    const pkgPath = path.join(repoRoot, rel);
    if (fs.existsSync(pkgPath)) {
      const raw = fs.readFileSync(pkgPath, "utf8");
      assert.equal(raw.includes("workspace:"), false, `${rel} must not contain workspace:*`);
      const parsed = JSON.parse(raw);
      assert.equal(parsed.dependencies["@tabula-ui/tokens"], "^1.0.0");
    }
  }
});

test("wave-c P1-26/P1-27: tabula-check all preserves static results on DOM throw AND pipes >64KB JSON cleanly", () => {
  // P1-26: `tabula-check all` without --url throws in DOM phase, MUST still emit static violations!
  withTempFixture(
    {
      "src/pages/BadAll.tsx": `export function BadAll() { return <button className="pl-4">Bad</button>; }`,
    },
    (root) => {
      let exitCode = 0;
      let stdout = "";
      try {
        execFileSync("node", [CLI_BIN, "all", "--root", root, "--mode", "consumer", "--json"], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (err) {
        exitCode = err.status;
        stdout = err.stdout;
      }
      assert.equal(exitCode, 2);
      const parsed = JSON.parse(stdout);
      assert.equal(parsed.command, "all");
      assert.equal(parsed.ok, false);
      assert.ok(parsed.static.violations.length >= 2, "static violations must be preserved on DOM throw");
      assert.match(parsed.domError, /--url/i);
    }
  );

  // P1-27: > 64KB piped JSON must not truncate (process.exitCode lets stdout drain)
  const manyButtons = Array.from({ length: 350 }, (_, i) => `<button key={${i}}>B${i}</button>`).join("\n");
  withTempFixture(
    {
      "src/pages/HugeViolations.tsx": `export function Huge() { return <div>\n${manyButtons}\n</div>; }`,
    },
    (root) => {
      let exitCode = 0;
      let stdout = "";
      try {
        execFileSync("node", [CLI_BIN, "static", "--root", root, "--mode", "consumer", "--json"], {
          encoding: "utf8",
          maxBuffer: 10 * 1024 * 1024,
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (err) {
        exitCode = err.status;
        stdout = err.stdout;
      }
      assert.equal(exitCode, 1);
      assert.ok(stdout.length > 70_000, `Expected >70KB JSON output, got ${stdout.length} bytes`);
      const parsed = JSON.parse(stdout);
      assert.equal(parsed.static.violations.length, 350);
    }
  );
});

// ============================================================================
// 7. WAVE D SLICE B REGRESSION SUITE (Theme Signatures, Input/Placeholder, Cross-Cell Touch, ActiveDescendant, LICENSE)
// ============================================================================

test("wave-d: exact color-scheme and per-theme palette signature verification", () => {
  // Ambiguous "light dark" MUST FAIL for both light and dark modes
  assert.equal(evaluateColorScheme("washi", "light dark").length, 1);
  assert.equal(evaluateColorScheme("sumi", "light dark").length, 1);
  assert.equal(evaluateColorScheme("washi", "light").length, 0);
  assert.equal(evaluateColorScheme("sumi", "dark").length, 0);

  // Distinct palettes across modes pass; duplicate palette across two themes fails!
  const seen = new Map();
  assert.equal(
    evaluateThemePaletteSignature(
      "washi",
      { background: "#ffffff", foreground: "#111827", primary: "#0071e3", accent: "#e6e8ec" },
      seen
    ).length,
    0
  );
  assert.equal(
    evaluateThemePaletteSignature(
      "sumi",
      { background: "#111214", foreground: "#f3f4f6", primary: "#5aa9ff", accent: "#22252b" },
      seen
    ).length,
    0
  );
  // Same palette reused for nord-light -> FAILS theme-palette-unchanged!
  const dup = evaluateThemePaletteSignature(
    "nord-light",
    { background: "#ffffff", foreground: "#111827", primary: "#0071e3", accent: "#e6e8ec" },
    seen
  );
  assert.ok(dup.some((v) => v.rule === "theme-palette-unchanged"));

  // Wrong polarity (dark theme resolving to white canvas) -> FAILS theme-palette-polarity!
  const wrongPol = evaluateThemePaletteSignature("nord-dark", {
    background: "#ffffff",
    foreground: "#111827",
  });
  assert.ok(wrongPol.some((v) => v.rule === "theme-palette-polarity"));

  // Explicit expected signature mismatch -> FAILS theme-palette-mismatch!
  const mismatch = evaluateThemePaletteSignature(
    "washi",
    { background: "#ffffff", foreground: "#111827", primary: "#ff0000" },
    null,
    { washi: { primary: "#0071e3" } }
  );
  assert.ok(mismatch.some((v) => v.rule === "theme-palette-mismatch"));
});

test("wave-d: input value & ::placeholder contrast and cross-cell calendar touch overlap", () => {
  // Faint ::placeholder (opacity 0.45 on muted gray -> < 4.5:1) fails even without axe-core
  const fieldContrast = evaluateTextContrastSamples([
    {
      selector: 'input[data-slot="input"]::placeholder',
      text: "Enter API key...",
      fgColor: "#6b7280",
      fgOpacity: 0.45,
      bgLayers: [{ color: "#ffffff" }],
    },
    {
      selector: 'input[data-slot="input"][value]',
      text: "Typed value",
      fgColor: "#111827",
      fgOpacity: 1,
      bgLayers: [{ color: "#ffffff" }],
    },
  ]);
  assert.equal(fieldContrast.length, 1);
  assert.equal(fieldContrast[0].rule, "text-contrast");
  assert.match(fieldContrast[0].selector, /::placeholder/);

  // Cross-cell calendar day overlap (different parentGroupId gridcells, SAME compositeGroupId role="grid")
  const calOverlap = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'button[data-slot="calendar-day"]',
      parentGroupId: "cell-1",
      compositeGroupId: "grid-1",
      hitRect: { left: 10, top: 10, right: 54, bottom: 54 },
    },
    {
      id: "e2",
      ancestorIds: [],
      selector: 'button[data-slot="calendar-day"]',
      parentGroupId: "cell-2",
      compositeGroupId: "grid-1",
      hitRect: { left: 50, top: 10, right: 94, bottom: 54 },
    },
  ]);
  assert.equal(calOverlap.length, 1);
  assert.equal(calOverlap[0].rule, "touch-target-overlap");
});

test("wave-d: static aria-activedescendant rejects disabled inputs and href-less anchors; CLI --json usage errors", () => {
  withTempFixture(
    {
      "src/components/ui/combo.tsx": `
        export function BadCombo({ id, busy }: { id: string; busy: boolean }) {
          return (
            <div data-slot="combo">
              <input disabled aria-activedescendant={id} />
              <button disabled={true} aria-activedescendant={id}>No</button>
              <input type="hidden" aria-activedescendant={id} />
              <a aria-activedescendant={id}>No href</a>
              <a href="" aria-activedescendant={id}>Empty href</a>
              <input tabIndex={-1} aria-activedescendant={id} />
              {/* Valid focusable owners MUST pass */}
              <input aria-activedescendant={id} />
              <input disabled={busy} aria-activedescendant={id} />
              <a href="/items" aria-activedescendant={id}>Valid link</a>
              <a tabIndex={0} aria-activedescendant={id}>Focusable anchor</a>
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "library", primitivesDir: "components/ui" });
      assert.equal(res.ok, false);
      const a11y = res.violations.filter((v) => v.rule === "a11y-activedescendant-nonfocusable");
      assert.equal(a11y.length, 6, JSON.stringify(a11y, null, 2));
    }
  );

  // CLI usage error with --json returns structured JSON envelope + exit code 2
  let exitCode = 0;
  let stdout = "";
  try {
    execFileSync("node", [CLI_BIN, "dom", "--url", "http://localhost:3000", "--themes", "Sumi", "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    exitCode = err.status;
    stdout = err.stdout;
  }
  assert.equal(exitCode, 2);
  const errJson = JSON.parse(stdout);
  assert.equal(errJson.ok, false);
  assert.match(errJson.error, /Unknown theme/i);

  // Package includes LICENSE & README.md in published files
  const pkgJson = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8")
  );
  assert.ok(pkgJson.files.includes("LICENSE"));
  assert.ok(pkgJson.files.includes("README.md"));
  assert.ok(fs.existsSync(path.resolve(__dirname, "../LICENSE")));
  assert.ok(fs.existsSync(path.resolve(__dirname, "../README.md")));
});

// ============================================================================
// 8. WAVE E SLICE 3 REGRESSION SUITE (Group Opacity, Backdrop Overlap, --styles, Sibling/:has, not(forced-colors), Non-Literal style, Physical Positions)
// ============================================================================

test("wave-e P1-20: true CSS group opacity compositing catches #000 + opacity:0.5 #1e1e1e + #f0f0f0 (4.34:1 FAIL)", () => {
  // Exact Claude reproduction:
  // Canvas #000000, parent { background: #1e1e1e, opacity: 0.5 }, child { color: #f0f0f0, opacity: 1 }
  // Flattened group -> bg=#0f0f0f, fg=#787878 -> 4.34:1 < 4.5:1 (FAIL!)
  const { fg, bg } = compositeForegroundAndBackground(
    "#f0f0f0",
    [
      { color: "#1e1e1e", opacity: 0.5 },
      { color: "rgba(0, 0, 0, 0)", opacity: 1 },
    ],
    "#000000",
    1
  );
  assert.equal(bg.hex, "#0f0f0f");
  assert.equal(fg.hex, "#787878");
  const ratio = computeContrast(fg, bg);
  assert.ok(ratio > 4.3 && ratio < 4.4, `Expected ~4.34:1, got ${ratio.toFixed(2)}:1`);

  // Must FAIL in evaluateTextContrastSamples (both with fgSelfOpacity=1 and legacy cumulative fgOpacity=0.5)
  for (const extra of [{ fgSelfOpacity: 1 }, { fgOpacity: 0.5 }]) {
    const violations = evaluateTextContrastSamples(
      [
        {
          selector: "p.dimmed-card-text",
          text: "Dimmed card copy",
          fgColor: "#f0f0f0",
          ...extra,
          bgLayers: [
            { color: "#1e1e1e", opacity: 0.5 },
            { color: "rgba(0, 0, 0, 0)", opacity: 1 },
          ],
        },
      ],
      "#000000"
    );
    assert.equal(violations.length, 1, JSON.stringify(violations));
    assert.equal(violations[0].rule, "text-contrast");
    assert.ok(violations[0].ratio < 4.5, `Expected < 4.5, got ${violations[0].ratio}`);
  }

  // Same setup at opacity: 1 passes easily (> 14:1)
  const opaquePass = evaluateTextContrastSamples(
    [
      {
        selector: "p.opaque-card-text",
        text: "Opaque card copy",
        fgColor: "#f0f0f0",
        fgSelfOpacity: 1,
        bgLayers: [
          { color: "#1e1e1e", opacity: 1 },
          { color: "rgba(0, 0, 0, 0)", opacity: 1 },
        ],
      },
    ],
    "#000000"
  );
  assert.equal(opaquePass.length, 0);

  // Hover & destructive menu probes also use group-opacity compositing
  const hoverFail = evaluateHoverProbeSample(
    {
      selector: 'button[data-slot="button"]',
      fgColor: "#f0f0f0",
      bgLayers: [{ color: "#1e1e1e", opacity: 0.5 }],
    },
    "#000000"
  );
  assert.equal(hoverFail.length, 1);
  assert.equal(hoverFail[0].rule, "hover-contrast");
});

test("wave-e P1-20: non-ancestor painted backdrop overlap & prototype-safe runtime data-slot check", () => {
  // Overlapping <img> or ::before gradient behind text fails unless data-contrast-verified="true"
  const imgOverlap = evaluateTextContrastSamples([
    {
      selector: "h2.hero-caption",
      text: "Hero caption over sibling img",
      fgColor: "#111214",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      overlappingBackdrop: "<img>",
      contrastVerified: false,
    },
  ]);
  assert.equal(imgOverlap.length, 1);
  assert.equal(imgOverlap[0].rule, "unverifiable-backdrop-overlap");

  const pseudoOverlap = evaluateTextContrastSamples([
    {
      selector: "span.badge-label",
      text: "Badge over ::before gradient",
      fgColor: "#111214",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      overlappingBackdrop: "div::before (linear-gradient(#000, #fff))",
      contrastVerified: false,
    },
  ]);
  assert.equal(pseudoOverlap.length, 1);
  assert.equal(pseudoOverlap[0].rule, "unverifiable-backdrop-overlap");

  // Explicitly verified backdrop passes
  const verifiedPass = evaluateTextContrastSamples([
    {
      selector: "h2.hero-caption",
      text: "Verified caption",
      fgColor: "#111214",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      overlappingBackdrop: "<img>",
      contrastVerified: true,
    },
  ]);
  assert.equal(verifiedPass.length, 0);

  // Prototype property tag name (e.g. "constructor" / "toString") must not crash evaluateRuntimeDataSlots
  const protoSafe = evaluateRuntimeDataSlots([
    {
      selector: "constructor",
      tag: "constructor",
      role: "button",
      dataSlot: null,
      parentDataSlot: "input-shell",
      isSrOnlyOrHidden: false,
    },
  ]);
  assert.equal(protoSafe.length, 1);
  assert.equal(protoSafe[0].rule, "missing-runtime-data-slot");
});

test("wave-e P1-19: explicit --styles target matching 0 .css files emits empty-styles-target violation", () => {
  withTempFixture(
    {
      "src/pages/Clean.tsx": `export function Clean() { return <div className="ps-4">OK</div>; }`,
      "empty-styles/README.txt": "no css files here",
    },
    (root) => {
      const res = runStaticCheck({
        root,
        mode: "consumer",
        src: ["src"],
        styles: ["empty-styles"],
      });
      assert.equal(res.ok, false);
      assert.ok(
        res.violations.some((v) => v.rule === "empty-styles-target"),
        JSON.stringify(res.violations, null, 2)
      );

      // CLI must also exit 1 when --styles points to an existing empty dir
      let exitCode = 0;
      try {
        execFileSync(
          "node",
          [CLI_BIN, "static", "--root", root, "--mode", "consumer", "--src", "src", "--styles", "empty-styles"],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
        );
      } catch (err) {
        exitCode = err.status;
      }
      assert.equal(exitCode, 1);
    }
  );
});

test("wave-e P1-20: static CSS sibling combinator, :has() scope bypass, @media not (forced-colors: active), and physical position properties", () => {
  withTempFixture(
    {
      "src/styles/bypasses.css": `
        @layer components {
          .tb-card ~ button { color: red; }
          .tb-card + input { color: red; }
          div:has(.tb-card) button { color: red; }
          button:has(.tb-icon) { color: red; }

          /* Valid scoped selectors MUST pass */
          .tb-card > div + button { color: inherit; }
          [data-slot="card"]:has(> input) { color: inherit; }

          @media not (forced-colors: active) {
            [data-slot="button"]:focus-visible {
              outline-offset: 2px;
            }
          }
          @media (forced-colors: active), screen {
            [data-slot="input"]:focus-visible {
              outline-offset: 2px;
            }
          }
          /* Positive forced-colors media MUST pass */
          @media (forced-colors: active) {
            [data-slot="button"]:focus-visible {
              outline: 2px solid CanvasText;
              outline-offset: 2px;
            }
          }

          .tb-media {
            object-position: left center;
            mask-position: right top;
            -webkit-mask-position: left;
            background: #fff left top no-repeat;
          }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "library", src: ["src"] });
      assert.equal(res.ok, false);

      const bare = res.violations.filter((v) => v.rule === "css-bare-element");
      assert.equal(bare.length, 4, JSON.stringify(bare, null, 2));

      const ring = res.violations.filter((v) => v.rule === "css-forbidden-ring");
      assert.equal(ring.length, 2, JSON.stringify(ring, null, 2));

      const rtl = res.violations.filter((v) => v.rule === "physical-rtl-css");
      assert.equal(rtl.length, 4, JSON.stringify(rtl, null, 2));
    }
  );
});

test("wave-e P1-20: non-literal style={s} and object-left/object-right Tailwind classes", () => {
  withTempFixture(
    {
      "src/pages/BadStyles.tsx": `
        import type React from "react";
        const sneaky = { paddingLeft: 12 };
        const cleanBar = { "--bar-h": "40%" } as React.CSSProperties;
        export function BadStyles({ extStyle, active }: { extStyle: React.CSSProperties; active: boolean }) {
          return (
            <div>
              <div style={sneaky} />
              <div style={extStyle} />
              <div style={active ? undefined : { marginRight: 8 }} />
              <img className="object-left object-right-top" alt="" />
              {/* Clean usages MUST pass */}
              <div style={cleanBar} />
              <div style={active ? undefined : { width: "50%" }} />
              {/* tabula-allow-physical */}
              <div style={extStyle} />
            </div>
          );
        }
      `,
      "src/components/ui/primitive-box.tsx": `
        import type React from "react";
        export function PrimitiveBox({ style }: { style?: React.CSSProperties }) {
          return <div data-slot="primitive-box" style={style} />;
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "library", primitivesDir: "components/ui" });
      assert.equal(res.ok, false);

      const styleViolations = res.violations.filter((v) => v.rule === "physical-rtl-css");
      // 3 violations: sneaky (paddingLeft), unresolvable extStyle, conditional marginRight
      // cleanBar, conditional width, allowlisted extStyle, and PrimitiveBox style={style} MUST pass!
      assert.equal(styleViolations.length, 3, JSON.stringify(styleViolations, null, 2));

      const classViolations = res.violations.filter((v) => v.rule === "physical-rtl-class");
      assert.equal(classViolations.length, 2, JSON.stringify(classViolations, null, 2));
    }
  );
});

// ============================================================================
// 9. WAVE F SLICE B REGRESSION SUITE (focus-visible miss, cross-parent touch overlap, per-target --src)
// ============================================================================

test("wave-f P1-13: keyboard Tab stop missing :focus-visible or unevaluated stop MUST NOT be silently skipped", () => {
  // Sample with matchesFocusVisible: false flags focus-visible-missing AND still evaluates bloom
  const missedFocusVisible = evaluateFocusProbeSample({
    selector: 'button[data-slot="button"]',
    matchesFocusVisible: false,
    restBoxShadow: "none",
    boxShadow: "none",
    outlineStyle: "none",
    outlineWidth: "0px",
    hostBgLayers: [{ color: "#ffffff", opacity: 1 }],
  });
  assert.ok(
    missedFocusVisible.some((v) => v.rule === "focus-visible-missing"),
    JSON.stringify(missedFocusVisible, null, 2)
  );
  assert.ok(
    missedFocusVisible.some((v) => v.rule === "focus-no-visual-change"),
    JSON.stringify(missedFocusVisible, null, 2)
  );

  // Even if evaluatedCount < visitedCount on a complete cycle, evaluateTabTraversalCoverage FAILS!
  const droppedEval = evaluateTabTraversalCoverage({
    totalTabbable: 10,
    expectedReachable: 10,
    visitedCount: 10,
    evaluatedCount: 8,
    cycled: true,
  });
  assert.equal(droppedEval.length, 1);
  assert.equal(droppedEval[0].rule, "focus-traversal-incomplete");
  assert.match(droppedEval[0].message, /evaluated focus indicators on only 8 of 10/i);

  // Matching visitedCount === evaluatedCount passes
  const allEvaluated = evaluateTabTraversalCoverage({
    totalTabbable: 10,
    expectedReachable: 10,
    visitedCount: 10,
    evaluatedCount: 10,
    cycled: true,
  });
  assert.equal(allEvaluated.length, 0);
});

test("wave-f P1-14: cross-parent touch target overlap detected on same surface while respecting overlay & nested exclusions", () => {
  // Two buttons inside DIFFERENT wrapper parents on the same document surface -> MUST FAIL overlap!
  const crossParent = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'button[data-slot="button"]#a',
      parentGroupId: "wrapper-a",
      compositeGroupId: "wrapper-a",
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 10, right: 54, bottom: 54 },
    },
    {
      id: "e2",
      ancestorIds: [],
      selector: 'button[data-slot="button"]#b',
      parentGroupId: "wrapper-b",
      compositeGroupId: "wrapper-b",
      surfaceGroupId: "document",
      hitRect: { left: 48, top: 10, right: 92, bottom: 54 },
    },
  ]);
  assert.equal(crossParent.length, 1);
  assert.equal(crossParent[0].rule, "touch-target-overlap");

  // Same coordinates on DIFFERENT rendered surfaces (document vs floating overlay/fixed bar) -> PASSES
  const separateSurfaces = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'button[data-slot="button"]#doc',
      parentGroupId: "wrapper-a",
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 10, right: 54, bottom: 54 },
    },
    {
      id: "e2",
      ancestorIds: [],
      selector: 'button[data-slot="button"]#overlay',
      parentGroupId: "wrapper-b",
      surfaceGroupId: "s1",
      hitRect: { left: 10, top: 10, right: 54, bottom: 54 },
    },
  ]);
  assert.equal(separateSurfaces.length, 0);

  // Nested parent-child interactive controls on same surface -> excluded cleanly
  const nested = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'div[role="button"]',
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 10, right: 120, bottom: 60 },
    },
    {
      id: "e2",
      ancestorIds: ["e1"],
      selector: 'button[data-slot="icon-button"]',
      surfaceGroupId: "document",
      hitRect: { left: 70, top: 12, right: 114, bottom: 56 },
    },
  ]);
  assert.equal(nested.length, 0);

  // Scroll-clipped visibleHitRect prevents false overlap with control outside scroll container
  // when the clipped visible region is still >= 44x44px
  const scrollClipped = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'button[data-slot="icon-button"]',
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 200, right: 54, bottom: 284 },
      visibleHitRect: { left: 10, top: 200, right: 54, bottom: 256 },
    },
    {
      id: "e2",
      ancestorIds: [],
      selector: 'button[data-slot="icon-button"]',
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 270, right: 54, bottom: 314 },
      visibleHitRect: { left: 10, top: 270, right: 54, bottom: 314 },
    },
  ]);
  assert.equal(scrollClipped.length, 0);
});

test("wave-f P1-15: each explicit --src target must independently match >= 1 supported file (no valid target masking)", () => {
  withTempFixture(
    {
      "src/pages/Clean.tsx": `export function Clean() { return <div className="ps-4">OK</div>; }`,
      "package.json": `{"name":"fixture"}`,
      "empty-dir/README.md": "docs only",
    },
    (root) => {
      // --src src,package.json -> package.json has 0 supported TS/JS/CSS files -> MUST FAIL!
      const resJson = runStaticCheck({
        root,
        mode: "consumer",
        src: ["src", "package.json"],
      });
      assert.equal(resJson.ok, false);
      assert.ok(
        resJson.violations.some((v) => v.rule === "no-files-matched" && v.file === "package.json"),
        JSON.stringify(resJson.violations, null, 2)
      );

      // --src src,empty-dir -> empty-dir has 0 supported TS/JS/CSS files -> MUST FAIL!
      const resEmpty = runStaticCheck({
        root,
        mode: "consumer",
        src: ["src", "empty-dir"],
      });
      assert.equal(resEmpty.ok, false);
      assert.ok(
        resEmpty.violations.some((v) => v.rule === "no-files-matched" && v.file === "empty-dir"),
        JSON.stringify(resEmpty.violations, null, 2)
      );

      // CLI exits 1 on --src src,package.json
      let exitCode = 0;
      try {
        execFileSync(
          "node",
          [CLI_BIN, "static", "--root", root, "--mode", "consumer", "--src", "src,package.json"],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
        );
      } catch (err) {
        exitCode = err.status;
      }
      assert.equal(exitCode, 1);
    }
  );
});

// ============================================================================
// 10. WAVE G SLICE B REGRESSION SUITE (visibleHitRect touch-target-size + scoped menu probe)
// ============================================================================

test("wave-g P1-01: touch-target-size evaluates clipped visibleHitRect (rejects clipped 44x16 target)", () => {
  // Unclipped hitRect is 44x44, but visibleHitRect is clipped to 44x16 -> MUST FAIL touch-target-size!
  const clippedSmall = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'button[data-slot="button"]#clipped',
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 10, right: 54, bottom: 54 },
      visibleHitRect: { left: 10, top: 10, right: 54, bottom: 26 },
    },
  ]);
  assert.equal(clippedSmall.length, 1);
  assert.equal(clippedSmall[0].rule, "touch-target-size");
  assert.match(clippedSmall[0].message, /44\.0×16\.0px/);

  // Unclipped 44x44 visibleHitRect passes
  const fullVisible = evaluateTouchTargetsAndOverlap([
    {
      id: "e1",
      ancestorIds: [],
      selector: 'button[data-slot="button"]#ok',
      surfaceGroupId: "document",
      hitRect: { left: 10, top: 10, right: 54, bottom: 54 },
      visibleHitRect: { left: 10, top: 10, right: 54, bottom: 54 },
    },
  ]);
  assert.equal(fullVisible.length, 0);
});

test("wave-g P1-12: menu probe checks ALL destructive items in each opened popup and surfaces errors/truncation", () => {
  // Multiple destructive items in one popup: 1st passes, 2nd fails contrast -> MUST catch 2nd item!
  const multiItem = evaluateMenuProbeResults([
    {
      triggerSelector: 'button[data-slot="dropdown-menu-trigger"]("Actions")',
      opened: true,
      destructiveSamples: [
        {
          selector: '[data-slot="menu-item"][data-tone="destructive"]("Archive")',
          fgColor: "#991b1b",
          bgLayers: [{ color: "#fef2f2" }],
        },
        {
          selector: '[data-slot="menu-item"][data-tone="destructive"]("Delete Forever")',
          fgColor: "#fca5a5",
          bgLayers: [{ color: "#fef2f2" }],
        },
      ],
    },
  ]);
  assert.equal(multiItem.length, 1);
  assert.equal(multiItem[0].rule, "destructive-menu-focus-contrast");
  assert.match(multiItem[0].selector, /Delete Forever/);

  // Swallowed interaction error or trigger failing to open a popup -> MUST emit menu-probe-error!
  const errored = evaluateMenuProbeResults([
    {
      triggerSelector: 'button[data-slot="dropdown-menu-trigger"]("Broken")',
      opened: false,
      error: "locator.click: Timeout 2000ms exceeded",
      destructiveSamples: [],
    },
    {
      triggerSelector: 'button[data-slot="dropdown-menu-trigger"]("Noop")',
      opened: false,
      destructiveSamples: [],
    },
  ]);
  assert.equal(errored.length, 2);
  assert.equal(errored[0].rule, "menu-probe-error");
  assert.equal(errored[1].rule, "menu-probe-error");

  // Truncated coverage -> MUST emit menu-probe-incomplete!
  const truncated = evaluateMenuProbeResults([
    {
      triggerSelector: "document",
      opened: true,
      truncated: true,
      destructiveSamples: [],
    },
  ]);
  assert.equal(truncated.length, 1);
  assert.equal(truncated[0].rule, "menu-probe-incomplete");
});

// ============================================================================
// 11. WAVE H SLICE 3 REGRESSION SUITE (All 9 Verifier P1s)
// ============================================================================

test("wave-h P1-02/P1-23: ::after pointer-events:none ignored for touch expansion; fixed/sticky chrome grouped for overlap", () => {
  // ::after with pointer-events: none MUST NOT expand a 16x16 hit rect
  const baseRect = { left: 100, top: 100, right: 116, bottom: 116, width: 16, height: 16 };
  const inertAfter = computeTouchHitRect(baseRect, {
    content: '""',
    display: "block",
    visibility: "visible",
    pointerEvents: "none",
    width: "44px",
    height: "44px",
  });
  assert.deepEqual(inertAfter, { left: 100, top: 100, right: 116, bottom: 116 });
  const sizeFail = evaluateTouchTargetsAndOverlap([
    { selector: 'button[data-slot="checkbox"]', hitRect: inertAfter },
  ]);
  assert.equal(sizeFail.length, 1);
  assert.equal(sizeFail[0].rule, "touch-target-size");

  // Interactive ::after (pointer-events: auto) expands 16x16 to 44x44
  const interactiveAfter = computeTouchHitRect(baseRect, {
    content: '""',
    display: "block",
    visibility: "visible",
    pointerEvents: "auto",
    width: "44px",
    height: "44px",
  });
  assert.equal(interactiveAfter.right - interactiveAfter.left, 44);
  assert.equal(interactiveAfter.bottom - interactiveAfter.top, 44);

  // Two separate position:fixed buttons grouped on "fixed-chrome" -> overlap CAUGHT!
  const fixedOverlap = evaluateTouchTargetsAndOverlap([
    {
      id: "f1",
      ancestorIds: [],
      selector: 'button[data-slot="icon-button"]#fab1',
      surfaceGroupId: "fixed-chrome",
      hitRect: { left: 260, top: 700, right: 304, bottom: 744 },
    },
    {
      id: "f2",
      ancestorIds: [],
      selector: 'button[data-slot="icon-button"]#fab2',
      surfaceGroupId: "fixed-chrome",
      hitRect: { left: 280, top: 700, right: 324, bottom: 744 },
    },
  ]);
  assert.equal(fixedOverlap.length, 1);
  assert.equal(fixedOverlap[0].rule, "touch-target-overlap");
});

test("wave-h P1-03: --zoom rejects unsupported values (1..149) with exit 2 instead of silently skipping", () => {
  assert.throws(() => resolveZoomConfig({ zoom: 125 }, ALL_THEMES), /Invalid --zoom/i);
  assert.throws(() => resolveZoomConfig({ zoom: 100 }, ALL_THEMES), /Invalid --zoom/i);
  assert.throws(() => parseCliArgs(["dom", "--url", "http://localhost:3000", "--zoom", "125"]), /Invalid --zoom/i);

  let exitCode = 0;
  try {
    execFileSync("node", [CLI_BIN, "dom", "--url", "http://localhost:3000", "--zoom", "125"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    exitCode = err.status;
  }
  assert.equal(exitCode, 2);

  // --zoom 0 (disabled) and --zoom 200 (enabled) remain valid
  assert.equal(resolveZoomConfig({ zoom: 0 }, ALL_THEMES).enabled, false);
  assert.equal(resolveZoomConfig({ zoom: 200 }, ALL_THEMES).enabled, true);
});

test("wave-h P1-19/P1-22/P1-24: SVG fill-opacity contrast, visible-first hover cap, and --card palette signature", () => {
  // P1-19: SVG text with fill-opacity: 0.05 fails WCAG AA contrast!
  const svgFaint = evaluateTextContrastSamples([
    {
      selector: "text.chart-axis-label",
      text: "Q4 Revenue",
      fgColor: "#111214",
      fgSelfOpacity: 1,
      fillOpacity: 0.05,
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
    },
  ]);
  assert.equal(svgFaint.length, 1);
  assert.equal(svgFaint[0].rule, "text-contrast");

  // P1-22: 20 hidden elements before 5 visible elements MUST NOT consume the 16-node hover cap
  const mixed = [
    ...Array.from({ length: 20 }, (_, i) => ({ id: `hidden-${i}`, visible: false })),
    ...Array.from({ length: 5 }, (_, i) => ({ id: `vis-${i}`, visible: true })),
  ];
  const selected = selectVisibleHoverCandidates(mixed, 16);
  assert.equal(selected.length, 5);
  assert.equal(selected[0].id, "vis-0");

  // P1-24: --card included in expected signature mismatch AND distinct signature key
  const cardMismatch = evaluateThemePaletteSignature(
    "washi",
    { background: "#ffffff", foreground: "#111827", card: "#000000", primary: "#0071e3", accent: "#e6e8ec" },
    null,
    { washi: { card: "#f7f7f8" } }
  );
  assert.ok(cardMismatch.some((v) => v.rule === "theme-palette-mismatch" && v.message.includes("card=")));

  // Two themes sharing bg/fg/primary/accent but differing ONLY in --card are distinct
  const seen = new Map();
  assert.equal(
    evaluateThemePaletteSignature(
      "washi",
      { background: "#ffffff", foreground: "#111827", card: "#f7f7f8", primary: "#0071e3", accent: "#e6e8ec" },
      seen
    ).length,
    0
  );
  assert.equal(
    evaluateThemePaletteSignature(
      "nord-light",
      { background: "#ffffff", foreground: "#111827", card: "#eceff4", primary: "#0071e3", accent: "#e6e8ec" },
      seen
    ).length,
    0
  );
});

test("wave-h P1-04/P1-20/P1-21: role=button/switch/tab, non-*Class* const string binding, :is()/:where() AND scoping, inline outlineOffset", () => {
  withTempFixture(
    {
      "src/pages/WaveHBypasses.tsx": `
        const gap = "pl-4 outline-offset-2";
        const prose = "Click left button";
        export function WaveHBypasses() {
          return (
            <div>
              <div role="button">Fake btn</div>
              <span role="switch" aria-checked="false" />
              <div role="checkbox" />
              <div role="tab">Fake tab</div>
              <div role="slider" />
              <div className={gap} />
              <div style={{ outlineOffset: "2px" }} />
              <p>{prose}</p>
            </div>
          );
        }
      `,
      "src/styles/is-where-bypass.css": `
        @layer components {
          :is(button, .tb-card) { color: red; }
          :where(input, [data-slot="field"]) { color: red; }
          :is(div, .tb-card) button { color: red; }
          /* Valid all-scoped :is() / :where() MUST pass */
          :is(.tb-card, [data-slot="card"]) button { color: inherit; }
          :where([data-slot="button"], [data-slot="input"]) { color: inherit; }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);

      const rawCtrls = res.violations.filter((v) => v.rule === "raw-html-control");
      assert.equal(rawCtrls.length, 5, JSON.stringify(rawCtrls, null, 2));

      const rtlClasses = res.violations.filter((v) => v.rule === "physical-rtl-class");
      assert.equal(rtlClasses.length, 1, JSON.stringify(rtlClasses, null, 2));

      const rings = res.violations.filter((v) => v.rule === "css-forbidden-ring");
      // 1 from gap ("outline-offset-2") + 1 from inline style={{ outlineOffset: "2px" }}
      assert.equal(rings.length, 2, JSON.stringify(rings, null, 2));

      const bareCss = res.violations.filter((v) => v.rule === "css-bare-element");
      assert.equal(bareCss.length, 3, JSON.stringify(bareCss, null, 2));
    }
  );
});

// ============================================================================
// 12. WAVE I SLICE B REGRESSION SUITE (createElement style RTL/ring, switch error/visible cap, nested data-theme override)
// ============================================================================

test("wave-i P1-11: React.createElement / jsx factory calls check inline style physical RTL and outlineOffset", () => {
  withTempFixture(
    {
      "src/pages/FactoryStyleBad.tsx": `
        import React, { createElement } from "react";
        const sneaky = { paddingRight: 12 };
        export function FactoryStyleBad() {
          return React.createElement(
            "div",
            { style: { marginLeft: 16, outlineOffset: "2px" } },
            createElement("span", { style: sneaky }, "Hi"),
            // Clean logical style MUST pass
            createElement("span", { style: { marginInlineStart: 8 } }, "OK")
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);

      const rtl = res.violations.filter((v) => v.rule === "physical-rtl-css");
      // marginLeft + sneaky.paddingRight
      assert.equal(rtl.length, 2, JSON.stringify(rtl, null, 2));

      const ring = res.violations.filter((v) => v.rule === "css-forbidden-ring");
      // outlineOffset
      assert.equal(ring.length, 1, JSON.stringify(ring, null, 2));
    }
  );
});

test("wave-i P1-12/P1-13: switch probe error/restore surfacing, nested data-theme override guard, and --theme-root CLI flag", () => {
  // P1-12: switch click timeout & restore failure surface as switch-probe-error (never silently swallowed)
  const swErr = evaluateSwitchProbeSample({
    selector: 'button[data-slot="switch"]',
    error: "locator.click: Timeout 2000ms exceeded",
  });
  assert.equal(swErr.length, 1);
  assert.equal(swErr[0].rule, "switch-probe-error");

  const swRestoreFail = evaluateSwitchProbeSample({
    selector: 'button[data-slot="switch"]',
    beforeChecked: false,
    afterChecked: true,
    toggled: true,
    restoreFailed: true,
    off: { trackColor: "#6e7480", thumbColor: "#ffffff", hostBgLayers: [{ color: "#ffffff" }] },
    on: { trackColor: "#0071e3", thumbColor: "#ffffff", hostBgLayers: [{ color: "#ffffff" }] },
  });
  assert.ok(swRestoreFail.some((v) => v.rule === "switch-probe-error"));

  // P1-13: nested [data-theme="washi"] wrapping <main> or >= 50% of controls while auditing "sumi" -> FAILS!
  const pinnedFail = evaluateNestedThemeOverride("sumi", [
    { selector: 'div#app[data-theme="washi"]', theme: "washi", controlShare: 0.95, wrapsMain: true },
  ]);
  assert.equal(pinnedFail.length, 1);
  assert.equal(pinnedFail[0].rule, "nested-theme-override");

  // Intentional small theme preview swatch cards (< 50% controls, does not wrap <main>) -> PASSES!
  const smallSwatchPass = evaluateNestedThemeOverride("sumi", [
    { selector: 'div[data-theme="washi"]', theme: "washi", controlShare: 0.02, wrapsMain: false },
    { selector: 'div[data-theme="nord-light"]', theme: "nord-light", controlShare: 0.02, wrapsMain: false },
  ]);
  assert.equal(smallSwatchPass.length, 0);

  // CLI parses --theme-root cleanly
  const parsed = parseCliArgs([
    "dom",
    "--url",
    "http://localhost:3000",
    "--all-themes",
    "--theme-root",
    "#app",
  ]);
  assert.equal(parsed.options.themeRoot, "#app");
});

// ============================================================================
// 13. WAVE J SLICE B REGRESSION SUITE (zoom pageerror/blank guard, Tag="button" alias, dangerouslySetInnerHTML, canonical 10-mode expectedSignatures)
// ============================================================================

test("wave-j P1-01/P1-11: zoom reflow flags pageerror & blank zero-control pages; canonical 10-mode expectedSignatures catches swapped palettes", () => {
  // P1-01: Zoom reflow fails on uncaught pageerror or blank crashed page (0 visible controls)
  const zoomCrash = evaluateOverflowAndClipping({
    scrollWidth: 640,
    clientWidth: 640,
    clippedControls: [],
    visibleControlsCount: 0,
    minControls: 1,
    pageErrors: ["TypeError: Cannot read properties of undefined"],
  });
  assert.ok(zoomCrash.some((v) => v.rule === "zero-controls-checked"), JSON.stringify(zoomCrash));
  assert.ok(zoomCrash.some((v) => v.rule === "page-error"), JSON.stringify(zoomCrash));

  // P1-11: loadCanonicalThemeSignatures() loads all 10 modes from @tabula-ui/tokens/palettes.json
  const canonical = loadCanonicalThemeSignatures();
  assert.ok(canonical, "Expected canonical theme signatures to load from @tabula-ui/tokens");
  assert.equal(Object.keys(canonical).length, 10);
  for (const mode of ALL_THEMES) {
    assert.ok(canonical[mode]?.background, `Missing canonical background for ${mode}`);
    assert.ok(canonical[mode]?.primary, `Missing canonical primary for ${mode}`);
  }

  // Swapping Washi's palette onto nord-light (same polarity!) MUST FAIL theme-palette-mismatch under canonical signatures!
  const swapped = evaluateThemePaletteSignature("nord-light", canonical.washi, null, canonical);
  assert.ok(
    swapped.some((v) => v.rule === "theme-palette-mismatch"),
    JSON.stringify(swapped, null, 2)
  );
  // True nord-light palette passes canonical verification cleanly
  assert.equal(evaluateThemePaletteSignature("nord-light", canonical["nord-light"], null, canonical).length, 0);

  // CLI flag --no-canonical-palettes opts out cleanly
  const optOut = parseCliArgs([
    "dom",
    "--url",
    "http://localhost:3000",
    "--all-themes",
    "--no-canonical-palettes",
  ]);
  assert.equal(optOut.options.canonicalPalettes, false);
});

test("wave-j P1-02/P1-10: resolves local const Tag='button' JSX aliases & catches dangerouslySetInnerHTML", () => {
  withTempFixture(
    {
      "src/pages/IntrinsicAliasAndHtml.tsx": `
        import React from "react";
        const Btn = "button";
        const Box = "div";
        const RawInput = "input" as const;
        export function IntrinsicAliasAndHtml() {
          return (
            <Box>
              <Btn>Sneaky button</Btn>
              <RawInput />
              <Box role="button">Sneaky role button</Box>
              {React.createElement(Btn, null, "Factory alias button")}
              <div dangerouslySetInnerHTML={{ __html: "<b>xss</b>" }} />
              {React.createElement("div", { dangerouslySetInnerHTML: { __html: "<i>xss</i>" } })}
              {/* tabula-allow-html */}
              <div dangerouslySetInnerHTML={{ __html: "allowlisted" }} />
            </Box>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);

      const rawCtrls = res.violations.filter((v) => v.rule === "raw-html-control");
      // Btn (<button>), RawInput (<input>), Box role="button", React.createElement(Btn)
      assert.equal(rawCtrls.length, 4, JSON.stringify(rawCtrls, null, 2));
      assert.ok(
        rawCtrls.every((v) => !v.message.includes('outside "(consumer mode)"')),
        "Consumer mode wording must be clean"
      );

      const rawHtml = res.violations.filter((v) => v.rule === "unsafe-raw-html");
      // JSX dangerouslySetInnerHTML + createElement dangerouslySetInnerHTML (allowlisted 3rd one passes!)
      assert.equal(rawHtml.length, 2, JSON.stringify(rawHtml, null, 2));
    }
  );
});

// ============================================================================
// 14. WAVE K SLICE B REGRESSION SUITE (spread/const/computed dangerouslySetInnerHTML, calendar probe errors, strict --theme-root)
// ============================================================================

test("wave-k P1-02 (Grok sole P1): catches spread, const props, and computed dangerouslySetInnerHTML in JSX & createElement", () => {
  withTempFixture(
    {
      "src/pages/SneakyRawHtml.tsx": `
        import React from "react";
        const key = "dangerouslySetInnerHTML";
        const htmlProps = { dangerouslySetInnerHTML: { __html: "<b>spread</b>" } };
        const computedProps = { ["dangerouslySetInnerHTML"]: { __html: "<i>computed</i>" } };
        const dynamicKeyProps = { [key]: { __html: "<u>const-key</u>" } };
        const safeProps = { className: "ps-2" };
        export function SneakyRawHtml() {
          return (
            <div>
              <div {...htmlProps} />
              <div {...computedProps} />
              <div {...dynamicKeyProps} />
              <div {...{ ["dangerouslySetInnerHTML"]: { __html: "inline-computed" } }} />
              {React.createElement("div", htmlProps)}
              {React.createElement("div", { ["dangerouslySetInnerHTML"]: { __html: "factory-computed" } })}
              {React.createElement("div", { ...computedProps })}
              {/* Clean spread MUST pass */}
              <div {...safeProps} />
              {/* tabula-allow-html */}
              <div {...htmlProps} />
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);

      const rawHtml = res.violations.filter((v) => v.rule === "unsafe-raw-html");
      // 7 un-allowlisted unsafe-raw-html sites; safeProps & allowlisted site pass!
      assert.equal(rawHtml.length, 7, JSON.stringify(rawHtml, null, 2));
    }
  );
});

test("wave-k P1-12/P1-13: calendar probe surfaces click/empty-popup failures & explicit --theme-root rejects 0-match selector", () => {
  // P1-12: calendar click failure -> calendar-probe-error
  const clickFail = evaluateCalendarProbeResult({
    triggerSelector: 'button[data-slot="date-trigger"]',
    opened: false,
    error: "locator.click: Timeout 2000ms exceeded",
    targets: [],
  });
  assert.equal(clickFail.length, 1);
  assert.equal(clickFail[0].rule, "calendar-probe-error");

  // P1-12: opened popup with 0 measurable touch targets -> calendar-probe-error
  const emptyPopup = evaluateCalendarProbeResult({
    triggerSelector: 'button[data-slot="date-trigger"]',
    opened: true,
    error: null,
    targets: [],
  });
  assert.equal(emptyPopup.length, 1);
  assert.equal(emptyPopup[0].rule, "calendar-probe-error");

  // Clean calendar probe with valid >= 44x44 targets passes
  const cleanCal = evaluateCalendarProbeResult({
    triggerSelector: 'button[data-slot="date-trigger"]',
    opened: true,
    error: null,
    targets: [
      {
        id: "d1",
        ancestorIds: [],
        selector: 'button[data-slot="calendar-day"]',
        surfaceGroupId: "s1",
        hitRect: { left: 0, top: 0, right: 44, bottom: 44 },
      },
    ],
    overflow: { scrollWidth: 320, clientWidth: 320, clippedControls: [] },
  });
  assert.equal(cleanCal.length, 0);

  // P1-13: explicit --theme-root matching 0 elements throws configuration error
  assert.throws(
    () => assertThemeRootResolved("#nonexistent-app-root", 0),
    /matched 0 elements/i
  );
  // Valid match or null themeRoot does not throw
  assert.doesNotThrow(() => assertThemeRootResolved("#app", 1));
  assert.doesNotThrow(() => assertThemeRootResolved(null, 0));
});

// ============================================================================
// 15. WAVE L REGRESSION SUITE (strict open calendar popup scoping, JSX spread role/style/className checks)
// ============================================================================

test("wave-l P1-2: unrelated [role=\"grid\"] does NOT satisfy calendar probe and unopened popover emits calendar-probe-error", () => {
  assert.equal(CALENDAR_OPEN_POPUP_SELECTOR, '[data-slot="popover-content"][data-state="open"]');
  assert.equal(
    CALENDAR_IN_OPEN_POPUP_SELECTOR,
    '[data-slot="popover-content"][data-state="open"] [data-slot="calendar"]'
  );

  // Page has an unrelated [role="grid"], a closed calendar popover, and an open non-calendar popover
  const unrelatedGrid = { id: "unrelated-grid" };
  const closedPopover = { id: "closed-calendar-popover" };
  const openNonCalendarPopover = { id: "open-non-calendar-popover" };
  const docWithoutOpenCalendar = {
    querySelector(sel) {
      if (sel === '[role="grid"]') return unrelatedGrid;
      if (sel === CALENDAR_OPEN_POPUP_SELECTOR) return openNonCalendarPopover;
      if (sel === '[data-slot="popover-content"][data-state="closed"] [data-slot="calendar"]') {
        return closedPopover;
      }
      return null;
    },
  };
  assert.equal(resolveCalendarPopupScope(docWithoutOpenCalendar), null);

  // Even if error is null and unrelated targets were passed, opened: false MUST emit calendar-probe-error
  const unopenedRes = evaluateCalendarProbeResult({
    triggerSelector: 'button[data-slot="date-trigger"]',
    opened: false,
    error: null,
    targets: [
      {
        id: "grid-btn",
        ancestorIds: [],
        selector: "button",
        surfaceGroupId: "document",
        hitRect: { left: 0, top: 0, right: 44, bottom: 44 },
      },
    ],
  });
  assert.equal(unopenedRes.length, 1, JSON.stringify(unopenedRes, null, 2));
  assert.equal(unopenedRes[0].rule, "calendar-probe-error");
  assert.match(unopenedRes[0].message, /failed to open/i);

  // When an open popover containing [data-slot="calendar"] DOES exist, strictly return that popover container
  const openCalendarPopover = { id: "open-calendar-popover" };
  const calendarEl = {
    closest(sel) {
      return sel === CALENDAR_OPEN_POPUP_SELECTOR ? openCalendarPopover : null;
    },
  };
  const docWithOpenCalendar = {
    querySelector(sel) {
      if (sel === '[role="grid"]') return unrelatedGrid;
      if (sel === CALENDAR_IN_OPEN_POPUP_SELECTOR) return calendarEl;
      return null;
    },
  };
  assert.equal(resolveCalendarPopupScope(docWithOpenCalendar), openCalendarPopover);
});

test("wave-l P1-10: local-object JSX spreads check raw-control role, inline RTL style, and className", () => {
  withTempFixture(
    {
      "src/pages/SpreadBypass.tsx": `
        import React from "react";
        const roleKey = "role";
        const role = "checkbox";
        const cls = "ml-4";
        const className = "pr-3";
        const style = { outlineOffset: "2px" };

        const combo = { role: "button", style: { marginLeft: 8 } };
        const baseRole = { [roleKey]: "switch" };
        const nestedRole = { ...baseRole };
        const shorthandProps = { role, style, className };
        const clsVarProps = { className: cls };
        const computedClassProps = { ["className"]: "ring-offset-2" };
        const surfaceProps = { className: "border rounded-lg bg-card p-4" };
        const cleanProps = { className: "ps-4", style: { marginInlineStart: 8 } };

        export function SpreadBypass() {
          return (
            <div>
              <div {...combo} />
              <span {...nestedRole} />
              <div {...shorthandProps} />
              <div {...clsVarProps} />
              <div {...computedClassProps} />
              <div {...surfaceProps} />
              {React.createElement("div", combo)}
              {/* Clean spread MUST pass */}
              <div {...cleanProps} />
              {/* tabula-allow-physical */}
              <div {...{ style: { marginLeft: 4 }, className: "pl-2" }} />
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "consumer" });
      assert.equal(res.ok, false);

      // role: combo (JSX), nestedRole (JSX), shorthandProps (JSX), React.createElement("div", combo) => 4
      const rawCtrls = res.violations.filter((v) => v.rule === "raw-html-control");
      assert.equal(rawCtrls.length, 4, JSON.stringify(rawCtrls, null, 2));

      // style: combo marginLeft (JSX + createElement), shorthandProps outlineOffset (css-forbidden-ring)
      const rtlStyles = res.violations.filter((v) => v.rule === "physical-rtl-css");
      assert.equal(rtlStyles.length, 2, JSON.stringify(rtlStyles, null, 2));

      // className + outlineOffset forbidden ring: shorthandProps outlineOffset + computedClassProps ring-2 => 2
      const rings = res.violations.filter((v) => v.rule === "css-forbidden-ring");
      assert.equal(rings.length, 2, JSON.stringify(rings, null, 2));

      // physical-rtl-class: cls ("ml-4") + className ("pr-3") => 2 (allowlisted pl-2 and clean ps-4 pass!)
      const rtlClasses = res.violations.filter((v) => v.rule === "physical-rtl-class");
      assert.equal(rtlClasses.length, 2, JSON.stringify(rtlClasses, null, 2));

      // consumer-hand-rolled-surface: surfaceProps spread on <div> => 1
      const surfaces = res.violations.filter((v) => v.rule === "consumer-hand-rolled-surface");
      assert.equal(surfaces.length, 1, JSON.stringify(surfaces, null, 2));
    }
  );
});

// ============================================================================
// 16. WAVE M REGRESSION SUITE (solid sibling backdrop, transparent/bg-clip text, 320px desktop reflow, class data-slot, packageManager)
// ============================================================================

test("wave-m P1-3: solid sibling backdrop composites into effective background and non-solid sibling flags unverifiable-backdrop-overlap", () => {
  // Dark text over white ancestor, but occluded behind by an opaque dark solid sibling (#111214) -> MUST FAIL text-contrast
  const darkOnDarkSibling = evaluateTextContrastSamples([
    {
      selector: "p.overlay-text",
      text: "Invisible over dark sibling",
      fgColor: "#1a1a1a",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      siblingBackdropLayers: [{ color: "#111214", opacity: 1, backgroundImage: "none" }],
    },
  ]);
  assert.equal(darkOnDarkSibling.length, 1, JSON.stringify(darkOnDarkSibling, null, 2));
  assert.equal(darkOnDarkSibling[0].rule, "text-contrast");

  // White text over opaque dark solid sibling (#111214) -> MUST PASS
  const lightOnDarkSibling = evaluateTextContrastSamples([
    {
      selector: "p.overlay-text",
      text: "Readable over dark sibling",
      fgColor: "#ffffff",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      siblingBackdropLayers: [{ color: "#111214", opacity: 1, backgroundImage: "none" }],
    },
  ]);
  assert.equal(lightOnDarkSibling.length, 0, JSON.stringify(lightOnDarkSibling, null, 2));

  // Non-solid gradient sibling backdrop -> MUST FAIL unverifiable-backdrop-overlap
  const gradientSibling = evaluateTextContrastSamples([
    {
      selector: "p.overlay-text",
      text: "Over gradient sibling",
      fgColor: "#ffffff",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      siblingBackdropLayers: [
        { color: "rgba(0, 0, 0, 0)", opacity: 1, backgroundImage: "linear-gradient(#000, #fff)" },
      ],
    },
  ]);
  assert.equal(gradientSibling.length, 1, JSON.stringify(gradientSibling, null, 2));
  assert.equal(gradientSibling[0].rule, "unverifiable-backdrop-overlap");
});

test("wave-m P1-12: transparent foreground and background-clip: text flag unverifiable-text-contrast unless data-contrast-verified", () => {
  // Transparent foreground (-webkit-text-fill-color: transparent / color: transparent) -> unverifiable-text-contrast
  const transparentFg = evaluateTextContrastSamples([
    {
      selector: "span.grad-text",
      text: "Transparent fill text",
      fgColor: "rgba(0, 0, 0, 0)",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      contrastVerified: false,
    },
  ]);
  assert.equal(transparentFg.length, 1, JSON.stringify(transparentFg, null, 2));
  assert.equal(transparentFg[0].rule, "unverifiable-text-contrast");

  // background-clip: text without data-contrast-verified -> unverifiable-text-contrast
  const clippedBgText = evaluateTextContrastSamples([
    {
      selector: "h1.hero-gradient",
      text: "Clipped gradient heading",
      fgColor: "#111214",
      hasTextBackgroundClip: true,
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      contrastVerified: false,
    },
  ]);
  assert.equal(clippedBgText.length, 1, JSON.stringify(clippedBgText, null, 2));
  assert.equal(clippedBgText[0].rule, "unverifiable-text-contrast");

  // Explicitly verified shimmer (data-contrast-verified="true") -> PASS
  const verifiedShimmer = evaluateTextContrastSamples([
    {
      selector: "span.tb-shimmer-text",
      text: "Thinking...",
      fgColor: "rgba(0, 0, 0, 0)",
      hasTextBackgroundClip: true,
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      contrastVerified: true,
    },
  ]);
  assert.equal(verifiedShimmer.length, 0, JSON.stringify(verifiedShimmer, null, 2));

  // Hidden ancestor subtree (opacity: 0) still skipped cleanly
  const hiddenSubtree = evaluateTextContrastSamples([
    {
      selector: "span.hidden",
      text: "Hidden panel text",
      fgColor: "rgba(0, 0, 0, 0)",
      bgLayers: [{ color: "#ffffff", opacity: 0 }],
    },
  ]);
  assert.equal(hiddenSubtree.length, 0);
});

test("wave-m P1-14: resolveZoomConfig includes desktop-input 320 CSS px reflow pass alongside 200% zoom pass", () => {
  const cfg200 = resolveZoomConfig({ zoom: 200 }, ["washi", "sumi"]);
  assert.equal(cfg200.enabled, true);
  assert.equal(cfg200.reflowPasses.length, 2);
  assert.equal(cfg200.reflowPasses[0].width, 640);
  assert.equal(cfg200.reflowPasses[0].isMobile, false);
  assert.equal(cfg200.reflowPasses[0].hasTouch, false);
  assert.equal(cfg200.reflowPasses[1].width, 320);
  assert.equal(cfg200.reflowPasses[1].isMobile, false);
  assert.equal(cfg200.reflowPasses[1].hasTouch, false);
  assert.match(cfg200.reflowPasses[1].label, /320.*desktop/i);

  // At --zoom 400, 1280/4 === 320 -> deduplicated to a single 320px desktop pass
  const cfg400 = resolveZoomConfig({ zoom: 400 }, ["washi"]);
  assert.equal(cfg400.reflowPasses.length, 1);
  assert.equal(cfg400.reflowPasses[0].width, 320);
  assert.equal(cfg400.reflowPasses[0].isMobile, false);

  // Disabled zoom produces zero reflow passes
  const cfg0 = resolveZoomConfig({ zoom: 0 }, ["washi"]);
  assert.equal(cfg0.enabled, false);
  assert.equal(cfg0.reflowPasses.length, 0);
});

test("wave-m P1-15: exported React class primitives are verified for data-slot coverage", () => {
  withTempFixture(
    {
      "src/components/ui/class-primitives.tsx": `
        import React, { Component, PureComponent } from "react";

        export class UnslottedClass extends React.Component {
          render() {
            return <div className="ps-2">Missing slot</div>;
          }
        }

        export const UnslottedExprClass = class extends Component {
          render = () => <span className="ps-2">Missing slot arrow render</span>;
        };

        class SlottedPureClass extends PureComponent {
          render() {
            return <div data-slot="slotted-pure-class">Valid slot</div>;
          }
        }
        export { SlottedPureClass };

        export class NonUiHelper {
          compute() {
            return 42;
          }
        }

        export default class extends Component {
          render() {
            return <section>Default anonymous class missing slot</section>;
          }
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "library", primitivesDir: "components/ui" });
      assert.equal(res.ok, false);

      const missing = res.violations.filter((v) => v.rule === "missing-data-slot");
      // UnslottedClass, UnslottedExprClass, and default anonymous class => 3; SlottedPureClass & NonUiHelper pass!
      assert.equal(missing.length, 3, JSON.stringify(missing, null, 2));
      assert.ok(missing.some((v) => v.message.includes("UnslottedClass")));
      assert.ok(missing.some((v) => v.message.includes("UnslottedExprClass")));
      assert.ok(missing.some((v) => v.message.includes('"default"')));
    }
  );
});

test("wave-m P1-16: root package.json pins exact pnpm packageManager version", () => {
  const rootPkgPath = path.resolve(__dirname, "../../../package.json");
  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));
  assert.match(
    String(rootPkg.packageManager ?? ""),
    /^pnpm@\d+\.\d+\.\d+$/,
    `Expected exact pnpm packageManager pin in root package.json, got: ${rootPkg.packageManager}`
  );
});

// ============================================================================
// 17. WAVE N REGRESSION SUITE (password redaction, pointer-events:none backdrop, inner reflow overflow, SSE fallback, gallery-charts peers)
// ============================================================================

test("wave-n P1-1: password and secret-input values are redacted from contrast samples and reports", () => {
  const secretValue = "SuperSecretToken_998877!";
  assert.equal(
    redactSensitiveSampleText({
      selector: 'input[data-slot="secret-input"][value]',
      text: secretValue,
      isSensitive: true,
    }),
    "[redacted]"
  );
  assert.equal(
    redactSensitiveSampleText({
      selector: 'input[type="password"][value]',
      text: secretValue,
    }),
    "[redacted]"
  );

  // Even on a contrast failure, the emitted violation message MUST NOT contain the raw secret
  const violations = evaluateTextContrastSamples([
    {
      selector: 'input[data-slot="secret-input"][value]',
      text: secretValue,
      isSensitive: true,
      inputType: "password",
      fgColor: "#cccccc",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
    },
  ]);
  assert.equal(violations.length, 1);
  assert.equal(violations[0].rule, "text-contrast");
  assert.ok(!violations[0].message.includes(secretValue), "Raw password leaked into violation message!");
  assert.ok(violations[0].message.includes("[redacted]"), violations[0].message);
});

test("wave-n P1-12: painted pointer-events:none decorative siblings are detected behind text", () => {
  // 1. Solid pointer-events:none sibling behind dark text -> composited into effective background -> FAILS contrast
  const solidHit = resolvePointerNoneBackdropOverlap(
    { x: 50, y: 20 },
    [
      {
        tag: "DIV",
        isMedia: false,
        hasBgImg: false,
        bgColor: "#111214",
        bgAlpha: 1,
        opacity: 1,
        rect: { left: 0, top: 0, right: 200, bottom: 80 },
      },
    ],
    false
  );
  assert.equal(solidHit.overlappingBackdrop, null);
  assert.equal(solidHit.solidLayers.length, 1);

  const contrastRes = evaluateTextContrastSamples([
    {
      selector: "p.over-decorative",
      text: "Dark text over pointer-none dark slab",
      fgColor: "#1a1a1a",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
      siblingBackdropLayers: solidHit.solidLayers,
    },
  ]);
  assert.equal(contrastRes.length, 1);
  assert.equal(contrastRes[0].rule, "text-contrast");

  // 2. Gradient pointer-events:none sibling -> flags unverifiable-backdrop-overlap
  const gradHit = resolvePointerNoneBackdropOverlap(
    { x: 50, y: 20 },
    [
      {
        tag: "DIV",
        isMedia: false,
        hasBgImg: true,
        bgImage: "linear-gradient(90deg, #000, #fff)",
        bgColor: "rgba(0, 0, 0, 0)",
        bgAlpha: 0,
        opacity: 1,
        rect: { left: 0, top: 0, right: 200, bottom: 80 },
      },
    ],
    false
  );
  assert.ok(gradHit.overlappingBackdrop);
  assert.match(gradHit.overlappingBackdrop, /pointer-events:none/i);

  // 3. Non-overlapping or ancestor-occluded pointer-events:none sibling -> ignored cleanly
  const miss = resolvePointerNoneBackdropOverlap(
    { x: 50, y: 20 },
    [
      {
        tag: "DIV",
        isMedia: false,
        hasBgImg: true,
        bgImage: "linear-gradient(#000, #fff)",
        opacity: 1,
        rect: { left: 300, top: 0, right: 500, bottom: 80 },
      },
      {
        tag: "DIV",
        isMedia: false,
        hasBgImg: true,
        bgImage: "linear-gradient(#000, #fff)",
        opacity: 1,
        occludedByAncestor: true,
        rect: { left: 0, top: 0, right: 200, bottom: 80 },
      },
    ],
    false
  );
  assert.equal(miss.overlappingBackdrop, null);
  assert.equal(miss.solidLayers.length, 0);
});

test("wave-n P1-13: reflow check detects non-exempt inner container horizontal overflow while exempting 2D content", () => {
  assert.match(REFLOW_EXEMPT_CONTAINER_SELECTOR, /table-container/);
  assert.match(REFLOW_EXEMPT_CONTAINER_SELECTOR, /code-block/);
  assert.match(REFLOW_EXEMPT_CONTAINER_SELECTOR, /mermaid-diagram/);
  assert.match(REFLOW_EXEMPT_CONTAINER_SELECTOR, /data-reflow-exempt/);

  const res = evaluateOverflowAndClipping({
    scrollWidth: 320,
    clientWidth: 320,
    clippedControls: [],
    overflowingContainers: [
      {
        selector: 'div[data-slot="card"]',
        overflowX: "hidden",
        scrollWidth: 480,
        clientWidth: 288,
      },
    ],
    visibleControlsCount: 10,
    minControls: 1,
  });
  assert.equal(res.length, 1, JSON.stringify(res, null, 2));
  assert.equal(res[0].rule, "inner-horizontal-overflow");
  assert.match(res[0].message, /480px > clientWidth=288px/);
});

test("wave-n P1-14: navigateWithFallback handles SSE/polling networkidle timeouts gracefully and isolates hard errors", async () => {
  // 1. Default load succeeds, networkidle times out (SSE/WebSocket route) -> settles & continues cleanly
  let settledMs = 0;
  const ssePage = {
    async goto(_url, opts) {
      assert.equal(opts.waitUntil, "load");
      return { ok: () => true, status: () => 200 };
    },
    async waitForLoadState(state) {
      if (state === "networkidle") {
        throw new Error("page.waitForLoadState: Timeout 3000ms exceeded.");
      }
    },
    async waitForTimeout(ms) {
      settledMs = ms;
    },
  };
  const sseNav = await navigateWithFallback(ssePage, "http://127.0.0.1:4173/sse", {
    settleAfterTimeoutMs: 120,
  });
  assert.equal(sseNav.ok, true);
  assert.equal(sseNav.networkIdleTimedOut, true);
  assert.equal(settledMs, 120);

  // 2. Explicit waitUntil: "networkidle" timeout falls back cleanly without throwing
  let dclCalled = false;
  const explicitIdleTimeoutPage = {
    async goto() {
      throw new Error("page.goto: Timeout 30000ms exceeded waiting for networkidle");
    },
    async waitForLoadState(state) {
      if (state === "domcontentloaded") dclCalled = true;
    },
    async waitForTimeout() {},
  };
  const fallbackNav = await navigateWithFallback(
    explicitIdleTimeoutPage,
    "http://127.0.0.1:4173/stream",
    { waitUntil: "networkidle", settleAfterTimeoutMs: 50 }
  );
  assert.equal(fallbackNav.ok, true);
  assert.equal(fallbackNav.networkIdleTimedOut, true);
  assert.equal(dclCalled, true);

  // 3. Hard connection error returns { ok: false, error } cleanly instead of aborting the matrix
  const downPage = {
    async goto() {
      throw new Error("net::ERR_CONNECTION_REFUSED");
    },
  };
  const downNav = await navigateWithFallback(downPage, "http://127.0.0.1:9999");
  assert.equal(downNav.ok, false);
  assert.match(downNav.error ?? "", /ERR_CONNECTION_REFUSED/);
});

test("wave-n P1-15: README.md and llms.txt document both recharts and mermaid peers for gallery-charts", () => {
  const repoRoot = path.resolve(__dirname, "../../..");
  const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
  const llms = fs.readFileSync(path.join(repoRoot, "llms.txt"), "utf8");

  const readmeLine = readme.split("\n").find((l) => l.includes("@tabula-ui/react/gallery-charts")) ?? "";
  assert.match(readmeLine, /recharts/i);
  assert.match(readmeLine, /mermaid/i);

  const llmsLine = llms.split("\n").find((l) => l.includes("@tabula-ui/react/gallery-charts")) ?? "";
  assert.match(llmsLine, /recharts/i);
  assert.match(llmsLine, /mermaid/i);
});

// ============================================================================
// 18. WAVE O FINAL HARDENING SUITE (input/URL redaction, networkidle HTTP status, Range text sampling, hidden/inert active-descendant, README)
// ============================================================================

test("wave-o P1-1: redacts ALL form input values, multi-token/cc autocomplete, and sanitizes URLs", () => {
  // Multi-token & payment autocomplete detection
  assert.equal(isSensitiveAutocompleteValue("section-login current-password"), true);
  assert.equal(isSensitiveAutocompleteValue("cc-number"), true);
  assert.equal(isSensitiveAutocompleteValue("billing cc-csc"), true);
  assert.equal(isSensitiveAutocompleteValue("shipping email"), true);
  assert.equal(isSensitiveAutocompleteValue("tel-national"), true);
  assert.equal(isSensitiveAutocompleteValue("organization"), false);

  // ALL form [value] samples redact regardless of input type
  assert.equal(
    redactSensitiveSampleText({
      selector: 'input[data-slot="input-inner"][value]',
      text: "jane.doe@example.com",
      inputType: "text",
    }),
    "[redacted]"
  );
  assert.equal(
    redactSensitiveSampleText({
      selector: "textarea[value]",
      text: "Private user note",
      inputType: "textarea",
    }),
    "[redacted]"
  );

  // Violation message for ordinary text input value NEVER leaks raw form value
  const violations = evaluateTextContrastSamples([
    {
      selector: "input#card[value]",
      text: "4111-1111-1111-4242",
      autocomplete: "section-pay cc-number",
      fgColor: "#cccccc",
      bgLayers: [{ color: "#ffffff", opacity: 1 }],
    },
  ]);
  assert.equal(violations.length, 1);
  assert.ok(!violations[0].message.includes("4111"), violations[0].message);
  assert.ok(violations[0].message.includes("[redacted]"), violations[0].message);

  // URL sanitization strips userinfo, query params, and hash fragments
  assert.equal(
    sanitizeAuditUrl("https://user:demo@app.example.com:8443/dashboard/billing?session=demo123&sig=xyz#section"),
    "https://app.example.com:8443/dashboard/billing"
  );
  assert.equal(
    sanitizeAuditUrl("http://127.0.0.1:4173/?tab=billing#top"),
    "http://127.0.0.1:4173/"
  );
});

test("wave-o P1-7: navigateWithFallback preserves real HTTP 4xx/5xx status when networkidle times out", async () => {
  // 1. waitUntil: "networkidle" captures 500 response via domcontentloaded BEFORE networkidle times out
  const sse500Page = {
    async goto(_url, opts) {
      assert.equal(opts.waitUntil, "domcontentloaded");
      return { ok: () => false, status: () => 500, statusText: () => "Internal Server Error" };
    },
    async waitForLoadState(state) {
      if (state === "networkidle") {
        throw new Error("Timeout 3000ms exceeded");
      }
    },
    async waitForTimeout() {},
  };
  const nav500 = await navigateWithFallback(sse500Page, "http://127.0.0.1:4173/broken", {
    waitUntil: "networkidle",
    settleAfterTimeoutMs: 10,
  });
  assert.equal(nav500.ok, true);
  assert.equal(nav500.networkIdleTimedOut, true);
  assert.ok(nav500.response, "Expected real 500 response to be preserved");
  assert.equal(nav500.response.ok(), false);
  assert.equal(nav500.response.status(), 500);

  // 2. Even if goto itself throws TimeoutError after receiving a 404 main-frame document response via page.on("response")
  const listeners = new Map();
  const mainFrameObj = { id: "main" };
  const gotoTimeout404Page = {
    mainFrame: () => mainFrameObj,
    on(evt, fn) {
      listeners.set(evt, fn);
    },
    off(evt) {
      listeners.delete(evt);
    },
    async goto() {
      const handler = listeners.get("response");
      handler?.({
        ok: () => false,
        status: () => 404,
        statusText: () => "Not Found",
        frame: () => mainFrameObj,
        request: () => ({ isNavigationRequest: () => true }),
      });
      throw new Error("page.goto: Timeout 30000ms exceeded");
    },
    async waitForTimeout() {},
  };
  const nav404 = await navigateWithFallback(gotoTimeout404Page, "http://127.0.0.1:4173/missing", {
    waitUntil: "networkidle",
    settleAfterTimeoutMs: 10,
  });
  assert.equal(nav404.ok, true);
  assert.equal(nav404.networkIdleTimedOut, true);
  assert.ok(nav404.response, "Expected captured 404 response from response listener");
  assert.equal(nav404.response.status(), 404);
  assert.equal(listeners.size, 0, "Expected response listener to be cleaned up");
});

test("wave-o P1-8: selectTextSamplePoints uses Range.getClientRects() across wide/multiline text with element fallback", () => {
  // Multiline text (3 Range rects) -> samples start, middle, and end glyph rects instead of outer box center
  const multiPts = selectTextSamplePoints(
    [
      { left: 10, top: 10, right: 110, bottom: 26, width: 100, height: 16 },
      { left: 10, top: 30, right: 210, bottom: 46, width: 200, height: 16 },
      { left: 10, top: 50, right: 70, bottom: 66, width: 60, height: 16 },
    ],
    { left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200 }
  );
  assert.equal(multiPts.length, 3);
  assert.equal(multiPts[0].x, 60);
  assert.equal(multiPts[0].y, 18);
  assert.equal(multiPts[2].x, 40);
  assert.equal(multiPts[2].y, 58);

  // Wide single-line text -> samples left, center, and right glyph positions
  const widePts = selectTextSamplePoints(
    [{ left: 20, top: 10, right: 220, bottom: 26, width: 200, height: 16 }],
    null
  );
  assert.equal(widePts.length, 3);
  assert.ok(widePts[0].x < widePts[1].x && widePts[1].x < widePts[2].x);

  // Empty Range rects -> falls back to outer element rect center
  const fallbackPts = selectTextSamplePoints([], {
    left: 10,
    top: 20,
    right: 90,
    bottom: 60,
    width: 80,
    height: 40,
  });
  assert.equal(fallbackPts.length, 1);
  assert.equal(fallbackPts[0].x, 50);
  assert.equal(fallbackPts[0].y, 40);
});

test("wave-o P1-9: static active-descendant rejects <input hidden>, hidden={true}, and inert hosts/ancestors", () => {
  withTempFixture(
    {
      "src/components/ui/active-desc-hidden.tsx": `
        export function ActiveDescHidden() {
          return (
            <div data-slot="active-desc-hidden">
              <input hidden aria-activedescendant="opt-1" />
              <input hidden={true} aria-activedescendant="opt-2" />
              <input type="hidden" aria-activedescendant="opt-3" />
              <div inert>
                <input aria-activedescendant="opt-4" />
              </div>
              <div hidden>
                <button aria-activedescendant="opt-5">Hidden ancestor</button>
              </div>
              {/* Valid focusable input with hidden={false} MUST pass */}
              <input hidden={false} aria-activedescendant="opt-ok" />
            </div>
          );
        }
      `,
    },
    (root) => {
      const res = runStaticCheck({ root, mode: "library", primitivesDir: "components/ui" });
      assert.equal(res.ok, false);
      const activeDescViolations = res.violations.filter(
        (v) => v.rule === "a11y-activedescendant-nonfocusable"
      );
      assert.equal(activeDescViolations.length, 5, JSON.stringify(activeDescViolations, null, 2));
    }
  );
});

test("wave-o P1-14: packages/check/README.md documents install & playwright chromium prerequisites", () => {
  const pkgReadme = fs.readFileSync(path.resolve(__dirname, "../README.md"), "utf8");
  assert.match(pkgReadme, /@tabula-ui\/check/);
  assert.match(pkgReadme, /playwright/);
  assert.match(pkgReadme, /npx playwright install chromium/);
});
