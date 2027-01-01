#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compileThemePack } from "../src/theme-pack.mjs";

function takeOptionValue(argv, index, flag) {
  const value = argv[index + 1];
  if (value === undefined || value === "" || value.startsWith("--")) {
    throw new Error(`Missing value for flag: ${flag}`);
  }
  return value;
}

function parseArgs(argv) {
  const opts = {
    input: null,
    css: null,
    meta: null,
    ts: null,
    strict: true,
    check: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input") {
      opts.input = takeOptionValue(argv, i, arg);
      i += 1;
    } else if (arg === "--css") {
      opts.css = takeOptionValue(argv, i, arg);
      i += 1;
    } else if (arg === "--meta") {
      opts.meta = takeOptionValue(argv, i, arg);
      i += 1;
    } else if (arg === "--ts") {
      opts.ts = takeOptionValue(argv, i, arg);
      i += 1;
    } else if (arg === "--no-strict") {
      opts.strict = false;
    } else if (arg === "--check") {
      opts.check = true;
    } else {
      throw new Error(`Unknown or incomplete flag: ${arg}`);
    }
  }
  if (!opts.input || !opts.css) {
    throw new Error(
      "Usage: tabula-compile-theme-pack --input <pack.json> --css <out.css> [--meta <out.json>] [--ts <out.ts>] [--no-strict] [--check]",
    );
  }
  return opts;
}

function buildTsModule(manifest) {
  const pairedJson = JSON.stringify(manifest.pairedThemes, null, 2);
  const modesJson = JSON.stringify(manifest.modes, null, 2);
  const idLine = manifest.id ? `  id: ${JSON.stringify(manifest.id)},\n` : "";
  return [
    'import type { ThemePack } from "@tabula-ui/react";',
    "",
    `export const pairedThemes = ${pairedJson} as const;`,
    "",
    `export const modes = ${modesJson} as const;`,
    "",
    "export const themePack: ThemePack = {",
    `${idLine}  pairedThemes,`,
    "  modes,",
    "};",
    "",
  ].join("\n");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pack = JSON.parse(readFileSync(path.resolve(opts.input), "utf8"));
  const compiled = compileThemePack(pack, { strict: opts.strict });

  const outputs = [{ path: path.resolve(opts.css), content: compiled.css }];
  if (opts.meta) {
    outputs.push({
      path: path.resolve(opts.meta),
      content: `${JSON.stringify(compiled.manifest, null, 2)}\n`,
    });
  }
  if (opts.ts) {
    outputs.push({
      path: path.resolve(opts.ts),
      content: buildTsModule(compiled.manifest),
    });
  }

  if (opts.check) {
    const drifted = [];
    for (const out of outputs) {
      if (!existsSync(out.path) || readFileSync(out.path, "utf8") !== out.content) {
        drifted.push(out.path);
      }
    }
    if (drifted.length > 0) {
      console.error("Theme pack check FAILED (missing or drifted outputs):");
      for (const file of drifted) {
        console.error(`  - ${file}`);
      }
      process.exit(1);
    }
    console.log(`Theme pack check PASSED (${outputs.length} file(s) up to date).`);
    return;
  }

  for (const out of outputs) {
    mkdirSync(path.dirname(out.path), { recursive: true });
    writeFileSync(out.path, out.content, "utf8");
  }
  console.log(
    `Compiled theme pack (${compiled.manifest.modes.length} mode(s), strict=${opts.strict}).`,
  );
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
