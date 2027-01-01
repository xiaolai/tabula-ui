import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  CANONICAL_MODE_IDS,
  compileAll,
  parseHexRGBA,
  toArgbHex,
  toCamel,
  toKotlinArgbLiteral,
  toPascal,
} from "../src/compile.mjs";
import {
  clampCodeScale,
  clampEffectiveFontScale,
  clampFontScale,
  contrastRatio,
  evaluatePairContrast,
  hasDisallowedUrl,
  isSinglePaneForced,
  isValidHexColor,
  MAX_DEPTH,
  over,
  remediatePaletteContrast,
  srgbToOklch,
  oklchToSrgbHex,
  validateDisplayProfile,
  validatePaletteContrast,
} from "../src/contrast-engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(PKG_ROOT, "src");
const DIST_DIR = path.join(PKG_ROOT, "dist");

const compiled = compileAll();
const palettes = JSON.parse(readFileSync(path.join(DIST_DIR, "web/palettes.json"), "utf8"));
const contrastPairs = JSON.parse(readFileSync(path.join(DIST_DIR, "contrast-pairs.json"), "utf8"));
const tokensCss = readFileSync(path.join(DIST_DIR, "web/tokens.css"), "utf8");
const fontsCss = readFileSync(path.join(DIST_DIR, "web/fonts.css"), "utf8");
const gvTokensCss = readFileSync(path.join(DIST_DIR, "sidecar/gv-tokens.css"), "utf8");
const swiftCode = readFileSync(path.join(DIST_DIR, "swift/TabulaTokens.swift"), "utf8");
const kotlinCode = readFileSync(path.join(DIST_DIR, "kotlin/TabulaTokens.kt"), "utf8");
const winuiXaml = readFileSync(path.join(DIST_DIR, "winui/TabulaThemes.xaml"), "utf8");
const profileSchema = JSON.parse(
  readFileSync(path.join(SRC_DIR, "display-profile.v1.schema.json"), "utf8")
);

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (entry === "node_modules") continue;
      out.push(...walkFiles(abs));
    } else {
      out.push(abs);
    }
  }
  return out;
}

describe("@tabula-ui/tokens — Deterministic Compilation & Zero Drift", () => {
  it("in-memory compilation matches every checked-in dist artifact byte for byte", () => {
    for (const [relPath, expected] of Object.entries(compiled.files)) {
      const actual = readFileSync(path.join(DIST_DIR, relPath), "utf8");
      assert.equal(actual, expected, `Drift detected in dist/${relPath}`);
    }
  });

  it("contains zero references to legacy brand identifiers or old custom prefixes anywhere in packages/tokens", () => {
    const legacyBrandRe = new RegExp(["leg", "iod"].join(""), "i");
    const legacyOrgRe = new RegExp(["leg", "ion"].join(""), "i");
    const legacyHostRe = new RegExp(["grav", "itas"].join(""), "i");
    const legacyPrefixRe = new RegExp(["--", "lg-"].join(""));
    const legacyL13PrefixRe = new RegExp(["--", "l13-"].join(""));
    const files = walkFiles(PKG_ROOT);
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      assert.equal(
        legacyL13PrefixRe.test(content),
        false,
        `Forbidden legacy sidecar alias prefix found in ${path.relative(PKG_ROOT, file)}`
      );
      assert.equal(
        legacyBrandRe.test(content),
        false,
        `Found forbidden legacy brand reference in ${path.relative(PKG_ROOT, file)}`
      );
      assert.equal(
        legacyOrgRe.test(content),
        false,
        `Found forbidden internal org reference in ${path.relative(PKG_ROOT, file)}`
      );
      assert.equal(
        legacyHostRe.test(content),
        false,
        `Found forbidden internal host reference in ${path.relative(PKG_ROOT, file)}`
      );
      assert.equal(
        legacyPrefixRe.test(content),
        false,
        `Found forbidden legacy prefix in ${path.relative(PKG_ROOT, file)}`
      );
    }
    assert.ok(readFileSync(path.join(PKG_ROOT, "LICENSE"), "utf8").includes("MIT License"));
  });

  it("emits deterministic SHA-256 integrity header on dist/sidecar/gv-tokens.css", () => {
    const firstNewline = gvTokensCss.indexOf("\n");
    assert.ok(firstNewline > 0, "gv-tokens.css missing newline after header");
    const header = gvTokensCss.slice(0, firstNewline);
    const body = gvTokensCss.slice(firstNewline + 1);
    const m = /^\/\* @tabula-ui\/tokens gv-tokens\.css sha256:([0-9a-f]{64}) \*\/$/.exec(header);
    assert.ok(m, `Malformed SHA-256 header: ${header}`);
    const computedSha = createHash("sha256").update(body, "utf8").digest("hex");
    assert.equal(m[1], computedSha, "Header SHA-256 does not match gv-tokens.css body");
  });
});

describe("@tabula-ui/tokens — 10-Mode Cross-Platform Parity (Web / JSON / Swift / Kotlin / WinUI)", () => {
  it("exports all 10 canonical modes with Washi/Sumi default and preserves #RRGGBBAA alpha in palettes.json", () => {
    assert.deepEqual(Object.keys(palettes.modes), CANONICAL_MODE_IDS);
    assert.equal(palettes.defaultScheme, "washi-sumi");
    assert.equal(palettes.defaultLightMode, "washi");
    assert.equal(palettes.defaultDarkMode, "sumi");

    for (const modeId of CANONICAL_MODE_IDS) {
      const p = palettes.modes[modeId];
      assert.ok(p, `Missing mode ${modeId}`);
      // Alpha tokens MUST retain 8-digit #RRGGBBAA hex in palettes.json
      for (const alphaKey of [
        "border-subtle",
        "border",
        "border-hover",
        "border-strong",
        "field",
        "border-focus",
        "border-field",
        "border-field-hover",
        "border-field-focus",
        "border-control",
        "border-control-hover",
        "sidebar-border",
        "focus-bloom-accent",
        "focus-bloom-destructive",
        "focus-bloom-neutral",
        "overlay",
      ]) {
        assert.match(
          p[alphaKey],
          /^#[0-9A-F]{8}$/,
          `${modeId}.${alphaKey} must preserve 8-digit #RRGGBBAA hex (got ${p[alphaKey]})`
        );
      }
    }

    // Verify exact Sumi --primary-busy fix
    assert.equal(palettes.modes.sumi["primary-busy"], "#005EC4");
  });

  it("matches every color token across palettes.json, Swift, Kotlin, and WinUI for all 10 modes", () => {
    assert.match(swiftCode, /public static let defaultScheme: TabulaScheme = washiSumi/);
    assert.match(kotlinCode, /val defaultScheme: TabulaScheme = washiSumi/);
    assert.match(winuiXaml, /<ResourceDictionary x:Key="Light">\s*<x:String x:Key="TabulaThemeId">washi<\/x:String>/);
    assert.match(winuiXaml, /<ResourceDictionary x:Key="Dark">\s*<x:String x:Key="TabulaThemeId">sumi<\/x:String>/);

    for (const modeId of CANONICAL_MODE_IDS) {
      const palette = palettes.modes[modeId];
      const camelMode = toCamel(modeId);
      const pascalMode = toPascal(modeId);

      // Extract Swift mode block
      const swiftStart = swiftCode.indexOf(`public static let ${camelMode} = TabulaMode(`);
      assert.ok(swiftStart !== -1, `Swift missing mode ${camelMode}`);
      const swiftEnd = swiftCode.indexOf("    )\n\n", swiftStart);
      const swiftBlock = swiftCode.slice(swiftStart, swiftEnd !== -1 ? swiftEnd : undefined);

      // Extract Kotlin mode block
      const ktStart = kotlinCode.indexOf(`val ${camelMode} = TabulaMode(`);
      assert.ok(ktStart !== -1, `Kotlin missing mode ${camelMode}`);
      const ktEnd = kotlinCode.indexOf("    )\n\n", ktStart);
      const ktBlock = kotlinCode.slice(ktStart, ktEnd !== -1 ? ktEnd : undefined);

      // Extract WinUI mode block
      const xamlStart = winuiXaml.indexOf(`<ResourceDictionary x:Key="TabulaMode${pascalMode}">`);
      assert.ok(xamlStart !== -1, `WinUI missing TabulaMode${pascalMode}`);
      const xamlEnd = winuiXaml.indexOf("</ResourceDictionary>", xamlStart);
      const xamlBlock = winuiXaml.slice(xamlStart, xamlEnd);

      for (const [tokenKey, hex] of Object.entries(palette)) {
        const camelTok = toCamel(tokenKey);
        const pascalTok = toPascal(tokenKey);
        const { r, g, b, a } = parseHexRGBA(hex);

        const expectedSwift = `${camelTok}: TabulaRGBA(r: ${r}.0 / 255.0, g: ${g}.0 / 255.0, b: ${b}.0 / 255.0, a: ${a}.0 / 255.0, hex: "${hex}")`;
        assert.ok(
          swiftBlock.includes(expectedSwift),
          `Swift mismatch for ${modeId}.${tokenKey}: expected ${expectedSwift}`
        );

        const expectedKt = `${camelTok} = ${toKotlinArgbLiteral(hex)}`;
        assert.ok(
          ktBlock.includes(expectedKt),
          `Kotlin mismatch for ${modeId}.${tokenKey}: expected ${expectedKt}`
        );

        const expectedXaml = `<Color x:Key="Tabula${pascalTok}Color">${toArgbHex(hex)}</Color>`;
        assert.ok(
          xamlBlock.includes(expectedXaml),
          `WinUI mismatch for ${modeId}.${tokenKey}: expected ${expectedXaml}`
        );
      }
    }
  });

  it("emits all 10 modes in web/tokens.css with locked border ramp and explicit light focus blooms", () => {
    const lightModes = ["washi", "nord-light", "dracula-light", "gruvbox-light", "solarized-light"];
    const darkModes = ["sumi", "nord-dark", "dracula-dark", "gruvbox-dark", "solarized-dark"];

    for (const modeId of CANONICAL_MODE_IDS) {
      const selMarker = `[data-theme="${modeId}"]`;
      const idx = tokensCss.indexOf(selMarker);
      assert.ok(idx !== -1, `tokens.css missing selector ${selMarker}`);
      const openBrace = tokensCss.indexOf("{", idx);
      const closeBrace = tokensCss.indexOf("}", openBrace);
      const block = tokensCss.slice(openBrace, closeBrace);

      // Every mode explicitly defines all 3 focus blooms (safe for nested light inside dark!)
      assert.match(block, /--focus-bloom-accent:/, `${modeId} missing --focus-bloom-accent`);
      assert.match(block, /--focus-bloom-destructive:/, `${modeId} missing --focus-bloom-destructive`);
      assert.match(block, /--focus-bloom-neutral:/, `${modeId} missing --focus-bloom-neutral`);
      assert.match(block, /--border-control:/, `${modeId} missing --border-control`);
      assert.match(block, /--border-control-hover:/, `${modeId} missing --border-control-hover`);
      assert.match(block, /--shadow-field:/, `${modeId} missing --shadow-field`);
      assert.match(block, /--shadow-field-hover:/, `${modeId} missing --shadow-field-hover`);
      assert.match(block, /--shadow-field-focus:/, `${modeId} missing --shadow-field-focus`);

      // Soft neutral border ramp invariant
      if (lightModes.includes(modeId)) {
        assert.match(block, /--border-subtle:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.045\);/);
        assert.match(block, /--border:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.07\);/);
        assert.match(block, /--field:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.14\);/);
        assert.match(block, /--border-focus:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.28\);/);
        assert.match(block, /--border-field:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.13\);/);
        assert.match(block, /--border-field-hover:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.22\);/);
        assert.match(block, /--border-field-focus:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.36\);/);
      } else if (darkModes.includes(modeId)) {
        assert.match(block, /--border-subtle:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.05\);/);
        assert.match(block, /--border:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.075\);/);
        assert.match(block, /--field:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.14\);/);
        assert.match(block, /--border-focus:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.28\);/);
        assert.match(block, /--border-field:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.12\);/);
        assert.match(block, /--border-field-hover:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.2\);/);
        assert.match(block, /--border-field-focus:\s*rgb\(var\(--border-ink\)\s*\/\s*0\.34\);/);
      }
    }

    // Verify z-index ladder, motion durations, density modes, and containers
    assert.match(tokensCss, /--duration-instant:\s*80ms;/);
    assert.match(tokensCss, /--duration-fast:\s*150ms;/);
    assert.match(tokensCss, /--duration-normal:\s*200ms;/);
    assert.match(tokensCss, /--duration-slow:\s*280ms;/);
    assert.match(tokensCss, /--z-base:\s*0;/);
    assert.match(tokensCss, /--z-sticky:\s*20;/);
    assert.match(tokensCss, /--z-dropdown:\s*40;/);
    assert.match(tokensCss, /--z-modal:\s*60;/);
    assert.match(tokensCss, /--z-popover:\s*70;/);
    assert.match(tokensCss, /--z-toast:\s*80;/);
    assert.match(tokensCss, /--z-tooltip:\s*90;/);
    assert.match(tokensCss, /\[data-density="compact"\]/);
    assert.match(tokensCss, /\[data-density="balanced"\]/);
    assert.match(tokensCss, /\[data-density="comfortable"\]/);
    assert.match(tokensCss, /--container-prose:/);
    assert.match(tokensCss, /--container-form:/);
    assert.match(tokensCss, /@theme inline \{/);
  });

  it("preserves Tailwind v4 stock --container-* variants (@sm:/@max-md:) and compiles @tb-* container queries cleanly (P1-8)", async () => {
    const themeIdx = tokensCss.indexOf("@theme inline {");
    assert.ok(themeIdx !== -1, "tokens.css missing @theme inline block");
    const themeEnd = tokensCss.indexOf("}", themeIdx);
    const themeBlock = tokensCss.slice(themeIdx, themeEnd + 1);

    // Must never shadow Tailwind v4 stock --container-{sm,md,lg,xl} or assign var(...) to any --container-* in @theme
    assert.equal(
      /--container-(?:sm|md|lg|xl)\s*:/.test(themeBlock),
      false,
      "@theme inline must not shadow Tailwind v4 stock --container-{sm,md,lg,xl}"
    );
    assert.equal(
      /--container-[a-z0-9-]+\s*:\s*var\(/i.test(themeBlock),
      false,
      "@theme inline must emit literal CSS lengths (never var(...)) for --container-* tokens"
    );
    assert.match(themeBlock, /--container-tb-sm:\s*40rem;/);
    assert.match(themeBlock, /--container-tb-md:\s*48rem;/);
    assert.match(themeBlock, /--container-tb-lg:\s*64rem;/);
    assert.match(themeBlock, /--container-tb-xl:\s*80rem;/);
    assert.match(themeBlock, /--container-tb-prose:\s*65ch;/);
    assert.match(themeBlock, /--container-tb-form:\s*36rem;/);
    assert.match(themeBlock, /--container-prose:\s*65ch;/);
    assert.match(themeBlock, /--container-form:\s*36rem;/);

    // :root keeps --tb-container-* without clobbering Tailwind's stock :root --container-{sm,md,lg,xl}
    const rootEnd = tokensCss.indexOf("}", tokensCss.indexOf(":root {"));
    const rootBlock = tokensCss.slice(tokensCss.indexOf(":root {"), rootEnd + 1);
    assert.match(rootBlock, /--tb-container-sm:\s*40rem;/);
    assert.match(rootBlock, /--tb-container-md:\s*48rem;/);
    assert.match(rootBlock, /--tb-container-lg:\s*64rem;/);
    assert.match(rootBlock, /--tb-container-xl:\s*80rem;/);
    assert.equal(
      /(?:^|\n)\s*--container-(?:sm|md|lg|xl)\s*:/.test(rootBlock),
      false,
      ":root must not clobber Tailwind v4 stock --container-{sm,md,lg,xl}"
    );

    // Exercise real Tailwind CSS v4 compiler when available in the monorepo (including inside .wt/task-* worktrees)
    let twEntryPath = null;
    let searchDir = PKG_ROOT;
    for (let depth = 0; depth < 6 && !twEntryPath; depth += 1) {
      for (const anchor of [
        path.join(searchDir, "packages/react/package.json"),
        path.join(searchDir, "package.json"),
      ]) {
        if (!existsSync(anchor)) continue;
        try {
          twEntryPath = createRequire(anchor).resolve("tailwindcss");
          break;
        } catch {
          // continue walking up
        }
      }
      const parent = path.dirname(searchDir);
      if (parent === searchDir) break;
      searchDir = parent;
    }
    assert.ok(twEntryPath, "Expected tailwindcss v4 to resolve from monorepo workspace for P1-8 regression test");

    const twMod = await import(pathToFileURL(twEntryPath).href);
    const compileTw = twMod.compile ?? twMod.default?.compile;
    assert.equal(typeof compileTw, "function", "Expected tailwindcss.compile() export");
    const twPkgDir = path.dirname(path.dirname(twEntryPath));
    const twCss = readFileSync(path.join(twPkgDir, "index.css"), "utf8");
    const compiledTw = await compileTw(`${twCss}\n${tokensCss}`, {
      loadStylesheet: async (id, base) => {
        const resolved = id === "tailwindcss"
          ? path.join(twPkgDir, "index.css")
          : path.resolve(base || twPkgDir, id.endsWith(".css") ? id : `${id}.css`);
        return { path: resolved, base: path.dirname(resolved), content: readFileSync(resolved, "utf8") };
      },
    });
    const out = compiledTw.build([
      "@sm:flex",
      "@max-md:hidden",
      "@tb-sm:grid",
      "@max-tb-md:block",
      "@prose:inline",
      "@form:flex",
    ]);
    assert.match(out, /@container\s*\(width\s*>=\s*24rem\)/, "Tailwind stock @sm: container query failed to compile");
    assert.match(out, /@container\s*\(width\s*<\s*28rem\)/, "Tailwind stock @max-md: container query failed to compile");
    assert.match(out, /@container\s*\(width\s*>=\s*40rem\)/, "Tabula @tb-sm: container query failed to compile");
    assert.match(out, /@container\s*\(width\s*<\s*48rem\)/, "Tabula @max-tb-md: container query failed to compile");
    assert.match(out, /@container\s*\(width\s*>=\s*65ch\)/, "Tabula @prose: container query failed to compile");
    assert.match(out, /@container\s*\(width\s*>=\s*36rem\)/, "Tabula @form: container query failed to compile");
  });

  it("emits logical RTL properties, forced-colors, and zero blue focus borders in gv-tokens.css", () => {
    assert.match(gvTokensCss, /@media \(forced-colors: active\)/);
    assert.match(gvTokensCss, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(gvTokensCss, /--gv-border-focus:/);
    assert.match(gvTokensCss, /--gv-border-field:/);
    assert.match(gvTokensCss, /--gv-border-control:/);
    assert.match(gvTokensCss, /--gv-border-control-hover:/);
    assert.match(gvTokensCss, /--gv-shadow-field:/);
    assert.match(gvTokensCss, /--gv-shadow-field-hover:/);
    assert.match(gvTokensCss, /--gv-shadow-field-focus:/);
    assert.match(gvTokensCss, /--gv-shadow-composer:/);
    assert.match(gvTokensCss, /--gv-focus-bloom-field-w:\s*1\.5px;/);
    assert.match(gvTokensCss, /--gv-focus-bloom-accent:/);
    assert.match(gvTokensCss, /--gv-focus-bloom-neutral:/);
    assert.match(gvTokensCss, /--gv-focus-bloom-destructive:/);

    // Sidecar input primitives adopt Tabula UI tactile hairline field borders + directional lift shadows
    assert.match(
      gvTokensCss,
      /\.gv-input\s*\{[^}]*border:\s*var\(--gv-border-width\)\s+solid\s+var\(--gv-border-field\);[^}]*box-shadow:\s*var\(--gv-shadow-field\);/s,
      "gv-tokens.css .gv-input must use tactile --gv-border-field + --gv-shadow-field"
    );
    assert.match(
      gvTokensCss,
      /\.gv-input-pill\s*\{[^}]*border:\s*var\(--gv-border-width\)\s+solid\s+var\(--gv-border-field\);[^}]*box-shadow:\s*var\(--gv-shadow-field\);/s,
      "gv-tokens.css .gv-input-pill must use tactile --gv-border-field + --gv-shadow-field"
    );
    assert.match(
      gvTokensCss,
      /\.gv-select,\s*\.l13-select\s*\{[^}]*border:\s*var\(--gv-border-width\)\s+solid\s+var\(--gv-border-field\);[^}]*box-shadow:\s*var\(--gv-shadow-field\);/s,
      "gv-tokens.css .gv-select/.l13-select must use tactile --gv-border-field + --gv-shadow-field"
    );
    assert.match(
      gvTokensCss,
      /html\[data-tb-input-modality="pointer"\]\s+\.gv-select:not\(\[aria-invalid="true"\]\):focus[\s\S]*border-color:\s*var\(--gv-border-field\);[\s\S]*box-shadow:\s*var\(--gv-shadow-field-focus\);/,
      "gv-tokens.css must keep field border unchanged and apply pure directional shadow on pointer focus"
    );
    assert.match(
      gvTokensCss,
      /\.gv-seg-btn\.active,\s*\.gv-seg-btn\[aria-selected="true"\],[\s\S]*?\{[^}]*border-color:\s*var\(--gv-border\);[^}]*box-shadow:\s*var\(--gv-shadow-xs\);[^}]*\}/,
      "gv-tokens.css active segmented pill must use whisper-soft var(--gv-border) + var(--gv-shadow-xs), never harsh charcoal --gv-border-control-hover"
    );

    // Layer 4 component primitives must be 100% logical RTL (no physical left/right props)
    const layer4Start = gvTokensCss.indexOf("Layer 4: Base Reset");
    assert.ok(layer4Start !== -1);
    const layer4 = gvTokensCss.slice(layer4Start);
    assert.equal(
      /\b(?:padding-left|padding-right|margin-left|margin-right|border-left|border-right|left\s*:|right\s*:|text-align\s*:\s*(?:left|right))/i.test(
        layer4
      ),
      false,
      "Found physical LTR/RTL property in gv-tokens.css Layer 4"
    );

    // P1-8: Solid primary button includes inset 1px specular rim alongside zero-gap 2px focus bloom
    assert.match(
      layer4,
      /\.gv-btn-primary:focus-visible\s*\{[^}]*inset 0 0 0 var\(--gv-border-width\) color-mix\(in srgb, var\(--gv-btn-primary-fg\) 80%, transparent\)/s,
      "gv-tokens.css .gv-btn-primary:focus-visible missing inset 1px specular rim"
    );

    // P1-9: Forced-colors active/selected indicators for segmented buttons, tabs, sidecar pills, and invalid inputs
    const fcStart = layer4.indexOf("@media (forced-colors: active)");
    assert.ok(fcStart !== -1, "Missing @media (forced-colors: active) in gv-tokens.css");
    const fcSlice = layer4.slice(fcStart);
    assert.match(fcSlice, /\.gv-seg-btn\.active/);
    assert.match(fcSlice, /\.gv-tab\.active/);
    assert.match(fcSlice, /\.gv-pill-purple/);
    assert.match(fcSlice, /\.gv-pill\.active/);
    assert.match(
      fcSlice,
      /\.gv-input\[aria-invalid="true"\]:focus-visible[\s\S]*?outline:\s*var\(--gv-focus-bloom-w\)\s+solid\s+Highlight;/,
      "gv-tokens.css @media (forced-colors: active) must restore Highlight outline for invalid .gv-input:focus-visible (P1-9)"
    );
    assert.match(
      fcSlice,
      /\.gv-input-pill:has\(\[aria-invalid="true"\]:focus-visible\)[\s\S]*?outline:\s*var\(--gv-focus-bloom-w\)\s+solid\s+Highlight;/,
      "gv-tokens.css @media (forced-colors: active) must restore Highlight outline for invalid .gv-input-pill (P1-9)"
    );
    const invalidFocusIdx = layer4.indexOf('.gv-input[aria-invalid="true"]:focus-visible');
    assert.ok(
      invalidFocusIdx !== -1 && fcStart > invalidFocusIdx,
      "@media (forced-colors: active) must follow .gv-input[aria-invalid=\"true\"]:focus-visible in cascade order"
    );

    // Wave H Slice 1: Sidecar OS-dark media query must NEVER override explicit data-appearance="light" or explicit data-theme
    const osDarkIdx = gvTokensCss.indexOf("/* Sumi (Dark) Semantic Tokens — OS Automatic */");
    assert.ok(osDarkIdx !== -1, "Missing OS Automatic dark block in gv-tokens.css");
    const osDarkBlock = gvTokensCss.slice(osDarkIdx, gvTokensCss.indexOf("\n\n", osDarkIdx));
    assert.match(
      osDarkBlock,
      /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-appearance="light"\]\):not\(\[data-theme\]\)\s*\{/,
      "gv-tokens.css OS-dark media query must guard :root with :not([data-appearance=\"light\"]):not([data-theme])"
    );
    assert.equal(
      /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{/.test(osDarkBlock),
      false,
      "gv-tokens.css must not emit unguarded :root inside @media (prefers-color-scheme: dark)"
    );
    assert.match(
      gvTokensCss,
      /:root\[data-appearance="light"\]:not\(\[data-theme\]\),\s*\[data-appearance="light"\]:not\(\[data-theme\]\)\s*\{/,
      "gv-tokens.css missing explicit data-appearance=light fallback block"
    );
    assert.match(
      gvTokensCss,
      /:root\[data-appearance="dark"\]:not\(\[data-theme\]\),\s*\[data-appearance="dark"\]:not\(\[data-theme\]\)\s*\{/,
      "gv-tokens.css missing explicit data-appearance=dark fallback block"
    );

    // P1-10: Per-mode --gv-purple / --gv-badge-purple-fg emitted from catalog across all 10 modes
    for (const modeId of CANONICAL_MODE_IDS) {
      const expectedFg = palettes.modes[modeId]["badge-purple-fg"];
      const marker = `[data-theme="${modeId}"]`;
      const idx = gvTokensCss.indexOf(marker);
      assert.ok(idx !== -1, `gv-tokens.css missing ${marker}`);
      const open = gvTokensCss.indexOf("{", idx);
      const close = gvTokensCss.indexOf("}", open);
      const block = gvTokensCss.slice(open, close);
      assert.ok(
        block.includes(`--gv-purple: ${expectedFg};`),
        `gv-tokens.css ${modeId} missing per-mode --gv-purple: ${expectedFg}`
      );
      assert.ok(
        block.includes(`--gv-badge-purple-fg: ${expectedFg};`),
        `gv-tokens.css ${modeId} missing per-mode --gv-badge-purple-fg: ${expectedFg}`
      );
    }
  });

    it("emits shared scales and contrasting Windows HighContrast Color+Brush parity, TabulaThemeId, and non-Highlight accent (P1-1, P1-5)", () => {
      assert.match(swiftCode, /public enum TabulaScales/);
      assert.match(swiftCode, /durationFastMs: Int = 150/);
      assert.match(kotlinCode, /object TabulaScales/);
      assert.match(kotlinCode, /durationFastMs: Int = 150/);
      assert.match(winuiXaml, /<ResourceDictionary x:Key="HighContrast">/);
      assert.match(winuiXaml, /SystemColorHighlightColor/);
      assert.match(winuiXaml, /<x:Int32 x:Key="TabulaDurationFastMs">150<\/x:Int32>/);

      // Extract Light, Dark, and HighContrast ThemeDictionaries
      const extractThemeDict = (key) => {
        const start = winuiXaml.indexOf(`<ResourceDictionary x:Key="${key}">`);
        assert.ok(start !== -1, `Missing ${key} ResourceDictionary`);
        const end = winuiXaml.indexOf("</ResourceDictionary>", start);
        return winuiXaml.slice(start, end);
      };
      const lightBlock = extractThemeDict("Light");
      const darkBlock = extractThemeDict("Dark");
      const hcBlock = extractThemeDict("HighContrast");

      // P1-1: HighContrast MUST define TabulaThemeId & TabulaThemeScheme
      assert.match(hcBlock, /<x:String x:Key="TabulaThemeId">high-contrast<\/x:String>/);
      assert.match(hcBlock, /<x:String x:Key="TabulaThemeScheme">high-contrast<\/x:String>/);

      // P1-1: Parse every Color resource alias AND SolidColorBrush in HighContrast
      const hcColorMap = new Map();
      for (const m of hcBlock.matchAll(
        /<StaticResource x:Key="Tabula([A-Za-z0-9]+)Color" ResourceKey="([A-Za-z0-9]+)" \/>/g
      )) {
        hcColorMap.set(m[1], m[2]);
      }

      const hcMap = new Map();
      for (const m of hcBlock.matchAll(
        /<SolidColorBrush x:Key="Tabula([A-Za-z0-9]+)Brush" Color="\{ThemeResource ([A-Za-z0-9]+)\}" \/>/g
      )) {
        hcMap.set(m[1], m[2]);
      }

      // Every token key in the palette must have BOTH an explicit HighContrast Color and Brush
      const expectedKeys = Object.keys(palettes.modes.washi);
      assert.equal(hcColorMap.size, expectedKeys.length, "HighContrast Color resource count must match palette keys");
      assert.equal(hcMap.size, expectedKeys.length, "HighContrast brush count must match palette keys");
      for (const [pascal, sysColor] of hcMap.entries()) {
        assert.equal(
          hcColorMap.get(pascal),
          sysColor,
          `HighContrast Color/Brush mismatch for Tabula${pascal}`
        );
      }

      // Exact public x:Key parity across Light, Dark, and HighContrast ThemeDictionaries
      const extractKeys = (block) =>
        [...block.matchAll(/x:Key="([^"]+)"/g)].map((m) => m[1]).filter((k) => !["Light", "Dark", "HighContrast"].includes(k)).sort();
      assert.deepEqual(extractKeys(hcBlock), extractKeys(lightBlock), "HighContrast x:Key set must match Light");
      assert.deepEqual(extractKeys(hcBlock), extractKeys(darkBlock), "HighContrast x:Key set must match Dark");

      // P1-1: Accent & BtnGhostHover must NOT map to SystemColorHighlightColor (protects foreground-on-accent & accent-foreground-on-surface)
      assert.equal(hcMap.get("Accent"), "SystemColorWindowColor");
      assert.notEqual(hcMap.get("Accent"), "SystemColorHighlightColor");
      assert.equal(hcMap.get("AccentForeground"), "SystemColorWindowTextColor");
      assert.equal(hcMap.get("BtnGhostHover"), "SystemColorWindowColor");
      assert.notEqual(hcMap.get("BtnGhostHover"), "SystemColorHighlightColor");

      // Every {Bg, Hover} brush key MUST differ from its paired {Fg} brush key (never fg == bg!)
      const pairedChecks = [
        ["BtnTonalBg", "BtnTonalFg"],
        ["BtnTonalHover", "BtnTonalFg"],
        ["BtnSecondaryBg", "BtnSecondaryFg"],
        ["BtnSecondaryHover", "BtnSecondaryFg"],
        ["BtnGhostHover", "Foreground"],
        ["BtnDangerBg", "BtnDangerFg"],
        ["BtnDangerHover", "BtnDangerFg"],
        ["BtnChipBg", "Foreground"],
        ["BtnChipHoverBg", "BtnChipHoverFg"],
        ["ChipSelectedBg", "ChipSelectedFg"],
        ["BadgeOkBg", "BadgeOkFg"],
        ["BadgeWarnBg", "BadgeWarnFg"],
        ["BadgeDangerBg", "BadgeDangerFg"],
        ["BadgeInfoBg", "BadgeInfoFg"],
        ["BadgePurpleBg", "BadgePurpleFg"],
        ["TooltipBg", "TooltipFg"],
        ["Primary", "PrimaryForeground"],
        ["PrimaryBusy", "PrimaryForeground"],
        ["DestructiveFill", "DestructiveForeground"],
        ["Secondary", "SecondaryForeground"],
        ["Accent", "AccentForeground"],
        ["Accent", "Foreground"],
        ["Background", "AccentForeground"],
        ["Card", "AccentForeground"],
        ["Surface", "AccentForeground"],
        ["Background", "Foreground"],
        ["Card", "CardForeground"],
        ["Popover", "PopoverForeground"],
        ["Sidebar", "SidebarForeground"],
        ["SidebarPrimary", "SidebarPrimaryForeground"],
        ["SidebarAccent", "SidebarAccentForeground"],
        ["DangerSoft", "DangerFg"],
        ["DangerHover", "DangerFg"],
        ["PencilPaper", "PencilText"],
        ["PencilPaper", "PencilStroke"],
      ];

      for (const [bgKey, fgKey] of pairedChecks) {
        const bgRes = hcMap.get(bgKey);
        const fgRes = hcMap.get(fgKey);
        assert.ok(bgRes, `HighContrast missing brush Tabula${bgKey}Brush`);
        assert.ok(fgRes, `HighContrast missing brush Tabula${fgKey}Brush`);
        assert.notEqual(
          bgRes,
          fgRes,
          `WinUI HighContrast collision: Tabula${bgKey}Brush (${bgRes}) == Tabula${fgKey}Brush (${fgRes})`
        );
      }
    });
  });

describe("@tabula-ui/tokens — Mathematical WCAG 2.2 AA Contrast Verification (All 10 Modes)", () => {
  for (const modeId of CANONICAL_MODE_IDS) {
    it(`${modeId} passes 100% of text, badge, focus-bloom, switch, and part contrast pairs`, () => {
      const palette = palettes.modes[modeId];
      const result = validatePaletteContrast(palette, contrastPairs);
      if (!result.ok) {
        const detail = result.failures
          .map(
            (f) =>
              `[${f.group}] ${f.on}${f.over ? ` over ${f.over}` : ""} on ${f.ground} = ${f.ratio.toFixed(2)}:1 (need >= ${f.minRatio}:1, fg=${f.onHex} bg=${f.groundHex})`
          )
          .join("\n  ");
        assert.fail(`Contrast failures in ${modeId}:\n  ${detail}`);
      }
      assert.equal(result.failures.length, 0);
    });
  }

  it("enforces badge-purple >= 4.5:1 across all 10 modes x 4 host surfaces and registers pairs in contrast-pairs.json (P1-10)", () => {
    const hosts = ["background", "card", "surface", "popover"];
    for (const host of hosts) {
      const registered = contrastPairs.groups.badgePairs.pairs.some(
        (pair) => pair.on === "badge-purple-fg" && pair.over === "badge-purple-bg" && pair.ground === host
      );
      assert.ok(registered, `contrast-pairs.json badgePairs missing badge-purple on ${host}`);
    }
    for (const modeId of CANONICAL_MODE_IDS) {
      const palette = palettes.modes[modeId];
      for (const host of hosts) {
        const res = evaluatePairContrast(palette, {
          on: "badge-purple-fg",
          over: "badge-purple-bg",
          ground: host,
        });
        assert.ok(
          res.ok && res.ratio >= 4.5,
          `${modeId}: badge-purple-fg over badge-purple-bg on ${host} = ${res.ratio.toFixed(2)}:1 (must be >= 4.50:1)`
        );
      }
    }
  });

  it("enforces border-control >= 3.05:1 and border-control-hover >= 3.0:1 across all 10 modes x 4 surfaces (P1-13)", () => {
    const hosts = ["background", "card", "surface", "popover"];
    for (const modeId of CANONICAL_MODE_IDS) {
      const palette = palettes.modes[modeId];
      for (const host of hosts) {
        const rest = evaluatePairContrast(palette, { on: "border-control", ground: host });
        assert.ok(
          rest.ok && rest.ratio >= 3.05,
          `${modeId}: border-control on ${host} = ${rest.ratio.toFixed(2)}:1 (must be >= 3.05:1)`
        );
        const hover = evaluatePairContrast(palette, { on: "border-control-hover", ground: host });
        assert.ok(
          hover.ok && hover.ratio >= 3.0,
          `${modeId}: border-control-hover on ${host} = ${hover.ratio.toFixed(2)}:1 (must be >= 3.00:1)`
        );
      }
    }
  });

  it("passes 100% of TerminalInk contrast pairs", () => {
    const ink = contrastPairs.terminalInk;
    for (const entry of contrastPairs.terminalPairs) {
      const ground = entry.over ? over(entry.over, ink) : ink;
      const shown = over(entry.hex, ground);
      const ratio = contrastRatio(shown, ground);
      assert.ok(
        ratio >= entry.minRatio,
        `TerminalInk ${entry.hex} (${entry.what}) on ${ground} = ${ratio.toFixed(2)}:1 < ${entry.minRatio}:1`
      );
    }
  });
});

describe("@tabula-ui/tokens — CJK Virtual Font Metrics & :lang() Resolution", () => {
  it("enforces ascent-override (82%) + descent-override (18%) + line-gap-override (0%) = 100%", () => {
    for (const [label, css] of [
      ["fonts.css", fontsCss],
      ["tokens.css", tokensCss],
      ["gv-tokens.css", gvTokensCss],
    ]) {
      const blocks = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)];
      assert.ok(blocks.length >= 7, `${label}: expected >= 7 @font-face blocks, got ${blocks.length}`);
      for (const [, body] of blocks) {
        const fam = /font-family:\s*"([^"]+)"/.exec(body)?.[1] ?? "unknown";
        const asc = Number(/ascent-override:\s*(\d+)%/.exec(body)?.[1]);
        const desc = Number(/descent-override:\s*(\d+)%/.exec(body)?.[1]);
        const gap = Number(/line-gap-override:\s*(\d+)%/.exec(body)?.[1]);
        assert.equal(asc, 82, `${label} ${fam}: ascent-override must be 82%`);
        assert.equal(desc, 18, `${label} ${fam}: descent-override must be 18%`);
        assert.equal(gap, 0, `${label} ${fam}: line-gap-override must be 0%`);
        assert.equal(asc + desc + gap, 100, `${label} ${fam}: metric sum must equal 100%`);
      }
    }
  });

  it("resolves complete --tb-font-sans inside :lang(zh-TW|zh-HK|ja|ko) and sets word-break: keep-all for :lang(ko)", () => {
    for (const [lang, expectedFace] of [
      ["zh-TW", "Tabula Sans TC"],
      ["zh-HK", "Tabula Sans HK"],
      ["ja", "Tabula Sans JP"],
      ["ko", "Tabula Sans KR"],
    ]) {
      const re = new RegExp(`:lang\\(${lang}\\)[^{]*\\{([^}]+)\\}`);
      const m = re.exec(fontsCss);
      assert.ok(m, `Missing :lang(${lang}) block in fonts.css`);
      assert.ok(
        m[1].includes(`--tb-font-sans:`) && m[1].includes(`"${expectedFace}"`),
        `:lang(${lang}) must resolve full --tb-font-sans with "${expectedFace}"`
      );
      if (lang === "ko") {
        assert.match(m[1], /word-break:\s*keep-all;/, ":lang(ko) must set word-break: keep-all");
      }
    }
  });
});

describe("@tabula-ui/tokens — Contrast Engine & Display Profile Security Fuzz Tests (P1-14)", () => {
  it("matches golden contrast & alpha-compositing vectors and OKLCH round-trip", () => {
    for (const v of contrastPairs.goldenVectors.contrast) {
      const got = contrastRatio(v.a, v.b);
      assert.ok(Math.abs(got - v.expected) <= v.tolerance);
    }
    for (const v of contrastPairs.goldenVectors.over) {
      assert.equal(over(v.top, v.ground), v.expected);
    }
    const oklch = srgbToOklch("#0071E3");
    const back = oklchToSrgbHex(oklch.L, oklch.C, oklch.H);
    assert.equal(back, "#0071E3");

    // Auto-remediation fixes a broken low-contrast palette
    const broken = { ...palettes.modes.washi, "muted-foreground": "#D0D0D0" };
    const rem = remediatePaletteContrast(broken, contrastPairs);
    assert.ok(rem.beforeFailures.length > 0);
    assert.equal(rem.afterFailures.length, 0);
    assert.ok(contrastRatio(rem.palette["muted-foreground"], rem.palette.background) >= 4.5);
  });

  it("accepts a valid Tabula Display Profile v1", () => {
    const valid = {
      schema: "tabula-display-profile.v1",
      name: "Editorial High-Contrast",
      color: {
        source: "custom",
        appearance: "light",
        custom: {
          seed: "#0071E3",
          ground: "paper",
          light: { background: "#FFFFFF", foreground: "#111827" },
        },
      },
      typography: {
        fontScale: 1.1,
        codeScale: 0.95,
        proseMeasure: "editorial",
        cjkLineHeight: "auto",
      },
      density: "balanced",
      motion: "standard",
    };
    const res = validateDisplayProfile(valid, profileSchema);
    assert.equal(res.ok, true, `Expected valid profile, got errors: ${res.errors.join("; ")}`);
  });

  it("blocks control-char/whitespace URL bypasses, dangerous schemes, and url(//)", () => {
    const payloads = [
      "java\nscript:alert(1)",
      "java\tscript:void(0)",
      "vbscript:msgbox(1)",
      "vb\r\nscript:evil",
      "blob:https://example.com/uuid",
      "url(//evil.example/a.png)",
      "u\x00rl( //evil.example/x )",
      "d\x07ata:text/html,<script>",
      "file:///etc/passwd",
      "https://evil.example/x.css",
      "//cdn.evil.example/font.woff2",
    ];
    for (const payload of payloads) {
      assert.equal(hasDisallowedUrl(payload), true, `hasDisallowedUrl failed to catch: ${JSON.stringify(payload)}`);
      const res = validateDisplayProfile(
        { schema: "tabula-display-profile.v1", name: payload },
        profileSchema
      );
      assert.equal(res.ok, false, `validateDisplayProfile accepted unsafe payload: ${JSON.stringify(payload)}`);
    }
  });

  it("accepts DAG-shared subobjects while still rejecting true cycles and nesting depth > MAX_DEPTH (16)", () => {
    const sharedOverrides = { primary: "#0071E3" };
    const dagProfile = {
      schema: "tabula-display-profile.v1",
      name: "Shared DAG Palette",
      color: {
        source: "custom",
        appearance: "system",
        custom: {
          seed: "#0071E3",
          ground: "paper",
          light: sharedOverrides,
          dark: sharedOverrides,
        },
      },
    };
    const resDag = validateDisplayProfile(dagProfile, profileSchema);
    assert.equal(resDag.ok, true, `Expected DAG-shared subobject to validate: ${resDag.errors.join("; ")}`);

    let deep = { leaf: "ok" };
    for (let i = 0; i < MAX_DEPTH + 4; i++) {
      deep = { nested: deep };
    }
    const resDeep = validateDisplayProfile(
      { schema: "tabula-display-profile.v1", extra: deep },
      profileSchema
    );
    assert.equal(resDeep.ok, false);
    assert.ok(resDeep.errors.some((e) => e.includes("depth")));

    const circ = { schema: "tabula-display-profile.v1" };
    circ.self = circ;
    const resCirc = validateDisplayProfile(circ, profileSchema);
    assert.equal(resCirc.ok, false);
  });

  it("rejects out-of-range codeScale/fontScale and clamps runtime scale helpers", () => {
    const badScale = validateDisplayProfile(
      { schema: "tabula-display-profile.v1", typography: { codeScale: 1000 } },
      profileSchema
    );
    assert.equal(badScale.ok, false);
    assert.equal(clampCodeScale(1000), 1.15);
    assert.equal(clampCodeScale(0.1), 0.85);
    assert.equal(clampCodeScale(Number.NaN), 0.9);

    assert.equal(clampFontScale(99), 1.6);
    assert.equal(clampFontScale(0.2), 0.85);
    assert.equal(clampEffectiveFontScale(2, 2), 2.0);
    assert.equal(clampEffectiveFontScale(0.5, 0.5), 0.85);
    assert.equal(isSinglePaneForced(1.5), true);
    assert.equal(isSinglePaneForced(1.49), false);

    assert.equal(isValidHexColor("#0071E3"), true);
    assert.equal(isValidHexColor("#0071E380"), false);
    assert.equal(isValidHexColor("#0071E380", { allowAlpha: true }), true);
    assert.equal(isValidHexColor("#FFF"), false);
  });

  it("rejects profiles exceeding 16 KiB", () => {
    const huge = JSON.stringify({
      schema: "tabula-display-profile.v1",
      name: "a".repeat(20 * 1024),
    });
    const res = validateDisplayProfile(huge, profileSchema);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("16 KiB")));
  });

  it("enforces 16 KiB & node budget incrementally without unbounded JSON.stringify or UTF-8 encoding (P1-15)", () => {
    // 1. Exact UTF-8 byte parity with JSON.stringify for valid ASCII + multi-byte CJK + emoji + escaped quotes
    const unicodeProfile = {
      schema: "tabula-display-profile.v1",
      name: '和紙 "Sumi" — 墨色 🎨\t\n',
      density: "balanced",
      motion: "standard",
    };
    const resUnicode = validateDisplayProfile(unicodeProfile, profileSchema);
    assert.equal(resUnicode.ok, true, `Expected valid unicode profile: ${resUnicode.errors.join("; ")}`);
    assert.equal(
      resUnicode.bytes,
      Buffer.byteLength(JSON.stringify(unicodeProfile), "utf8"),
      "Incremental byte counter must match exact JSON UTF-8 byte length"
    );

    // 2. Oversized object aborts incrementally BEFORE visiting trailing sibling getters (proving zero full JSON.stringify)
    let visitedTrailingGetter = false;
    const oversizedObject = {
      schema: "tabula-display-profile.v1",
      name: "x".repeat(20 * 1024),
      get trailingBomb() {
        visitedTrailingGetter = true;
        return "should-never-be-read";
      },
    };
    const resOversizedObj = validateDisplayProfile(oversizedObject, profileSchema);
    assert.equal(resOversizedObj.ok, false);
    assert.ok(resOversizedObj.errors.some((e) => e.includes("16 KiB")));
    assert.equal(
      visitedTrailingGetter,
      false,
      "validateDisplayProfile must abort before touching properties past the 16 KiB budget"
    );

    // 3. Exponential DAG bomb (2^28 JSON expansion -> multi-GB if JSON.stringify ran) aborts immediately
    let dagBomb = { a: "1234567890" };
    for (let i = 0; i < 28; i += 1) {
      dagBomb = { l: dagBomb, r: dagBomb };
    }
    const startMs = performance.now();
    const resDagBomb = validateDisplayProfile(
      { schema: "tabula-display-profile.v1", bomb: dagBomb },
      profileSchema
    );
    const elapsedMs = performance.now() - startMs;
    assert.equal(resDagBomb.ok, false);
    assert.ok(
      resDagBomb.errors.some((e) => e.includes("16 KiB") || e.includes("depth") || e.includes("node")),
      `Unexpected DAG bomb errors: ${resDagBomb.errors.join("; ")}`
    );
    assert.ok(elapsedMs < 250, `Exponential DAG bomb took too long (${elapsedMs.toFixed(1)}ms)`);

    // 4. Giant sparse/dense array hits node budget in O(1) without allocating serialized string
    const hugeArr = new Array(100_000);
    const resHugeArr = validateDisplayProfile(
      { schema: "tabula-display-profile.v1", items: hugeArr },
      profileSchema
    );
    assert.equal(resHugeArr.ok, false);
    assert.ok(resHugeArr.errors.some((e) => e.includes("node") || e.includes("16 KiB")));
  });

  it("uses WCAG >= 3:1 --gv-border-control on vanilla sidecar inputs (P1-12)", () => {
    const vanillaPath = path.resolve(PKG_ROOT, "../../templates/vanilla-sidecar/index.html");
    assert.ok(existsSync(vanillaPath), `Missing vanilla sidecar template at ${vanillaPath}`);
    const html = readFileSync(vanillaPath, "utf8");
    const inputRuleMatch = /\[data-slot="input"\]\s*\{([^}]+)\}/.exec(html);
    assert.ok(inputRuleMatch, 'templates/vanilla-sidecar/index.html missing [data-slot="input"] rule');
    assert.match(
      inputRuleMatch[1],
      /border:\s*1px\s+solid\s+var\(--gv-border-control\)/,
      'vanilla sidecar [data-slot="input"] must use --gv-border-control for >= 3:1 WCAG 1.4.11 contrast'
    );
    assert.equal(
      /var\(--gv-field\)/.test(inputRuleMatch[1]),
      false,
      'vanilla sidecar [data-slot="input"] must not use low-contrast --gv-field border'
    );
  });

  it("emits --tb-tracking-cjk, --tb-font-kai, Tabula Kai, and extended DisplayProfile v1.2 typography fields", () => {
    const tokensCss = readFileSync(path.join(PKG_ROOT, "dist/web/tokens.css"), "utf8");
    assert.match(tokensCss, /--tb-tracking-cjk:\s*0\.02em;/);
    assert.match(tokensCss, /--tracking-cjk:\s*var\(--tb-tracking-cjk\);/);
    assert.match(tokensCss, /--font-cjk-kai:\s*"Tabula Kai";/);
    assert.match(tokensCss, /--tb-font-kai:\s*Georgia,\s*var\(--font-cjk-kai,\s*"Tabula Kai"\)/);
    assert.match(tokensCss, /font-family:\s*"Tabula Kai";/);
    assert.match(tokensCss, /local\("MiSans"\)/);
    assert.match(tokensCss, /local\("Noto Sans SC"\)/);
    assert.match(tokensCss, /local\("Noto Serif SC"\)/);
    assert.doesNotMatch(tokensCss, /local\("SimSun"\)/);

    const profileRes = validateDisplayProfile(
      {
        schema: "tabula-display-profile.v1",
        typography: {
          fontScale: 1.15,
          fontFamily: "kai",
          cjkTracking: "relaxed",
          cjkLineHeight: "1.8",
        },
      },
      profileSchema
    );
    assert.equal(profileRes.ok, true, profileRes.errors.join("; "));
  });
});
