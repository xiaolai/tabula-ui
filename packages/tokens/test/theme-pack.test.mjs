import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { compileThemePack, RESERVED_THEME_IDS } from "../src/theme-pack.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, "..");
const CLI_PATH = path.join(PKG_ROOT, "bin/compile-theme-pack.mjs");
const PALETTES = JSON.parse(readFileSync(path.join(PKG_ROOT, "dist/web/palettes.json"), "utf8"));

const URTEXT_PACK = {
  schema: "tabula-theme-pack.v1",
  id: "ludus-urtext",
  themes: [
    {
      id: "urtext",
      label: "Urtext",
      shortLabel: "Urtext",
      summary: "Warm sheet parchment light paired with walnut dark studio.",
      light: {
        id: "urtext-light",
        label: "Urtext (Light)",
        shortLabel: "Urtext Light",
        background: "#FAF6EE",
        surface: "#F2ECE0",
        card: "#FFFDF8",
        foreground: "#1E1915",
        mutedForeground: "#5A5047",
        primary: "#9A3412",
        primaryForeground: "#FFFFFF",
        ok: "#15803D",
        warn: "#A16207",
        destructive: "#B91C1C",
        borderInk: "45 36 28",
      },
      dark: {
        id: "urtext-dark",
        label: "Urtext (Dark)",
        shortLabel: "Urtext Dark",
        background: "#16120F",
        surface: "#1E1915",
        card: "#25201B",
        foreground: "#F5EFE6",
        mutedForeground: "#B8AEA2",
        primary: "#FB923C",
        primaryForeground: "#1A120B",
        ok: "#4ADE80",
        warn: "#FBBF24",
        destructive: "#FCA5A5",
        borderInk: "245 239 230",
      },
    },
  ],
};

function extractModeBlock(css, modeId) {
  const escaped = modeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`:root\\[data-theme="${escaped}"\\],\\s*\\[data-theme="${escaped}"\\]\\s*\\{([\\s\\S]*?)\\}`);
  const match = css.match(re);
  assert.ok(match, `Expected CSS block for mode "${modeId}"`);
  return match[1];
}

const LEGACY_THEME_IDS = [
  "alabaster-cobalt-light",
  "alabaster-cobalt-dark",
  "limestone-terracotta-light",
  "limestone-terracotta-dark",
  "stone-pine-light",
  "stone-pine-dark",
  "neutral-light",
  "neutral-dark",
  "imperium",
  "tessera",
  "vexillum",
  "laurel",
];

describe("compileThemePack", () => {
  it("compiles all semantic color & shadow roles per mode, color-scheme, and root swatches", () => {
    const compiled = compileThemePack(URTEXT_PACK);
    assert.equal(compiled.report.strict, true);
    assert.equal(compiled.report.modes["urtext-light"].ok, true);
    assert.equal(compiled.report.modes["urtext-dark"].ok, true);
    assert.equal(compiled.manifest.pairedThemes.length, 1);
    assert.equal(compiled.manifest.modes.length, 2);
    assert.equal(compiled.manifest.pairedThemes[0].swatchVar, "var(--swatch-urtext)");

    const rootBlock = compiled.css.match(/:root\s*\{([\s\S]*?)\}/);
    assert.ok(rootBlock, "Expected :root block");
    assert.match(rootBlock[1], /--swatch-urtext-light:\s*#/);
    assert.match(rootBlock[1], /--swatch-urtext-dark:\s*#/);
    assert.match(rootBlock[1], /--swatch-urtext:\s*var\(--swatch-urtext-light\);/);

    const darkAppearanceBlock = compiled.css.match(
      /:root\[data-appearance="dark"\],\s*\[data-appearance="dark"\]\s*\{([\s\S]*?)\}/,
    );
    assert.ok(darkAppearanceBlock, 'Expected [data-appearance="dark"] swatch override block');
    assert.match(darkAppearanceBlock[1], /--swatch-urtext:\s*var\(--swatch-urtext-dark\);/);

    const lightBlock = extractModeBlock(compiled.css, "urtext-light");
    const darkBlock = extractModeBlock(compiled.css, "urtext-dark");

    assert.match(lightBlock, /color-scheme:\s*light;/);
    assert.match(darkBlock, /color-scheme:\s*dark;/);
    assert.match(lightBlock, /--swatch-urtext:\s*var\(--swatch-urtext-light\);/);
    assert.match(darkBlock, /--swatch-urtext:\s*var\(--swatch-urtext-dark\);/);
    assert.match(lightBlock, /--gv-surface-canvas:\s*var\(--background\);/);
    assert.match(darkBlock, /--gv-surface-canvas:\s*var\(--background\);/);

    const expectedKeys = Object.keys(PALETTES.modes.washi);
    for (const key of expectedKeys) {
      assert.ok(lightBlock.includes(`--${key}:`), `Expected light block to include --${key}`);
      assert.ok(darkBlock.includes(`--${key}:`), `Expected dark block to include --${key}`);
    }

    const expectedShadowVars = [
      "--tb-shadow-xs:",
      "--tb-shadow-field:",
      "--tb-shadow-field-hover:",
      "--tb-shadow-field-focus:",
      "--tb-shadow-card:",
      "--tb-shadow-composer:",
      "--tb-shadow-popover:",
      "--tb-shadow-modal:",
      "--tb-shadow-control:",
      "--shadow-xs:",
      "--shadow-field:",
      "--shadow-field-hover:",
      "--shadow-field-focus:",
      "--shadow-card:",
      "--shadow-composer:",
      "--shadow-popover:",
      "--shadow-modal:",
      "--shadow-control:",
      "--btn-primary-shadow:",
      "--btn-danger-solid-shadow:",
    ];
    for (const shadowVar of expectedShadowVars) {
      assert.ok(lightBlock.includes(shadowVar), `Expected light block to include ${shadowVar}`);
      assert.ok(darkBlock.includes(shadowVar), `Expected dark block to include ${shadowVar}`);
    }
  });

  it("changes CSS output independently for every ModeShadows role", () => {
    const baseline = compileThemePack(URTEXT_PACK);
    const baseLight = extractModeBlock(baseline.css, "urtext-light");
    const roleToVar = {
      xs: "--tb-shadow-xs",
      field: "--tb-shadow-field",
      fieldHover: "--tb-shadow-field-hover",
      fieldFocus: "--tb-shadow-field-focus",
      card: "--tb-shadow-card",
      composer: "--tb-shadow-composer",
      popover: "--tb-shadow-popover",
      modal: "--tb-shadow-modal",
      control: "--tb-shadow-control",
      btnPrimary: "--btn-primary-shadow",
      btnDanger: "--btn-danger-solid-shadow",
    };

    for (const [role, cssVar] of Object.entries(roleToVar)) {
      const sentinel = `0 9px 18px rgba(12, 34, 56, 0.${role.length + 11})`;
      const modified = compileThemePack({
        ...URTEXT_PACK,
        themes: [
          {
            ...URTEXT_PACK.themes[0],
            light: {
              ...URTEXT_PACK.themes[0].light,
              shadows: { [role]: sentinel },
            },
          },
        ],
      });
      const modLight = extractModeBlock(modified.css, "urtext-light");
      assert.notEqual(modLight, baseLight, `Changing light.shadows.${role} must change CSS output`);
      assert.ok(
        modLight.includes(`${cssVar}: ${sentinel};`),
        `Expected ${cssVar} to reflect custom light.shadows.${role}`,
      );
    }
  });

  it("rejects all legacy theme ids including neutral-light matching runtime parity", () => {
    for (const legacyId of LEGACY_THEME_IDS) {
      assert.ok(RESERVED_THEME_IDS.has(legacyId), `Expected "${legacyId}" in RESERVED_THEME_IDS`);
      assert.throws(
        () =>
          compileThemePack({
            ...URTEXT_PACK,
            themes: [
              {
                ...URTEXT_PACK.themes[0],
                light: { ...URTEXT_PACK.themes[0].light, id: legacyId },
              },
            ],
          }),
        /reserved/,
      );
    }
  });

  it("fails strict compilation for translucent primary fills failing on card or popover", () => {
    const translucentPack = {
      schema: "tabula-theme-pack.v1",
      themes: [
        {
          ...URTEXT_PACK.themes[0],
          light: {
            ...URTEXT_PACK.themes[0].light,
            colors: {
              primary: "#9A3412C4",
            },
          },
        },
      ],
    };
    assert.throws(() => compileThemePack(translucentPack), /contrast check failed/);
    const nonStrict = compileThemePack(translucentPack, { strict: false });
    const lightReport = nonStrict.report.modes["urtext-light"];
    assert.equal(lightReport.ok, false);
    assert.ok(lightReport.failures.some((f) => f.over === "primary" && f.ground === "card"));
    assert.ok(lightReport.failures.some((f) => f.over === "primary" && f.ground === "popover"));
  });

  it("treats opaque 8-digit card hex as opaque, avoids self-compositing translucent popover, and checks surface-subtle", () => {
    // Opaque 8-digit hex (#FFFDF8FF) on card passes cleanly alongside translucent primary passing on #FFFDF8
    const opaque8CardPack = {
      schema: "tabula-theme-pack.v1",
      themes: [
        {
          ...URTEXT_PACK.themes[0],
          light: {
            ...URTEXT_PACK.themes[0].light,
            colors: {
              card: "#FFFDF8FF",
              primary: "#7C2D12F0",
            },
          },
        },
      ],
    };
    const opaque8Compiled = compileThemePack(opaque8CardPack);
    assert.equal(opaque8Compiled.report.modes["urtext-light"].ok, true);

    // Translucent popover does not fail against itself with non_opaque_ground
    const translucentPopoverPack = {
      schema: "tabula-theme-pack.v1",
      themes: [
        {
          ...URTEXT_PACK.themes[0],
          light: {
            ...URTEXT_PACK.themes[0].light,
            colors: {
              popover: "#FFFDF8C4",
            },
          },
        },
      ],
    };
    const popoverCompiled = compileThemePack(translucentPopoverPack);
    assert.equal(popoverCompiled.report.modes["urtext-light"].ok, true);
    assert.equal(
      popoverCompiled.report.modes["urtext-light"].failures.some(
        (f) => f.over === "popover" && f.ground === "popover",
      ),
      false,
    );

    // Translucent primary failing ONLY on surface-subtle (#FFFDF8) while bg/card/popover are #FAF6EE is caught
    const surfaceSubtleFailPack = {
      schema: "tabula-theme-pack.v1",
      themes: [
        {
          ...URTEXT_PACK.themes[0],
          light: {
            ...URTEXT_PACK.themes[0].light,
            card: "#FAF6EE",
            colors: {
              primary: "#9A3412C4",
              "surface-subtle": "#FFFDF8",
            },
          },
        },
      ],
    };
    assert.throws(() => compileThemePack(surfaceSubtleFailPack), /surface-subtle/);
    const subtleReport = compileThemePack(surfaceSubtleFailPack, { strict: false }).report.modes[
      "urtext-light"
    ];
    assert.equal(subtleReport.ok, false);
    assert.ok(
      subtleReport.failures.some((f) => f.over === "primary" && f.ground === "surface-subtle"),
    );
  });

  it("rejects invalid schemas, reserved IDs, duplicates, invalid hex, and invalid borderInk", () => {
    assert.throws(() => compileThemePack({ ...URTEXT_PACK, schema: "bad" }), /schema/);
    assert.throws(() => compileThemePack({ schema: "tabula-theme-pack.v1", themes: [] }), /non-empty/);
    assert.throws(
      () =>
        compileThemePack({
          ...URTEXT_PACK,
          themes: [{ ...URTEXT_PACK.themes[0], id: "washi" }],
        }),
      /reserved/,
    );
    assert.throws(
      () =>
        compileThemePack({
          ...URTEXT_PACK,
          themes: [
            {
              ...URTEXT_PACK.themes[0],
              light: { ...URTEXT_PACK.themes[0].light, id: "system" },
            },
          ],
        }),
      /reserved/,
    );
    assert.throws(
      () =>
        compileThemePack({
          ...URTEXT_PACK,
          themes: [
            {
              ...URTEXT_PACK.themes[0],
              dark: { ...URTEXT_PACK.themes[0].dark, id: "urtext-light" },
            },
          ],
        }),
      /duplicate/,
    );
    assert.throws(
      () =>
        compileThemePack({
          ...URTEXT_PACK,
          themes: [
            {
              ...URTEXT_PACK.themes[0],
              light: { ...URTEXT_PACK.themes[0].light, primary: "#XYZ" },
            },
          ],
        }),
      /hex/,
    );
    assert.throws(
      () =>
        compileThemePack({
          ...URTEXT_PACK,
          themes: [
            {
              ...URTEXT_PACK.themes[0],
              light: { ...URTEXT_PACK.themes[0].light, borderInk: "300 0 0" },
            },
          ],
        }),
      /borderInk/,
    );
  });

  it("fails strict mode on irreconcilable contrast and succeeds when strict is false", () => {
    const impossiblePack = {
      schema: "tabula-theme-pack.v1",
      themes: [
        {
          ...URTEXT_PACK.themes[0],
          light: {
            ...URTEXT_PACK.themes[0].light,
            colors: {
              primary: "#EAEAEA",
              "primary-busy": "#1A1A1A",
            },
          },
        },
      ],
    };
    assert.throws(() => compileThemePack(impossiblePack), /contrast check failed/);
    const nonStrict = compileThemePack(impossiblePack, { strict: false });
    assert.equal(nonStrict.report.strict, false);
    assert.equal(nonStrict.report.modes["urtext-light"].ok, false);
  });
});

describe("tabula-compile-theme-pack CLI", () => {
  it("writes deterministic outputs, verifies --check, and exits 1 on drift", () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "tabula-pack-cli-"));
    try {
      const inputPath = path.join(tmp, "pack.json");
      const cssPath = path.join(tmp, "theme-pack.css");
      const metaPath = path.join(tmp, "theme-pack.json");
      const tsPath = path.join(tmp, "theme-pack.ts");
      writeFileSync(inputPath, JSON.stringify(URTEXT_PACK, null, 2));

      execFileSync("node", [
        CLI_PATH,
        "--input",
        inputPath,
        "--css",
        cssPath,
        "--meta",
        metaPath,
        "--ts",
        tsPath,
      ]);

      const tsSource = readFileSync(tsPath, "utf8");
      assert.match(tsSource, /import type \{ ThemePack \} from "@tabula-ui\/react";/);
      assert.match(tsSource, /export const themePack: ThemePack =/);
      assert.ok(!tsSource.includes(tmp), "Generated TS must not embed machine paths");

      const okCheck = spawnSync("node", [
        CLI_PATH,
        "--input",
        inputPath,
        "--css",
        cssPath,
        "--meta",
        metaPath,
        "--ts",
        tsPath,
        "--check",
      ]);
      assert.equal(okCheck.status, 0);

      writeFileSync(cssPath, `${readFileSync(cssPath, "utf8")}\n/* drift */\n`);
      const driftCheck = spawnSync("node", [
        CLI_PATH,
        "--input",
        inputPath,
        "--css",
        cssPath,
        "--meta",
        metaPath,
        "--ts",
        tsPath,
        "--check",
      ]);
      assert.equal(driftCheck.status, 1);

      const swallowedFlag = spawnSync("node", [
        CLI_PATH,
        "--input",
        inputPath,
        "--css",
        cssPath,
        "--meta",
        "--check",
      ], { encoding: "utf8" });
      assert.notEqual(swallowedFlag.status, 0);
      assert.match(swallowedFlag.stderr, /Missing value for flag: --meta/);

      const trailingFlag = spawnSync("node", [
        CLI_PATH,
        "--input",
        inputPath,
        "--css",
        cssPath,
        "--ts",
      ], { encoding: "utf8" });
      assert.notEqual(trailingFlag.status, 0);
      assert.match(trailingFlag.stderr, /Missing value for flag: --ts/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
