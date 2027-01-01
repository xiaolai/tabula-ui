import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { compileThemePack } from "../src/theme-pack.mjs";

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

describe("compileThemePack", () => {
  it("compiles all semantic color & shadow roles matching built-in token keys and passes WCAG AA", () => {
    const compiled = compileThemePack(URTEXT_PACK);
    assert.equal(compiled.report.strict, true);
    assert.equal(compiled.report.modes["urtext-light"].ok, true);
    assert.equal(compiled.report.modes["urtext-dark"].ok, true);
    assert.equal(compiled.manifest.pairedThemes.length, 1);
    assert.equal(compiled.manifest.modes.length, 2);
    assert.equal(compiled.manifest.pairedThemes[0].swatchVar, "var(--swatch-urtext)");

    assert.match(compiled.css, /:root\[data-theme="urtext-light"\],\s*\[data-theme="urtext-light"\]/);
    assert.match(compiled.css, /:root\[data-theme="urtext-dark"\],\s*\[data-theme="urtext-dark"\]/);
    assert.match(compiled.css, /--swatch-urtext-light:\s*#/);
    assert.match(compiled.css, /--swatch-urtext-dark:\s*#/);
    assert.match(compiled.css, /--swatch-urtext:\s*var\(--swatch-urtext-light\)/);
    assert.match(compiled.css, /--swatch-urtext:\s*var\(--swatch-urtext-dark\)/);
    assert.match(compiled.css, /--gv-surface-canvas:\s*var\(--background\)/);
    assert.match(compiled.css, /--tb-shadow-popover:/);

    const expectedKeys = Object.keys(PALETTES.modes.washi);
    for (const key of expectedKeys) {
      assert.ok(
        compiled.css.includes(`--${key}:`),
        `Expected compiled CSS to include --${key}`,
      );
    }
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
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
