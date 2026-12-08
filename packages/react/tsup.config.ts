import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "tsup";

const CLIENT_ENTRIES = [
  "index.js",
  "ai.js",
  "charts.js",
  "mermaid.js",
  "media.js",
  "studio.js",
  "gallery.js",
  "gallery-charts.js",
];

export default defineConfig({
  entry: {
    index: "src/index.ts",
    ai: "src/ai.ts",
    charts: "src/charts.ts",
    mermaid: "src/mermaid.ts",
    media: "src/media.ts",
    studio: "src/studio.ts",
    gallery: "src/gallery/index.ts",
    "gallery-charts": "src/gallery-charts.ts",
    lib: "src/lib.ts",
  },
  format: ["esm"],
  dts: {
    compilerOptions: {
      composite: false,
      incremental: false,
      noEmit: false,
      allowImportingTsExtensions: true,
      emitDeclarationOnly: true,
    },
  },
  splitting: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: "es2022",
  external: [
    "react",
    "react-dom",
    "react/jsx-runtime",
    "mermaid",
    "recharts",
    /^@radix-ui\//,
    "lucide-react",
    "clsx",
    "tailwind-merge",
    "class-variance-authority",
    "@tabula-ui/tokens/contrast-engine",
  ],
  noExternal: [
    "@tabula-ui/tokens/contrast-pairs.json",
    "@tabula-ui/tokens/palettes.json",
    "@tabula-ui/tokens/display-profile.schema.json",
  ],
  esbuildOptions(options) {
    options.jsx = "automatic";
  },
  async onSuccess() {
    const distDir = path.resolve("dist");
    for (const file of CLIENT_ENTRIES) {
      const fullPath = path.join(distDir, file);
      if (!fs.existsSync(fullPath)) continue;
      const content = fs.readFileSync(fullPath, "utf8");
      if (!content.startsWith('"use client";')) {
        fs.writeFileSync(fullPath, `"use client";\n${content}`, "utf8");
      }
    }
  },
});
