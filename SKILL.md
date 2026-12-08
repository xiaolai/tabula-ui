---
name: tabula-ui
description: Build WCAG 2.2 AA 10-mode React 19 and vanilla HTML interfaces with @tabula-ui/tokens, @tabula-ui/react, and @tabula-ui/check on the first pass.
---

# Tabula UI Agent Skill

Use this skill whenever creating or modifying any web UI powered by `@tabula-ui/tokens` and `@tabula-ui/react`.

## 1. Setup & Imports

### React 19 + Vite (Zero-Tailwind or Tailwind v4)
```tsx
import "@tabula-ui/react/styles.css";
import {
  TabulaProvider,
  AppShell,
  PageHeader,
  SettingsSection,
  FormField,
  Input,
  Button,
} from "@tabula-ui/react";
```
- Import heavy modules ONLY from their sub-paths:
  - AI / Markdown: `@tabula-ui/react/ai`
  - Charts (requires `recharts`): `@tabula-ui/react/charts`
  - Mermaid (requires `mermaid`): `@tabula-ui/react/mermaid`
  - Media players & canvas: `@tabula-ui/react/media`
  - Display Profile Studio: `@tabula-ui/react/studio`
  - Interactive Showcase: `@tabula-ui/react/gallery` (charts demo opt-in via `@tabula-ui/react/gallery-charts`, which requires `recharts` and `mermaid`)
  - RSC-safe pure helpers (no `"use client"`, no React runtime): `@tabula-ui/react/lib`
- For zero-bundler vanilla HTML / sidecars, load `@tabula-ui/tokens/gv-tokens.css` and style strictly with `--gv-*` custom properties.

## 2. Design & Security Invariants (Enforcement Scope Labeled per Rule)

1. **Zero Raw HTML Controls** *(Enforced: `tabula-check static` + `tabula-check dom` runtime `data-slot`)*: Never write raw `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>`, `<dialog>`, `<progress>`, `<details>`, or raw interactive ARIA roles (`button`, `switch`, `checkbox`, `radio`, `tab`, `slider`, `combobox`, `menuitem`, `option`) in consumer pages. Always compose `@tabula-ui/react` primitives.
2. **Form Accessibility (`FormFieldContext`)** *(Enforced: `tabula-check dom` axe-core WCAG 2.2 AA accessible-name checks; `<FormField>` wrapper composition is a guideline)*: Wrap form controls (`Input`, `Textarea`, `Select`, `Combobox`, `DatePicker`, `DateRangePicker`, `MultiSelect`, `FileDropzone`, `Switch`, `Checkbox`, `RadioGroup`, `Slider`) in `<FormField label="..." hint="..." error="...">`. `FormField` automatically provides `id`, `labelId`, `describedBy`, `invalid`, and `required` to controls (including `Slider` thumbs via `aria-labelledby`). Do not duplicate `aria-label` when `<FormField>` already labels the control.
3. **WCAG 2.2 AA Seamless `2px` Zero-Gap Focus Blooms** *(Enforced: `tabula-check static` + `tabula-check dom` focus-bloom geometry & `>= 3.0:1` contrast)*: Never add `outline-offset-*`, `ring-offset-*`, `ring-ring`, `outline-ring`, or inline `outlineOffset`. Focus visuals are handled automatically by `@layer components` in `@tabula-ui/react/styles.css` using a seamless `2px` outer bloom (`--focus-bloom-{accent,destructive,neutral}`, `>= 3.0:1` against all 4 host surfaces in all 10 modes, zero exterior cut-out gap ring), paired with a subtle luminous `1px` inset specular rim (`>= 3.0:1`) on solid filled controls, plus `@media (forced-colors: active)` fallback.
4. **100% Logical RTL Layout & Radix Direction** *(Enforced: `tabula-check static` for physical utilities/CSS/inline styles; `dir` propagation is runtime via `TabulaProvider`)*: `<TabulaProvider dir="rtl" | "ltr">` wraps children in Radix `DirectionProvider` (and auto-tracks `document.documentElement.dir` when `dir` is omitted) so Tabs, Sliders, RadioGroups, and submenus mirror automatically. Use `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `border-s`, `border-e`, `text-start`, `text-end`, `rounded-s-*`, `rounded-e-*`, and `rtl:rotate-180` on directional icons. Never use `ml-`/`mr-`/`pl-`/`pr-`/`left-`/`right-`/`text-left`/`text-right`/`rounded-l-`/`rounded-r-`.
5. **Scoped Theme Portals** *(Enforced: `tabula-check dom` canonical 10-mode palette signature & nested `data-theme` override guard; portal scoping is runtime via `TabulaProvider`)*: Wrap nested theme previews in `<div data-theme="nord-dark">...</div>` or `data-tabula-scope`. Every Tabula overlay (`Popover`, `Select`, `DropdownMenu`, `ContextMenu`, `Tooltip`, `Dialog`, `Sheet`, `ConfirmDialog`, `CommandPalette` — including direct `<DialogPortal>`, `<SheetPortal>`, `<DropdownMenuPortal>`, and `<ContextMenuPortal>` usage) automatically portals inside the nearest theme scope.
6. **i18n Overrides** *(Guideline — verified by consumer tests/review)*: Never hardcode English strings when building localized apps — override `messages` on `<TabulaProvider messages={{ ... }}>`.
7. **Security Hygiene** *(Enforced: `tabula-check static` bans `dangerouslySetInnerHTML`; untrusted Markdown/Mermaid sanitization is enforced at runtime by `MarkdownView` and `MermaidDiagram`)*: Use `MarkdownView` (`@tabula-ui/react/ai`) for untrusted Markdown (linear-time O(n) parser, 100 KB cap, browser link-policy filtering blocking `javascript:`/`data:`/private-host URLs) and `MermaidDiagram` (`@tabula-ui/react/mermaid`) for untrusted diagrams (pre-render directive/resource-node stripping + DOMParser React SVG allow-list, zero `dangerouslySetInnerHTML`). Never inject raw HTML.
8. **Touch Targets** *(Enforced: `tabula-check dom` coarse-pointer `>= 44×44px` size & cross-parent overlap checks)*: Keep coarse-pointer controls spaced with `gap-2` (`tb-touch-row` / `data-slot="toolbar"`) so `>= 44×44px` touch boxes never overlap.

## 3. Application Shell Composition

Start every page with one of the 4 canonical shells from `@tabula-ui/react`:
- Full workspace: `<AppShell header={...} sidebar={...} inspector={...}><PageHeader ... />...</AppShell>`
- Master/detail or editor/preview: `<SplitShell ratio="1:2" primary={...} secondary={...} />`
- Login / onboarding: `<AuthShell brand={...} title={...} description={...}>...</AuthShell>`
- Preferences / configuration: `<SettingsSection title={...} description={...} footer={...}>...</SettingsSection>`

## 4. Mandatory Verification Gate

Before finishing any UI change, run:
```bash
npx tabula-check static --mode consumer --src src
npx tabula-check dom --url http://127.0.0.1:4173 --all-themes --zoom 200
```
Fix every violation until `violations=0` across all 10 themes, `axe-core` AA = 0, and 0 horizontal overflow at `375px` and `200%` zoom.
