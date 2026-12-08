# Tabula UI

A contract-first, WCAG 2.2 AA 10-mode design system, React 19 component kit, and automated static + Playwright DOM verifier built for humans and AI coding agents.

## Packages

| Package | Role |
|---|---|
| [`@tabula-ui/tokens`](./packages/tokens) | Single-source 10-mode token compiler (`Washi`/`Sumi`, `Nord`, `Dracula`, `Gruvbox`, `Solarized` × Light/Dark), OKLCH contrast engine, calibrated CJK virtual fonts (`Tabula Sans/Serif/Mono`), and zero-drift Web, Sidecar (`--gv-*`), Swift, Kotlin, and WinUI outputs. |
| [`@tabula-ui/react`](./packages/react) | `TabulaProvider`, 5 Application Shells, 54 upgraded primitives + 6 universal primitives (`DatePicker`/`DateRangePicker`, `MultiSelect`, `FileDropzone`, `Stepper`, `Breadcrumb`, `Pagination`), 38 AI/agentic elements, Display Profile Studio, and precompiled `@tabula-ui/react/styles.css`. |
| [`@tabula-ui/check`](./packages/check) | Structural TypeScript/JSX + PostCSS AST static contract gate (`tabula-check static`) and Playwright live DOM contrast, `axe-core` WCAG 2.2 AA, keyboard, touch, and 200% zoom harness (`tabula-check dom`). |

## 3-Line Quick Start

```tsx
import "@tabula-ui/react/styles.css";
import { TabulaProvider, AppShell, PageHeader, Button } from "@tabula-ui/react";

export function App() {
  return (
    <TabulaProvider theme="washi">
      <AppShell header={<strong>Tabula App</strong>}>
        <PageHeader title="Hello Tabula" actions={<Button variant="primary">Launch</Button>} />
      </AppShell>
    </TabulaProvider>
  );
}
```

## Sub-Path Entrypoints (`@tabula-ui/react`)

Keep your root bundle lean — heavy optional modules live behind dedicated sub-paths (root `.` contains **0 bytes** of Mermaid, Recharts, or Studio):

| Sub-path | Contents | Optional Peer |
|---|---|---|
| `@tabula-ui/react` | `TabulaProvider`, 5 Shells, 60 UI primitives, `DataTable`, `Dropdown`, `ErrorBoundary` | `react`, `react-dom` |
| `@tabula-ui/react/ai` | 38 AI elements (`Conversation`, `Message`, `FlagshipComposer`, `ApprovalCard`, `MarkdownView`, `MarkdownEditor`, `CodeBlock`, `Terminal`, `TerminalInk`) | — |
| `@tabula-ui/react/charts` | `ChartContainer`, `ChartTooltip`, `ChartLegend` | `recharts` |
| `@tabula-ui/react/mermaid` | `MermaidDiagram` (directive-stripped, DOMParser SVG allow-list, 4 MB LRU cache) | `mermaid` |
| `@tabula-ui/react/media` | `AudioPlayer`, `VideoPlayer`, `WorkflowCanvas` | — |
| `@tabula-ui/react/studio` | `DisplayProfileStudio` + OKLCH contrast remediation helpers | — |
| `@tabula-ui/react/gallery` | Interactive `<UiGalleryPage />` showcase | — |
| `@tabula-ui/react/gallery-charts` | Interactive chart & diagram gallery showcase section | `recharts`, `mermaid` |
| `@tabula-ui/react/lib` | RSC-safe utility helpers (`cn`, sanitization, theme helpers) | — |
| `@tabula-ui/react/styles.css` | Precompiled Tailwind v4 + 10-mode tokens + `@layer components` CSS | — |

## 5 Paired Themes (10 Canonical Modes)

Set `theme` on `<TabulaProvider>` or `data-theme` on any DOM subtree (all portals automatically mount inside the nearest `[data-theme]` / `[data-tabula-scope]` ancestor):

- **Washi & Sumi** (default): `washi` (light) / `sumi` (dark)
- **Nord**: `nord-light` / `nord-dark`
- **Dracula**: `dracula-light` / `dracula-dark`
- **Gruvbox**: `gruvbox-light` / `gruvbox-dark`
- **Solarized**: `solarized-light` / `solarized-dark`

## Verification

```bash
pnpm compile:tokens
pnpm build
pnpm typecheck
pnpm test
node scripts/verify-cleanroom.mjs
```

## Machine-Readable Agent Docs

- [`llms.txt`](./llms.txt) — concise package, entrypoint, and contract index for AI agents
- [`SKILL.md`](./SKILL.md) — first-pass implementation rules for coding agents
- [`components.manifest.json`](./components.manifest.json) — generated JSON manifest of all exported components, sub-paths, `data-slot`s, and props
- [`templates/vite-react`](./templates/vite-react) & [`templates/vanilla-sidecar`](./templates/vanilla-sidecar) — runnable starter apps
