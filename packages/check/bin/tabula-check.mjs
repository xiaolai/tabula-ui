#!/usr/bin/env node
/**
 * @tabula-ui/check CLI
 * Subcommands:
 *   tabula-check static [options]
 *   tabula-check dom    [options]
 *   tabula-check all    [options]
 */

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { runStaticCheck } from "../src/static-check.mjs";
import { runDomCheck, validateThemes } from "../src/dom-check.mjs";
import { formatReport } from "../src/report.mjs";

const VERSION = "1.0.2";

const HELP_TEXT = `tabula-check v${VERSION} — Tabula UI Contract & Live DOM Verifier

Usage:
  tabula-check static [options]
  tabula-check dom    [options]
  tabula-check all    [options]

Static options:
  --root <dir>                   Workspace root (default: cwd)
  --src <dir>                    Source directory to scan (repeatable or comma-separated)
  --primitives-dir <dir>         Primitives directory exempt from raw HTML rules (default: components/ui in library mode; none in consumer mode)
  --styles <path>                CSS file or directory to check (repeatable or comma-separated)
  --mode <library|consumer>      Check mode (default: library)
  --strict-portability           Ban direct document.documentElement / localStorage outside allowlist
  --portability-allowlist <pat>  Additional portability allowlist pattern (repeatable)
  --ignore <pat>                 Additional ignore pattern (repeatable)

DOM options:
  --url <url>                    Target URL to verify (repeatable)
  --urls <u1,u2>                 Comma-separated URLs to verify
  --all-themes                   Cycle all 10 Tabula themes
  --themes <t1,t2>               Explicit comma-separated theme subset
  --theme-root <selector>        Optional CSS selector for themed app root (default: html)
  --no-canonical-palettes        Skip default @tabula-ui/tokens canonical 10-mode palette matching (for custom-branded themes)
  --viewports <WxH,...>          Viewports to audit (default: 1440x900,375x812,320x568)
  --zoom <percent>               Zoom reflow percentage (default: 200; >= 150, or 0 to disable)
  --snapshots-dir <dir>          Save Light/Dark/Mobile PNG snapshots
  --skip-axe                     Skip axe-core WCAG 2.2 AA scan (default: false)
  --min-controls <n>             Minimum visible interactive controls required (default: 1)
  --max-tab-stops <n>            Maximum Tab stops before failing incomplete coverage (default: 250)
  --wait-until <state>           Navigation readiness event: load|domcontentloaded|networkidle|commit (default: load)
  --ready-selector <selector>    Optional CSS selector awaited before auditing (useful for SPA/SSE routes)

Shared options:
  --json                         Emit machine-readable JSON output
  -h, --help                     Show this help
  -v, --version                  Show version
`;

function splitCsvPush(target, value) {
  for (const part of String(value).split(",")) {
    const trimmed = part.trim();
    if (trimmed) target.push(trimmed);
  }
}

export function parseCliArgs(argv) {
  const args = [...argv];
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    return { command: "help", options: {} };
  }
  if (args.includes("-v") || args.includes("--version")) {
    return { command: "version", options: {} };
  }

  const command = args.shift();
  if (command !== "static" && command !== "dom" && command !== "all") {
    throw new Error(`Unknown subcommand "${command}". Expected "static", "dom", or "all".`);
  }

  const options = {
    root: undefined,
    src: [],
    primitivesDir: undefined,
    styles: [],
    mode: "library",
    strictPortability: false,
    portabilityAllowlist: [],
    ignore: [],
    urls: [],
    allThemes: false,
    themes: [],
    themeRoot: null,
    canonicalPalettes: true,
    viewports: "1440x900,375x812,320x568",
    zoom: 200,
    snapshotsDir: null,
    skipAxe: false,
    minControls: 1,
    maxTabStops: 250,
    waitUntil: "load",
    readySelector: null,
    json: false,
  };

  const nextValue = (flag, i) => {
    if (i + 1 >= args.length || args[i + 1].startsWith("--")) {
      throw new Error(`Missing value for ${flag}`);
    }
    return args[i + 1];
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--json") {
      options.json = true;
    } else if (a === "--strict-portability") {
      options.strictPortability = true;
    } else if (a === "--all-themes") {
      options.allThemes = true;
    } else if (a === "--skip-axe") {
      options.skipAxe = true;
    } else if (a === "--no-canonical-palettes") {
      options.canonicalPalettes = false;
    } else if (a === "--root") {
      options.root = nextValue(a, i++);
    } else if (a === "--src") {
      splitCsvPush(options.src, nextValue(a, i++));
    } else if (a === "--primitives-dir") {
      options.primitivesDir = nextValue(a, i++);
    } else if (a === "--styles") {
      splitCsvPush(options.styles, nextValue(a, i++));
    } else if (a === "--mode") {
      const val = nextValue(a, i++);
      if (val !== "library" && val !== "consumer") {
        throw new Error(`Invalid --mode "${val}". Expected "library" or "consumer".`);
      }
      options.mode = val;
    } else if (a === "--portability-allowlist") {
      splitCsvPush(options.portabilityAllowlist, nextValue(a, i++));
    } else if (a === "--ignore") {
      splitCsvPush(options.ignore, nextValue(a, i++));
    } else if (a === "--url" || a === "--urls") {
      splitCsvPush(options.urls, nextValue(a, i++));
    } else if (a === "--themes") {
      splitCsvPush(options.themes, nextValue(a, i++));
      validateThemes(options.themes);
    } else if (a === "--theme-root") {
      options.themeRoot = nextValue(a, i++);
    } else if (a === "--viewports") {
      options.viewports = nextValue(a, i++);
    } else if (a === "--zoom") {
      const rawZoom = nextValue(a, i++);
      const z = Number(rawZoom);
      if (!Number.isFinite(z) || (z !== 0 && z < 150)) {
        throw new Error(
          `Invalid --zoom value "${rawZoom}". Expected 0 (disabled) or >= 150 (e.g. 200).`
        );
      }
      options.zoom = z;
    } else if (a === "--snapshots-dir") {
      options.snapshotsDir = nextValue(a, i++);
    } else if (a === "--min-controls") {
      const n = Number(nextValue(a, i++));
      if (!Number.isFinite(n) || n < 0) {
        throw new Error(`Invalid --min-controls value`);
      }
      options.minControls = n;
    } else if (a === "--max-tab-stops") {
      const n = Number(nextValue(a, i++));
      if (!Number.isFinite(n) || n < 1) {
        throw new Error(`Invalid --max-tab-stops value`);
      }
      options.maxTabStops = n;
    } else if (a === "--wait-until") {
      const val = nextValue(a, i++);
      if (val !== "load" && val !== "domcontentloaded" && val !== "networkidle" && val !== "commit") {
        throw new Error(
          `Invalid --wait-until "${val}". Expected "load", "domcontentloaded", "networkidle", or "commit".`
        );
      }
      options.waitUntil = val;
    } else if (a === "--ready-selector") {
      options.readySelector = nextValue(a, i++);
    } else {
      throw new Error(`Unknown option "${a}". Run "tabula-check --help" for usage.`);
    }
  }

  return { command, options };
}

export async function main(argv = process.argv.slice(2)) {
  const wantsJson = argv.includes("--json");
  let parsed;
  try {
    parsed = parseCliArgs(argv);
  } catch (err) {
    if (wantsJson) {
      process.stdout.write(
        `${JSON.stringify({ command: argv[0] ?? null, ok: false, error: err.message }, null, 2)}\n`
      );
    } else {
      process.stderr.write(`Error: ${err.message}\n`);
    }
    return 2;
  }

  if (parsed.command === "help") {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (parsed.command === "version") {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }

  const { command, options } = parsed;

  try {
    if (command === "static") {
      const staticResult = runStaticCheck({
        root: options.root,
        src: options.src.length ? options.src : undefined,
        primitivesDir: options.primitivesDir,
        styles: options.styles.length ? options.styles : undefined,
        mode: options.mode,
        strictPortability: options.strictPortability,
        portabilityAllowlist: options.portabilityAllowlist,
        ignore: options.ignore,
      });
      const report = { command: "static", ok: staticResult.ok, static: staticResult };
      process.stdout.write(`${formatReport(report, { json: options.json })}\n`);
      return report.ok ? 0 : 1;
    }

    if (command === "dom") {
      const domResult = await runDomCheck({
        urls: options.urls,
        allThemes: options.allThemes,
        themes: options.themes,
        themeRoot: options.themeRoot,
        expectedSignatures: options.canonicalPalettes ? undefined : false,
        viewports: options.viewports,
        zoom: options.zoom,
        snapshotsDir: options.snapshotsDir,
        skipAxe: options.skipAxe,
        minControls: options.minControls,
        maxTabStops: options.maxTabStops,
        waitUntil: options.waitUntil,
        readySelector: options.readySelector,
      });
      const report = { command: "dom", ok: domResult.ok, dom: domResult };
      process.stdout.write(`${formatReport(report, { json: options.json })}\n`);
      return report.ok ? 0 : 1;
    }

    // command === "all"
    const staticResult = runStaticCheck({
      root: options.root,
      src: options.src.length ? options.src : undefined,
      primitivesDir: options.primitivesDir,
      styles: options.styles.length ? options.styles : undefined,
      mode: options.mode,
      strictPortability: options.strictPortability,
      portabilityAllowlist: options.portabilityAllowlist,
      ignore: options.ignore,
    });
    let domResult = null;
    let domError = null;
    try {
      domResult = await runDomCheck({
        urls: options.urls,
        allThemes: options.allThemes,
        themes: options.themes,
        themeRoot: options.themeRoot,
        expectedSignatures: options.canonicalPalettes ? undefined : false,
        viewports: options.viewports,
        zoom: options.zoom,
        snapshotsDir: options.snapshotsDir,
        skipAxe: options.skipAxe,
        minControls: options.minControls,
        maxTabStops: options.maxTabStops,
        waitUntil: options.waitUntil,
        readySelector: options.readySelector,
      });
    } catch (err) {
      domError = err instanceof Error ? err.message : String(err);
    }
    const report = domError
      ? {
          command: "all",
          ok: false,
          static: staticResult,
          dom: null,
          domError,
        }
      : {
          command: "all",
          ok: staticResult.ok && domResult.ok,
          static: staticResult,
          dom: domResult,
        };
    process.stdout.write(`${formatReport(report, { json: options.json })}\n`);
    if (domError) return 2;
    return report.ok ? 0 : 1;
  } catch (err) {
    if (options.json) {
      process.stdout.write(
        `${JSON.stringify({ command, ok: false, error: err.message }, null, 2)}\n`
      );
    } else {
      process.stderr.write(`Error: ${err.message}\n`);
    }
    return 2;
  }
}

const isDirectRun = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  process.exitCode = await main();
}
