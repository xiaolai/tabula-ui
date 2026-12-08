# `@tabula-ui/check`

Static AST/CSS contract verifier and Playwright live DOM, WCAG 2.2 AA contrast, `axe-core`, keyboard focus, coarse touch target, and reflow harness for Tabula UI.

## Installation & Prerequisites

```bash
# Static checks only
pnpm add -D @tabula-ui/check

# Live DOM checks (requires optional peer `playwright` + Chromium binary)
pnpm add -D @tabula-ui/check playwright
npx playwright install chromium

# npm equivalent
npm i -D @tabula-ui/check playwright && npx playwright install chromium
```

## Usage

```bash
# Static AST + CSS contract verification
npx tabula-check static --mode consumer --src src

# Live DOM verification across all 10 themes + desktop/mobile/320px/200% zoom
npx tabula-check dom --url http://127.0.0.1:4173 --all-themes --zoom 200

# Run both static + DOM checks
npx tabula-check all --mode consumer --src src --url http://127.0.0.1:4173 --all-themes
```

## Programmatic Exports

- `@tabula-ui/check` — unified exports (`runStaticCheck`, `runDomCheck`, `parseCssColor`, evaluators)
- `@tabula-ui/check/static` — TypeScript + PostCSS static contract verifier
- `@tabula-ui/check/dom` — Playwright live DOM harness & pure evaluators
- `@tabula-ui/check/color-parser` — CSS Color 4/5 parser (`rgb`, `hsl`, `color(srgb|display-p3)`, `oklch`, nested `color-mix`)

## License

MIT
