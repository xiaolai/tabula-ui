#!/usr/bin/env node
/**
 * Clean-Room Consumer Tarball Smoke Test for Tabula UI.
 *
 * 1. Packs @tabula-ui/tokens, @tabula-ui/react, and @tabula-ui/check via `pnpm pack`.
 * 2. Extracts & verifies zero leaked `workspace:` deps and zero forbidden brand strings.
 * 3. Installs tarballs into fresh isolated `/tmp/tabula-cleanroom-*` directories OUTSIDE
 *    the monorepo and builds:
 *    - App 1: `templates/vite-react` (zero-Tailwind precompiled `@tabula-ui/react/styles.css`)
 *    - App 2: `vite-react-tailwind` (Tailwind CSS v4 + `@tabula-ui/tokens/tokens.css` + `@tabula-ui/react/tailwind.css`)
 *    - App 3: `templates/vanilla-sidecar` (zero-bundler HTML + `@tabula-ui/tokens/gv-tokens.css`)
 *    - App 4: `optional-peers-absent` (Vite/Rollup clean-room builds of `@tabula-ui/react/ai` without `mermaid` AND `@tabula-ui/react/gallery` without `recharts`)
 * 4. Runs `tsc --noEmit`, `vite build`, and `tabula-check static --mode consumer` in clean-room apps.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FORBIDDEN_BRAND_TERMS = [
  ["leg", "iod"].join(""),
  ["leg", "ion"].join(""),
  ["grav", "itas"].join(""),
  ["moch", "ie"].join(""),
];
const FORBIDDEN_ROSTER_TERMS = [
  ["anth", "ony"].join(""),
  ["octa", "vian"].join(""),
  ["vore", "nus"].join(""),
  ["pul", "lo"].join(""),
  ["pos", "ca"].join(""),
  ["at", "ia"].join(""),
  ["cae", "sar"].join(""),
];
const FORBIDDEN_LEAK_RE = new RegExp(
  `(?:${FORBIDDEN_BRAND_TERMS.join("|")}|(?<![a-z])(?:${FORBIDDEN_ROSTER_TERMS.join("|")})(?![a-z]))`,
  "i"
);

function assertLeakScannerSelfTest() {
  for (const term of [...FORBIDDEN_BRAND_TERMS, ...FORBIDDEN_ROSTER_TERMS]) {
    if (!FORBIDDEN_LEAK_RE.test(`sample ${term} token`)) {
      throw new Error(`Clean-room leak scanner self-test failed for term: ${term}`);
    }
    if (!FORBIDDEN_LEAK_RE.test(`${term}@tabula-ui.dev`)) {
      throw new Error(`Clean-room leak scanner self-test failed for email: ${term}`);
    }
  }
  for (const clean of [
    "Tabula UI --gv-bg surface token",
    "spatial audio negotiation pagination ratio",
  ]) {
    if (FORBIDDEN_LEAK_RE.test(clean)) {
      throw new Error(`Clean-room leak scanner false-positived on clean text: ${clean}`);
    }
  }
}

function run(cmd, args, cwd, extraEnv = {}) {
  const label = `${cmd} ${args.join(" ")}`;
  try {
    return execFileSync(cmd, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, ...extraEnv },
    });
  } catch (err) {
    const stdout = err.stdout ? String(err.stdout) : "";
    const stderr = err.stderr ? String(err.stderr) : "";
    throw new Error(
      `Command failed in ${cwd}: ${label}\n--- stdout ---\n${stdout}\n--- stderr ---\n${stderr}`
    );
  }
}

function copyDir(src, dest, excludeNames = new Set(["node_modules", "dist", ".vite"])) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (excludeNames.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, excludeNames);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function packPackage(pkgRelDir, packDir) {
  const pkgDir = path.join(ROOT, pkgRelDir);
  const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
  const before = new Set(fs.readdirSync(packDir));
  run("pnpm", ["pack", "--pack-destination", packDir], pkgDir);
  const after = fs.readdirSync(packDir).filter((f) => f.endsWith(".tgz") && !before.has(f));
  if (after.length !== 1) {
    throw new Error(`Expected 1 tarball from pnpm pack in ${pkgRelDir}, got: ${after.join(", ")}`);
  }
  const tgzPath = path.join(packDir, after[0]);
  return { name: pkgJson.name, tgzPath };
}

function inspectTarball(tgzPath, tmpDir) {
  const inspectDir = path.join(tmpDir, "inspect", path.basename(tgzPath, ".tgz"));
  fs.mkdirSync(inspectDir, { recursive: true });
  run("tar", ["-xzf", tgzPath, "-C", inspectDir], tmpDir);

  const pkgRoot = path.join(inspectDir, "package");
  const pkgJsonPath = path.join(pkgRoot, "package.json");
  const pkgRaw = fs.readFileSync(pkgJsonPath, "utf8");
  const pkgJson = JSON.parse(pkgRaw);

  // Check for leaked workspace: protocol or relative file: deps
  for (const section of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    const deps = pkgJson[section] ?? {};
    for (const [depName, spec] of Object.entries(deps)) {
      if (String(spec).startsWith("workspace:") || String(spec).startsWith("file:..")) {
        throw new Error(`Leaked local dep in ${pkgJson.name} (${section}.${depName}): ${spec}`);
      }
    }
  }

  // Assert every published tarball includes a non-empty LICENSE file
  const licensePath = path.join(pkgRoot, "LICENSE");
  if (!fs.existsSync(licensePath)) {
    throw new Error(`Missing LICENSE file inside packed tarball ${pkgJson.name}`);
  }
  const licenseBody = fs.readFileSync(licensePath, "utf8").trim();
  if (licenseBody.length < 20) {
    throw new Error(`Empty/invalid LICENSE file inside packed tarball ${pkgJson.name}`);
  }

  // Scan text files inside unpacked tarball for forbidden internal/brand strings
  const scanStack = [pkgRoot];
  let fileCount = 0;
  while (scanStack.length > 0) {
    const cur = scanStack.pop();
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        scanStack.push(full);
      } else if (entry.isFile()) {
        fileCount++;
        if (/\.(m?js|cjs|css|d\.ts|json|md|map|swift|kt|kts|xaml|html|svg|txt)$/i.test(entry.name)) {
          const content = fs.readFileSync(full, "utf8");
          const match = content.match(FORBIDDEN_LEAK_RE);
          if (match) {
            throw new Error(
              `Forbidden internal/brand string "${match[0]}" found inside packed tarball ${pkgJson.name}: ${path.relative(pkgRoot, full)}`
            );
          }
        }
      }
    }
  }

  return { name: pkgJson.name, version: pkgJson.version, fileCount };
}

function rewriteTarballDeps(pkgJson, tarballs, { includeCheck = false } = {}) {
  for (const section of ["dependencies", "devDependencies"]) {
    if (!pkgJson[section]) continue;
    for (const [dep, spec] of Object.entries(pkgJson[section])) {
      if (tarballs[dep]) {
        pkgJson[section][dep] = `file:${tarballs[dep]}`;
      } else if (String(spec).startsWith("workspace:")) {
        throw new Error(`Unresolved workspace dep ${dep} in clean-room template`);
      }
    }
  }
  if (includeCheck) {
    pkgJson.devDependencies = pkgJson.devDependencies ?? {};
    pkgJson.devDependencies["@tabula-ui/check"] = `file:${tarballs["@tabula-ui/check"]}`;
  }
  // Pin npm overrides so transitive @tabula-ui/tokens inside @tabula-ui/react and @tabula-ui/check
  // resolves to the exact local packed tarball instead of hitting the npm registry.
  pkgJson.overrides = {
    ...(pkgJson.overrides ?? {}),
    "@tabula-ui/tokens": `file:${tarballs["@tabula-ui/tokens"]}`,
    "@tabula-ui/react": `file:${tarballs["@tabula-ui/react"]}`,
    "@tabula-ui/check": `file:${tarballs["@tabula-ui/check"]}`,
  };
  return pkgJson;
}

function verifyVanillaSidecarTokens(appDir) {
  const html = fs.readFileSync(path.join(appDir, "index.html"), "utf8");
  const cssPath = path.join(appDir, "node_modules/@tabula-ui/tokens/dist/sidecar/gv-tokens.css");
  if (!fs.existsSync(cssPath)) {
    throw new Error(`Missing packed sidecar CSS at ${cssPath}`);
  }
  const css = fs.readFileSync(cssPath, "utf8");
  if (!/sha256:[0-9a-f]{64}/i.test(css)) {
    throw new Error("Expected sha256 verification header in packed gv-tokens.css");
  }
  const usedVars = [...html.matchAll(/var\((--gv-[a-z0-9-]+)\)/g)].map((m) => m[1]);
  const missingVars = [...new Set(usedVars)].filter((v) => !css.includes(`${v}:`));
  if (missingVars.length > 0) {
    throw new Error(`vanilla-sidecar references undefined --gv-* tokens: ${missingVars.join(", ")}`);
  }
  return { checkedVars: new Set(usedVars).size };
}

function createTailwindConsumerApp(appDir, tarballs) {
  fs.mkdirSync(path.join(appDir, "src"), { recursive: true });
  const pkgJson = rewriteTarballDeps(
    {
      name: "cleanroom-vite-react-tailwind",
      private: true,
      version: "0.0.0",
      type: "module",
      scripts: {
        typecheck: "tsc --noEmit",
        build: "vite build",
      },
      dependencies: {
        "@tabula-ui/react": "^1.0.0",
        "@tabula-ui/tokens": "^1.0.0",
        mermaid: "^12.4.1",
        react: "^19.1.0",
        "react-dom": "^19.1.0",
        recharts: "^3.1.0",
      },
      devDependencies: {
        "@tailwindcss/vite": "^4.1.0",
        "@types/react": "^19.1.0",
        "@types/react-dom": "^19.1.0",
        "@vitejs/plugin-react": "^4.5.0",
        tailwindcss: "^4.1.0",
        typescript: "^5.8.0",
        vite: "^6.3.0",
      },
    },
    tarballs,
    { includeCheck: true }
  );
  fs.writeFileSync(path.join(appDir, "package.json"), JSON.stringify(pkgJson, null, 2) + "\n");
  fs.writeFileSync(
    path.join(appDir, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          module: "ESNext",
          moduleResolution: "bundler",
          jsx: "react-jsx",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ["src"],
      },
      null,
      2
    ) + "\n"
  );
  fs.writeFileSync(
    path.join(appDir, "vite.config.ts"),
    [
      'import { defineConfig } from "vite";',
      'import react from "@vitejs/plugin-react";',
      'import tailwindcss from "@tailwindcss/vite";',
      "",
      "export default defineConfig({",
      "  plugins: [react(), tailwindcss()],",
      "});",
      "",
    ].join("\n")
  );
  fs.writeFileSync(
    path.join(appDir, "index.html"),
    [
      "<!doctype html>",
      '<html lang="en" data-theme="washi">',
      "  <head>",
      '    <meta charset="UTF-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      "    <title>Clean-Room Tailwind Consumer</title>",
      "  </head>",
      "  <body>",
      '    <div id="root"></div>',
      '    <script type="module" src="/src/main.tsx"></script>',
      "  </body>",
      "</html>",
      "",
    ].join("\n")
  );
  fs.writeFileSync(
    path.join(appDir, "src/index.css"),
    [
      '@import "tailwindcss";',
      '@import "@tabula-ui/tokens/tokens.css";',
      '@import "@tabula-ui/react/tailwind.css";',
      "",
    ].join("\n")
  );
  fs.writeFileSync(
    path.join(appDir, "src/main.tsx"),
    [
      'import "./index.css";',
      'import { StrictMode } from "react";',
      'import { createRoot } from "react-dom/client";',
      'import { App } from "./App";',
      "",
      'createRoot(document.getElementById("root")!).render(',
      "  <StrictMode>",
      "    <App />",
      "  </StrictMode>",
      ");",
      "",
    ].join("\n")
  );
  fs.writeFileSync(
    path.join(appDir, "src/App.tsx"),
    [
      'import { useState } from "react";',
      "import {",
      "  TabulaProvider,",
      "  AppShell,",
      "  PageHeader,",
      "  SettingsSection,",
      "  FormField,",
      "  Input,",
      "  Button,",
      "  DatePicker,",
      "  MultiSelect,",
      "  EmptyState,",
      '} from "@tabula-ui/react";',
      'import { MarkdownView, AIImage } from "@tabula-ui/react/ai";',
      'import { ChartContainer } from "@tabula-ui/react/charts";',
      'import { MermaidDiagram } from "@tabula-ui/react/mermaid";',
      'import { AudioPlayer } from "@tabula-ui/react/media";',
      'import { DisplayProfileStudio } from "@tabula-ui/react/studio";',
      "",
      "export function App() {",
      '  const [name, setName] = useState("Tabula Workspace");',
      '  const [date, setDate] = useState<string | null>(null);',
      '  const [tags, setTags] = useState<string[]>(["design"]);',
      "  void ChartContainer; void MermaidDiagram; void AudioPlayer; void DisplayProfileStudio; void AIImage;",
      "",
      "  return (",
      '    <TabulaProvider theme="washi">',
      '      <AppShell sidebar={<div className="bg-surface-subtle p-4 text-sm text-muted-foreground">Navigation</div>}>',
      '        <div className="mx-auto flex max-w-3xl flex-col gap-6 p-6">',
      '          <PageHeader title="Clean-Room Tailwind Consumer" description="Verifies Tailwind v4 + @tabula-ui/react/tailwind.css" />',
      '          <SettingsSection title="Workspace" description="Universal primitives with zero raw controls">',
      '            <FormField label="Workspace Name" required>',
      "              <Input value={name} onChange={(e) => setName(e.target.value)} />",
      "            </FormField>",
      '            <FormField label="Target Date">',
      '              <DatePicker value={date} onValueChange={setDate} />',
      "            </FormField>",
      '            <FormField label="Tags">',
      "              <MultiSelect",
      "                options={[",
      '                  { value: "design", label: "Design" },',
      '                  { value: "tokens", label: "Tokens" },',
      "                ]}",
      "                value={tags}",
      "                onValueChange={setTags}",
      "              />",
      "            </FormField>",
      '            <div className="flex gap-2">',
      '              <Button variant="default">Save Changes</Button>',
      '              <Button variant="outline">Reset</Button>',
      "            </div>",
      "          </SettingsSection>",
      '          <MarkdownView source="Verified **Tabula** clean-room consumer." />',
      '          <EmptyState title="No alerts" description="Everything is healthy." />',
      "        </div>",
      "      </AppShell>",
      "    </TabulaProvider>",
      "  );",
      "}",
      "",
    ].join("\n")
  );
}

function assertTemplateHasNoWorkspaceDeps(templateRelPath) {
  const pkgPath = path.join(ROOT, templateRelPath, "package.json");
  const raw = fs.readFileSync(pkgPath, "utf8");
  if (raw.includes("workspace:")) {
    throw new Error(`Starter template ${templateRelPath}/package.json still contains "workspace:" protocol`);
  }
}

function createOptionalPeersAbsentApp(appDir, tarballs) {
  fs.mkdirSync(path.join(appDir, "src"), { recursive: true });
  const pkgJson = rewriteTarballDeps(
    {
      name: "cleanroom-optional-peers-absent",
      private: true,
      version: "0.0.0",
      type: "module",
      scripts: {
        typecheck: "tsc --noEmit",
        "build:ai": "vite build --config vite.ai.config.ts",
        "build:gallery": "vite build --config vite.gallery.config.ts",
      },
      dependencies: {
        "@tabula-ui/react": "^1.0.0",
        "@tabula-ui/tokens": "^1.0.0",
        react: "^19.1.0",
        "react-dom": "^19.1.0",
      },
      devDependencies: {
        "@types/react": "^19.1.0",
        "@types/react-dom": "^19.1.0",
        "@vitejs/plugin-react": "^4.5.0",
        typescript: "^5.8.0",
        vite: "^6.3.0",
      },
    },
    tarballs
  );
  fs.writeFileSync(path.join(appDir, "package.json"), JSON.stringify(pkgJson, null, 2) + "\n");
  fs.writeFileSync(
    path.join(appDir, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          module: "ESNext",
          moduleResolution: "bundler",
          jsx: "react-jsx",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ["src"],
      },
      null,
      2
    ) + "\n"
  );
  const makeHtml = (entry) =>
    [
      "<!doctype html>",
      '<html lang="en" data-theme="washi">',
      "  <head><meta charset=\"UTF-8\" /><title>Optional Peers Probe</title></head>",
      `  <body><div id="root"></div><script type="module" src="${entry}"></script></body>`,
      "</html>",
      "",
    ].join("\n");
  fs.writeFileSync(path.join(appDir, "ai.html"), makeHtml("/src/ai-probe.tsx"));
  fs.writeFileSync(path.join(appDir, "gallery.html"), makeHtml("/src/gallery-probe.tsx"));

  const makeViteConfig = (htmlFile, outDir) =>
    [
      'import { defineConfig } from "vite";',
      'import react from "@vitejs/plugin-react";',
      "",
      "export default defineConfig({",
      "  plugins: [react()],",
      "  build: {",
      `    outDir: "${outDir}",`,
      "    rollupOptions: {",
      `      input: "${htmlFile}",`,
      "    },",
      "  },",
      "});",
      "",
    ].join("\n");
  fs.writeFileSync(path.join(appDir, "vite.ai.config.ts"), makeViteConfig("ai.html", "dist-ai"));
  fs.writeFileSync(
    path.join(appDir, "vite.gallery.config.ts"),
    makeViteConfig("gallery.html", "dist-gallery")
  );

  // Probe A: @tabula-ui/react/ai MUST bundle with 0 errors without `mermaid` installed
  fs.writeFileSync(
    path.join(appDir, "src/ai-probe.tsx"),
    [
      'import "@tabula-ui/tokens/tokens.css";',
      'import "@tabula-ui/react/styles.css";',
      'import { createRoot } from "react-dom/client";',
      'import { TabulaProvider } from "@tabula-ui/react";',
      'import { MarkdownView, CodeBlock } from "@tabula-ui/react/ai";',
      "",
      'createRoot(document.getElementById("root")!).render(',
      '  <TabulaProvider theme="washi">',
      '    <MarkdownView source={"```mermaid\\ngraph TD; A-->B;\\n```"} />',
      '    <CodeBlock language="ts" code="export const ok = true;" />',
      "  </TabulaProvider>",
      ");",
      "",
    ].join("\n")
  );

  // Probe B: @tabula-ui/react/gallery MUST bundle with 0 errors without `recharts` installed
  fs.writeFileSync(
    path.join(appDir, "src/gallery-probe.tsx"),
    [
      'import "@tabula-ui/tokens/tokens.css";',
      'import "@tabula-ui/react/styles.css";',
      'import { createRoot } from "react-dom/client";',
      'import { TabulaProvider } from "@tabula-ui/react";',
      'import { UiGalleryPage } from "@tabula-ui/react/gallery";',
      "",
      'createRoot(document.getElementById("root")!).render(',
      '  <TabulaProvider theme="washi">',
      "    <UiGalleryPage />",
      "  </TabulaProvider>",
      ");",
      "",
    ].join("\n")
  );
}

function main() {
  assertLeakScannerSelfTest();
  assertTemplateHasNoWorkspaceDeps("templates/vite-react");
  assertTemplateHasNoWorkspaceDeps("templates/vanilla-sidecar");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tabula-cleanroom-"));
  const packDir = path.join(tmpDir, "tarballs");
  fs.mkdirSync(packDir, { recursive: true });

  console.log(`[cleanroom] Temp workspace: ${tmpDir}`);

  try {
    // 1. Pack all three public packages
    const packed = [
      packPackage("packages/tokens", packDir),
      packPackage("packages/react", packDir),
      packPackage("packages/check", packDir),
    ];
    const tarballs = Object.fromEntries(packed.map((p) => [p.name, p.tgzPath]));

    for (const p of packed) {
      const info = inspectTarball(p.tgzPath, tmpDir);
      console.log(
        `[cleanroom] Packed & verified ${info.name}@${info.version} (${info.fileCount} files, 0 leaks)`
      );
    }

    // 2. App 1: templates/vite-react (zero-Tailwind precompiled @tabula-ui/react/styles.css)
    const precompiledDir = path.join(tmpDir, "vite-react-precompiled");
    copyDir(path.join(ROOT, "templates/vite-react"), precompiledDir);
    const precompiledPkgPath = path.join(precompiledDir, "package.json");
    const precompiledPkg = rewriteTarballDeps(
      JSON.parse(fs.readFileSync(precompiledPkgPath, "utf8")),
      tarballs,
      { includeCheck: true }
    );
    fs.writeFileSync(precompiledPkgPath, JSON.stringify(precompiledPkg, null, 2) + "\n");

    console.log("[cleanroom] App 1 (vite-react precompiled styles.css): installing...");
    run("npm", ["install", "--no-audit", "--no-fund"], precompiledDir);
    run("npm", ["run", "typecheck"], precompiledDir);
    // Strict declaration check (skipLibCheck: false) across ALL 9 public @tabula-ui/react subpaths + @tabula-ui/tokens
    fs.writeFileSync(
      path.join(precompiledDir, "src/__strict-dts-probe.ts"),
      [
        'import type { ButtonProps, TabulaProviderProps } from "@tabula-ui/react";',
        'import type { MarkdownViewProps, ContextUsageProps } from "@tabula-ui/react/ai";',
        'import type { ChartConfig } from "@tabula-ui/react/charts";',
        'import type { MermaidDiagramProps } from "@tabula-ui/react/mermaid";',
        'import type { AudioPlayerProps, VideoPlayerProps } from "@tabula-ui/react/media";',
        'import type { DisplayProfileStudioProps } from "@tabula-ui/react/studio";',
        'import type { UiGalleryPageProps } from "@tabula-ui/react/gallery";',
        'import type { ChartsSection } from "@tabula-ui/react/gallery-charts";',
        'import { cn, isSafeLinkHref } from "@tabula-ui/react/lib";',
        'import { contrastRatio } from "@tabula-ui/tokens/contrast-engine";',
        "export type AllSubpathsOk = [ButtonProps, TabulaProviderProps, MarkdownViewProps, ContextUsageProps, ChartConfig, MermaidDiagramProps, AudioPlayerProps, VideoPlayerProps, DisplayProfileStudioProps, UiGalleryPageProps, typeof ChartsSection, typeof cn, typeof isSafeLinkHref, typeof contrastRatio];",
        "",
      ].join("\n")
    );
    fs.writeFileSync(
      path.join(precompiledDir, "tsconfig.strict-dts.json"),
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            jsx: "react-jsx",
            strict: true,
            noEmit: true,
            skipLibCheck: false,
          },
          include: ["src/__strict-dts-probe.ts"],
        },
        null,
        2
      ) + "\n"
    );
    run("npx", ["--no-install", "tsc", "--noEmit", "-p", "tsconfig.strict-dts.json"], precompiledDir);
    fs.rmSync(path.join(precompiledDir, "src/__strict-dts-probe.ts"), { force: true });
    fs.rmSync(path.join(precompiledDir, "tsconfig.strict-dts.json"), { force: true });
    run("npm", ["run", "build"], precompiledDir);
    // Verify native Node ESM import() of ALL 9 entrypoints (zero ERR_IMPORT_ATTRIBUTE_MISSING),
    // verify "use client"; RSC boundary directive on the 8 client entries,
    // AND verify ZERO "use client" directive on RSC-safe dist/lib.js.
    run(
      "node",
      [
        "--input-type=module",
        "-e",
        [
          'import fs from "node:fs";',
          'const entries = ["", "/ai", "/charts", "/mermaid", "/media", "/studio", "/gallery", "/gallery-charts", "/lib"];',
          'for (const sub of entries) {',
          '  const mod = await import("@tabula-ui/react" + sub);',
          '  if (Object.keys(mod).length === 0) throw new Error("Empty ESM entry: " + sub);',
          '}',
          'const clientFiles = ["index.js", "ai.js", "charts.js", "mermaid.js", "media.js", "studio.js", "gallery.js", "gallery-charts.js"];',
          'for (const f of clientFiles) {',
          '  const firstLine = fs.readFileSync("node_modules/@tabula-ui/react/dist/" + f, "utf8").split("\\n")[0].trim();',
          '  if (firstLine !== \'"use client";\' && firstLine !== "\'use client\';") {',
          '    throw new Error("Missing use client directive in dist/" + f + ": " + firstLine);',
          '  }',
          '}',
          'const libSrc = fs.readFileSync("node_modules/@tabula-ui/react/dist/lib.js", "utf8");',
          'if (/^\\s*[\'"]use client[\'"]\\s*;?/m.test(libSrc)) {',
          '  throw new Error("RSC-safe dist/lib.js must NOT contain a use client directive");',
          '}',
          'console.log("ESM+RSC_OK");',
        ].join("\n"),
      ],
      precompiledDir
    );
    const staticOut1 = run(
      "npx",
      ["--no-install", "tabula-check", "static", "--mode", "consumer", "--src", "src"],
      precompiledDir
    );
    console.log(`[cleanroom] App 1 PASS (native ESM 9/9 + 8 client RSC banners + RSC-safe /lib): ${staticOut1.trim().split("\n")[0]}`);

    // 3. App 2: vite-react with Tailwind v4
    const tailwindDir = path.join(tmpDir, "vite-react-tailwind");
    createTailwindConsumerApp(tailwindDir, tarballs);

    console.log("[cleanroom] App 2 (vite-react + Tailwind v4): installing...");
    run("npm", ["install", "--no-audit", "--no-fund"], tailwindDir);
    run("npm", ["run", "typecheck"], tailwindDir);
    run("npm", ["run", "build"], tailwindDir);
    const staticOut2 = run(
      "npx",
      ["--no-install", "tabula-check", "static", "--mode", "consumer", "--src", "src"],
      tailwindDir
    );
    console.log(`[cleanroom] App 2 PASS: ${staticOut2.trim().split("\n")[0]}`);

    // 4. App 3: templates/vanilla-sidecar
    const sidecarDir = path.join(tmpDir, "vanilla-sidecar");
    copyDir(path.join(ROOT, "templates/vanilla-sidecar"), sidecarDir);
    const sidecarPkgPath = path.join(sidecarDir, "package.json");
    const sidecarPkg = rewriteTarballDeps(
      JSON.parse(fs.readFileSync(sidecarPkgPath, "utf8")),
      tarballs
    );
    fs.writeFileSync(sidecarPkgPath, JSON.stringify(sidecarPkg, null, 2) + "\n");

    console.log("[cleanroom] App 3 (vanilla-sidecar): installing...");
    run("npm", ["install", "--no-audit", "--no-fund"], sidecarDir);
    const sidecarInfo = verifyVanillaSidecarTokens(sidecarDir);
    console.log(
      `[cleanroom] App 3 PASS: gv-tokens.css verified (${sidecarInfo.checkedVars} --gv-* tokens resolved)`
    );

    // 5. App 4: Optional peers absent (@tabula-ui/react/ai without mermaid + @tabula-ui/react/gallery without recharts)
    const noOptionalPeersDir = path.join(tmpDir, "optional-peers-absent");
    createOptionalPeersAbsentApp(noOptionalPeersDir, tarballs);

    console.log("[cleanroom] App 4 (optional peers absent: zero mermaid / zero recharts): installing...");
    run("npm", ["install", "--no-audit", "--no-fund"], noOptionalPeersDir);
    if (fs.existsSync(path.join(noOptionalPeersDir, "node_modules/mermaid"))) {
      throw new Error("App 4 expected mermaid to be absent from node_modules");
    }
    if (fs.existsSync(path.join(noOptionalPeersDir, "node_modules/recharts"))) {
      throw new Error("App 4 expected recharts to be absent from node_modules");
    }
    run("npm", ["run", "typecheck"], noOptionalPeersDir);
    // Strict declaration check (skipLibCheck: false) across all 6 peer-free subpaths without mermaid/recharts
    fs.writeFileSync(
      path.join(noOptionalPeersDir, "src/__peer-free-dts-probe.ts"),
      [
        'import type { ButtonProps, TabulaProviderProps } from "@tabula-ui/react";',
        'import type { MarkdownViewProps, ContextUsageProps } from "@tabula-ui/react/ai";',
        'import type { AudioPlayerProps, VideoPlayerProps } from "@tabula-ui/react/media";',
        'import type { DisplayProfileStudioProps } from "@tabula-ui/react/studio";',
        'import type { UiGalleryPageProps } from "@tabula-ui/react/gallery";',
        'import { cn, isSafeLinkHref } from "@tabula-ui/react/lib";',
        'import { contrastRatio } from "@tabula-ui/tokens/contrast-engine";',
        "export type PeerFreeSubpathsOk = [ButtonProps, TabulaProviderProps, MarkdownViewProps, ContextUsageProps, AudioPlayerProps, VideoPlayerProps, DisplayProfileStudioProps, UiGalleryPageProps, typeof cn, typeof isSafeLinkHref, typeof contrastRatio];",
        "",
      ].join("\n")
    );
    fs.writeFileSync(
      path.join(noOptionalPeersDir, "tsconfig.strict-dts.json"),
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2022",
            lib: ["ES2022", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            jsx: "react-jsx",
            strict: true,
            noEmit: true,
            skipLibCheck: false,
          },
          include: ["src/__peer-free-dts-probe.ts"],
        },
        null,
        2
      ) + "\n"
    );
    run("npx", ["--no-install", "tsc", "--noEmit", "-p", "tsconfig.strict-dts.json"], noOptionalPeersDir);
    run("npm", ["run", "build:ai"], noOptionalPeersDir);
    run("npm", ["run", "build:gallery"], noOptionalPeersDir);
    console.log(
      "[cleanroom] App 4 PASS: @tabula-ui/react/ai bundled without mermaid AND @tabula-ui/react/gallery bundled without recharts"
    );

    console.log("[cleanroom] ALL 4 CLEAN-ROOM CONSUMER VERIFICATIONS PASSED!");
  } finally {
    if (process.env.KEEP_CLEANROOM !== "1") {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } else {
      console.log(`[cleanroom] Preserved temp workspace: ${tmpDir}`);
    }
  }
}

main();
