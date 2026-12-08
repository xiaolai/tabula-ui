# @tabula-ui/react

WCAG 2.2 AA 10-mode React 19 component kit, application shells, AI elements, and precompiled styles for Tabula UI.

## Subpath Entrypoints

| Subpath | Directive | Optional Peers | Purpose |
|---|---|---|---|
| `@tabula-ui/react` | `"use client"` | None | Core UI primitives, 5 application shells, `TabulaProvider`, form controls |
| `@tabula-ui/react/lib` | None (RSC-safe) | None | Pure utilities (`cn`, `getTabulaRootAttributes`, `isSafeLinkHref`, `isSafeNavigationHref`, `stripBidiOverrides`, `PAIRED_THEMES`, `detectProseClass`, `shouldIgnoreEnterForIme`) |
| `@tabula-ui/react/ai` | `"use client"` | None | AI elements, `ApprovalCard`, `QuestionCard`, `FlagshipComposer`, `MarkdownView` (pass `mermaidRenderer` via prop or `TabulaProvider` to enable diagrams) |
| `@tabula-ui/react/charts` | `"use client"` | `recharts` | Token-synced Recharts containers, tooltips, and legends |
| `@tabula-ui/react/mermaid` | `"use client"` | `mermaid` | Hardened `MermaidDiagram` renderer (pre-render resource-node rejection, DOMParser SVG allow-list, scoped `<style>` sanitization, 4 MB byte-capped cache) |
| `@tabula-ui/react/media` | `"use client"` | None | `AudioPlayer` and `VideoPlayer` with keyboard shortcuts & native event sync |
| `@tabula-ui/react/studio` | `"use client"` | None | `DisplayProfileStudio` and local OKLCH contrast remediation |
| `@tabula-ui/react/gallery` | `"use client"` | None | Interactive `UiGalleryPage` (pass `chartsSection={<ChartsSection />}` from `/gallery-charts` when both `recharts` and `mermaid` are installed) |
| `@tabula-ui/react/gallery-charts` | `"use client"` | `recharts`, `mermaid` | Opt-in `ChartsSection` showcase for `UiGalleryPage` |
| `@tabula-ui/react/styles.css` | CSS | None | Precompiled styles (includes `@tabula-ui/tokens/tokens.css`; zero Tailwind required) |
| `@tabula-ui/react/tailwind.css` | CSS | Tailwind v4 | Source CSS for Tailwind v4 apps (automatically imports `@tabula-ui/tokens/tokens.css`, `theme.css`, and `components.css`) |

## Styling Setup

For apps without Tailwind CSS, import the precompiled stylesheet once at your app entry:

```ts
import "@tabula-ui/react/styles.css";
```

For Tailwind CSS v4 apps, import Tailwind and Tabula's Tailwind entry (which pulls in `@tabula-ui/tokens/tokens.css`, `@theme inline` bindings, and Tabula component styles):

```css
@import "tailwindcss";
@import "@tabula-ui/react/tailwind.css";
```

## SSR First-Paint Theme & Direction

Use `getTabulaRootAttributes` from `@tabula-ui/react/lib` (RSC-safe) to seed `<html>` on the server so first paint matches `TabulaProvider` before hydration:

```tsx
import { getTabulaRootAttributes } from "@tabula-ui/react/lib";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" {...getTabulaRootAttributes({ theme: "nord-dark", dir: "rtl" })}>
      <body>{children}</body>
    </html>
  );
}
```

## Opt-In Mermaid & Gallery Charts

```tsx
import { TabulaProvider } from "@tabula-ui/react";
import { MermaidDiagram } from "@tabula-ui/react/mermaid";
import { UiGalleryPage } from "@tabula-ui/react/gallery";
import { ChartsSection } from "@tabula-ui/react/gallery-charts";

export function Showcase() {
  return (
    <TabulaProvider theme="washi" mermaidRenderer={MermaidDiagram}>
      <UiGalleryPage chartsSection={<ChartsSection />} />
    </TabulaProvider>
  );
}
```
