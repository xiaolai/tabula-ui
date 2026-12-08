import * as React from "react";
import { Code2, Eye, Maximize2, Pencil } from "lucide-react";
import { stripBidiOverrides } from "../lib/sanitize.ts";
import { isDocumentDark } from "../lib/theme.ts";
import { useTabulaMessages } from "../provider/TabulaProvider.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog.tsx";
import { IconButton } from "./ui/icon-button.tsx";
import { Surface } from "./ui/surface.tsx";

export const MERMAID_SOURCE_LIMIT = 50_000;
export const MERMAID_OUTPUT_LIMIT = 1_000_000;
export const MAX_MERMAID_FALLBACK_PREVIEW_CHARS = 8_000;
/** Hard 4 MB total-byte LRU cache cap (P1-13). */
export const MERMAID_CACHE_MAX_BYTES = 4 * 1024 * 1024;

export type MermaidLook = "classic" | "handDrawn";

const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;
const SAFE_SHORT_OR_LONG_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SAFE_RGB_RE =
  /^rgba?\(\s*\d{1,3}(?:\.\d+)?%?(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%?(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%?(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}(?:\.\d+)?%))?\s*\)$/i;
const SAFE_HSL_RE =
  /^hsla?\(\s*-?\d+(?:\.\d+)?(?:deg|rad|grad|turn)?(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}(?:\.\d+)?%))?\s*\)$/i;
const SAFE_LOCAL_URL_RE = /^url\(#([-_a-zA-Z0-9]+)\)$/;
const FORBIDDEN_XML_DECL_RE = /<!\s*(?:doctype|entity)\b/i;

const FRONTMATTER_FENCE_RE = /^\s*---[ \t]*\r?\n[\s\S]*?\r?\n[ \t]*---[ \t]*(?:\r?\n|$)/;
const LEADING_UNCLOSED_FENCE_RE = /^\s*---[ \t]*(?:\r?\n|$)/;

/**
 * Wave J P0-1 & Wave K P1-1: Detects Mermaid resource/image node constructs that can trigger
 * outbound browser network/Image loads during `mermaid.render()` BEFORE Tabula's SVG allow-list runs:
 * - Inside ANY `@{ ... }` flowchart v2 / Mermaid 12.x node metadata block (nested or unclosed):
 *   - Any backslash `\` (blocks YAML unicode/hex key escapes like `"\u0069mg"`)
 *   - Any external URL or scheme (`https?:`, `data:`, `blob:`, `file:`, `ftp:`, `//`)
 *   - Any quoted or unquoted key matching `img|image|icon|src|href|url|xlink`
 *   - Any `shape` value containing `image` or `icon` (e.g. `image`, `imageSquare`, `roundedImage`)
 * - Raw HTML/SVG resource tags (`<img`, `<image`, `<iframe`, `<object`, `<embed`, `<script`, `<link`, `<audio`, `<video`, `<source`, `<foreignObject`)
 * - Non-fragment CSS `url(...)` references (`url(https://...)`, `url(//...)`, `url(data:...)`, etc.)
 */
const MERMAID_META_EXTERNAL_RE = /(?:https?:|data:|blob:|file:|ftp:|\/\/)/i;
const MERMAID_META_DISALLOWED_KEY_RE =
  /(?:^|[\s,{;])["'`]?(?:img|image|icon|src|href|url|xlink)["'`]?\s*:/i;
const MERMAID_META_DISALLOWED_SHAPE_RE =
  /(?:^|[\s,{;])["'`]?shape["'`]?\s*:\s*["'`]?[a-z0-9_-]*(?:image|icon)/i;
const MERMAID_DISALLOWED_HTML_TAG_RE =
  /<\s*(?:img|image|iframe|object|embed|script|link|audio|video|source|foreignobject)\b/i;
const MERMAID_DISALLOWED_CSS_URL_RE =
  /(?:(?:\burl|-webkit-image-set|\bimage-set|\bcross-fade)\s*\(\s*["']?(?!#)|@import\b)/i;
const MERMAID_STYLE_DIRECTIVE_LINE_RE = /^\s*(?:style|classDef|linkStyle)\b/i;
const MERMAID_STYLE_DISALLOWED_SRC_RE = /\bsrc\s*\(/i;

function extractMermaidNodeMetaBlocks(source: string): string[] {
  const blocks: string[] = [];
  let idx = 0;
  while (idx < source.length) {
    const start = source.indexOf("@{", idx);
    if (start === -1) break;
    let depth = 1;
    let pos = start + 2;
    let quote: string | null = null;
    while (pos < source.length && depth > 0) {
      const ch = source[pos]!;
      if (quote) {
        if (ch === "\\" && pos + 1 < source.length) {
          pos += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
      }
      pos += 1;
    }
    blocks.push(source.slice(start + 2, depth === 0 ? pos - 1 : source.length));
    idx = pos;
  }
  return blocks;
}

export function hasDisallowedMermaidResourceSyntax(source: string): boolean {
  if (!source) return false;
  if (MERMAID_DISALLOWED_HTML_TAG_RE.test(source) || MERMAID_DISALLOWED_CSS_URL_RE.test(source)) {
    return true;
  }
  // Wave M P1-8: Reject CSS backslash escapes (e.g. `u\72l(`) and `src(` inside style/classDef/linkStyle lines
  for (const line of source.split(/\r?\n/)) {
    if (MERMAID_STYLE_DIRECTIVE_LINE_RE.test(line)) {
      if (line.includes("\\") || MERMAID_STYLE_DISALLOWED_SRC_RE.test(line)) {
        return true;
      }
    }
  }
  for (const meta of extractMermaidNodeMetaBlocks(source)) {
    if (
      meta.includes("\\") ||
      MERMAID_META_EXTERNAL_RE.test(meta) ||
      MERMAID_META_DISALLOWED_KEY_RE.test(meta) ||
      MERMAID_META_DISALLOWED_SHAPE_RE.test(meta)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Strips all leading YAML `--- ... ---` frontmatter blocks (including optional leading/trailing
 * horizontal whitespace on opening/closing fences) and all Mermaid `%%{...}%%` directives in a
 * fixed-point loop prior to rendering (P1-13, Wave H P0-1).
 */
export function stripMermaidDirectives(source: string): string {
  let clean = source;
  let prev = "";
  while (clean !== prev) {
    prev = clean;
    clean = clean.replace(FRONTMATTER_FENCE_RE, "");
    clean = clean.replace(/%%\{[\s\S]*?\}%%/g, "");
  }
  return clean.trim();
}

/** Validates a color value strictly against hex or simple rgb/rgba syntax before Mermaid/SVG use. */
export function sanitizeMermaidColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (SAFE_HEX_RE.test(trimmed) || SAFE_RGB_RE.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

const ALLOWED_SVG_TAGS = new Set<string>([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "defs",
  "marker",
  "pattern",
  "clippath",
  "mask",
  "filter",
  "feturbulence",
  "fedisplacementmap",
  "lineargradient",
  "radialgradient",
  "stop",
  "title",
  "desc",
]);

const SAFE_SVG_ID_RE = /^[-_a-zA-Z0-9]+$/;

/**
 * Closed 18-property SVG presentation allowlist (Wave E Decision 1).
 * Zero layout/position/z-index/animation/background/display/var() properties permitted.
 */
const SAFE_SVG_PRESENTATION_PROPS: Readonly<Record<string, keyof React.CSSProperties>> = {
  fill: "fill",
  "fill-opacity": "fillOpacity",
  "fill-rule": "fillRule",
  stroke: "stroke",
  "stroke-width": "strokeWidth",
  "stroke-dasharray": "strokeDasharray",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-opacity": "strokeOpacity",
  opacity: "opacity",
  "font-size": "fontSize",
  "font-weight": "fontWeight",
  "font-style": "fontStyle",
  "text-anchor": "textAnchor",
  "dominant-baseline": "dominantBaseline",
  "letter-spacing": "letterSpacing",
  visibility: "visibility",
  "shape-rendering": "shapeRendering",
};

const SAFE_PAINT_KEYWORDS = new Set<string>([
  "none",
  "transparent",
  "currentcolor",
  "inherit",
  "black",
  "white",
  "gray",
  "grey",
  "red",
  "green",
  "blue",
  "yellow",
  "orange",
  "purple",
  "pink",
  "brown",
  "cyan",
  "magenta",
  "silver",
  "gold",
  "navy",
  "teal",
  "olive",
  "maroon",
  "lime",
  "aqua",
  "fuchsia",
  "indigo",
  "violet",
  "coral",
  "crimson",
  "salmon",
  "tomato",
  "khaki",
  "plum",
  "orchid",
  "tan",
  "beige",
  "ivory",
  "linen",
  "wheat",
  "peru",
  "sienna",
  "chocolate",
  "firebrick",
  "darkred",
  "darkgreen",
  "darkblue",
  "darkgray",
  "darkgrey",
  "lightgray",
  "lightgrey",
  "dimgray",
  "dimgrey",
  "slategray",
  "slategrey",
  "steelblue",
  "royalblue",
  "cornflowerblue",
  "skyblue",
  "lightblue",
  "lightgreen",
  "lightyellow",
  "lightcoral",
  "lightpink",
  "lavender",
  "mintcream",
  "aliceblue",
  "ghostwhite",
  "whitesmoke",
  "snow",
  "honeydew",
  "azure",
  "seashell",
  "oldlace",
  "floralwhite",
  "cornsilk",
  "lemonchiffon",
  "papayawhip",
  "blanchedalmond",
  "bisque",
  "peachpuff",
  "navajowhite",
  "moccasin",
  "mistyrose",
  "gainsboro",
  "rebeccapurple",
  "dodgerblue",
  "deepskyblue",
  "mediumseagreen",
  "seagreen",
  "forestgreen",
  "limegreen",
  "yellowgreen",
  "goldenrod",
  "darkorange",
  "orangered",
  "indianred",
  "mediumvioletred",
  "deeppink",
  "hotpink",
  "palevioletred",
  "mediumpurple",
  "blueviolet",
  "darkviolet",
  "darkorchid",
  "mediumorchid",
  "slateblue",
  "darkslateblue",
  "mediumslateblue",
  "cadetblue",
  "darkcyan",
  "lightseagreen",
  "mediumaquamarine",
  "aquamarine",
  "turquoise",
  "mediumturquoise",
  "darkturquoise",
  "paleturquoise",
  "powderblue",
]);

const SAFE_OPACITY_RE = /^(?:0|1|0?\.\d+|1\.0+|\d{1,3}(?:\.\d+)?%)$/;
const SAFE_POSITIVE_LENGTH_RE = /^(?:inherit|(?:\d+(?:\.\d+)?|\.\d+)(?:px|pt|em|rem|%)?)$/i;
const SAFE_LETTER_SPACING_RE = /^(?:normal|inherit|[-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:px|pt|em|rem|%)?)$/i;
const SAFE_DASHARRAY_RE =
  /^(?:none|inherit|(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)?(?:[\s,]+(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)?)*)$/i;
const SAFE_FILL_RULE_RE = /^(?:nonzero|evenodd|inherit)$/i;
const SAFE_LINECAP_RE = /^(?:butt|round|square|inherit)$/i;
const SAFE_LINEJOIN_RE = /^(?:miter|round|bevel|arcs|miter-clip|inherit)$/i;
const SAFE_FONT_WEIGHT_RE = /^(?:normal|bold|bolder|lighter|inherit|[1-9]00)$/i;
const SAFE_FONT_STYLE_RE = /^(?:normal|italic|oblique|inherit)$/i;
const SAFE_TEXT_ANCHOR_RE = /^(?:start|middle|end|inherit)$/i;
const SAFE_BASELINE_RE =
  /^(?:auto|text-bottom|alphabetic|ideographic|middle|central|mathematical|hanging|text-top|inherit)$/i;
const SAFE_VISIBILITY_RE = /^(?:visible|hidden|collapse|inherit)$/i;
const SAFE_SHAPE_RENDERING_RE = /^(?:auto|optimizeSpeed|crispEdges|geometricPrecision|inherit)$/i;

/**
 * Validates a single SVG presentation property value against a strict positive grammar.
 * Fail-closed rejects any backslash escape (`\`), `var(`, external `url(`, quotes, or braces.
 */
function sanitizePresentationValue(
  propLower: string,
  rawVal: string,
  idMap?: ReadonlyMap<string, string>,
): string | null {
  if (!rawVal || rawVal.length > 128) return null;
  // Wave E Decision 1: Zero CSS escape surface — fail-closed reject ANY backslash
  if (rawVal.includes("\\")) return null;
  const cleaned = rawVal.replace(/\s*!important\s*$/i, "").trim();
  if (!cleaned) return null;
  if (/[<>{};@"'`]/.test(cleaned)) return null;

  switch (propLower) {
    case "fill":
    case "stroke": {
      const lower = cleaned.toLowerCase();
      if (SAFE_PAINT_KEYWORDS.has(lower)) return lower;
      if (
        SAFE_SHORT_OR_LONG_HEX_RE.test(cleaned) ||
        SAFE_RGB_RE.test(cleaned) ||
        SAFE_HSL_RE.test(cleaned)
      ) {
        return cleaned;
      }
      const urlMatch = SAFE_LOCAL_URL_RE.exec(cleaned);
      if (urlMatch) {
        const refId = urlMatch[1]!;
        if (idMap) {
          const mapped = idMap.get(refId);
          return mapped ? `url(#${mapped})` : null;
        }
        return `url(#${refId})`;
      }
      return null;
    }
    case "fill-opacity":
    case "stroke-opacity":
    case "opacity":
      return SAFE_OPACITY_RE.test(cleaned) ? cleaned : null;
    case "fill-rule":
      return SAFE_FILL_RULE_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "stroke-width":
    case "font-size":
      return SAFE_POSITIVE_LENGTH_RE.test(cleaned) ? cleaned : null;
    case "letter-spacing":
      return SAFE_LETTER_SPACING_RE.test(cleaned) ? cleaned : null;
    case "stroke-dasharray":
      return SAFE_DASHARRAY_RE.test(cleaned) ? cleaned : null;
    case "stroke-linecap":
      return SAFE_LINECAP_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "stroke-linejoin":
      return SAFE_LINEJOIN_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "font-weight":
      return SAFE_FONT_WEIGHT_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "font-style":
      return SAFE_FONT_STYLE_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "text-anchor":
      return SAFE_TEXT_ANCHOR_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "dominant-baseline":
      return SAFE_BASELINE_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "visibility":
      return SAFE_VISIBILITY_RE.test(cleaned) ? cleaned.toLowerCase() : null;
    case "shape-rendering":
      return SAFE_SHAPE_RENDERING_RE.test(cleaned) ? cleaned : null;
    default:
      return null;
  }
}

interface ParsedCompoundSelector {
  tag: string | null;
  id: string | null;
  classes: string[];
}

interface ParsedSelectorStep {
  compound: ParsedCompoundSelector;
  combinator: "descendant" | "child" | null; // combinator to the LEFT of this step
}

interface ParsedStyleRule {
  steps: ParsedSelectorStep[];
  specificity: readonly [number, number, number];
  order: number;
  declarations: ReadonlyArray<readonly [keyof React.CSSProperties, string]>;
}

const COMPOUND_TOKEN_RE = /^(?:([a-zA-Z][a-zA-Z0-9-]*))?((?:[#.][-_a-zA-Z0-9]+)*)$/;

function parseStrictCompound(raw: string): ParsedCompoundSelector | null {
  if (!raw) return null;
  const m = COMPOUND_TOKEN_RE.exec(raw);
  if (!m) return null;
  const tag = m[1] ? m[1].toLowerCase() : null;
  if (tag === "html" || tag === "body") return null;
  const rest = m[2] ?? "";
  let id: string | null = null;
  const classes: string[] = [];
  if (rest) {
    const partRe = /([#.])([-_a-zA-Z0-9]+)/g;
    let pm: RegExpExecArray | null;
    while ((pm = partRe.exec(rest)) !== null) {
      if (pm[1] === "#") {
        if (id !== null) return null; // Reject multi-ID compound
        id = pm[2]!;
      } else {
        classes.push(pm[2]!);
      }
    }
  }
  if (!tag && !id && classes.length === 0) return null;
  return { tag, id, classes };
}

const MAX_MERMAID_STYLE_CHARS = 65_536;
const MAX_MERMAID_STYLE_RULES = 500;
const MAX_MERMAID_SELECTOR_GROUP = 32;
const MAX_MERMAID_SELECTOR_STEPS = 8;

/**
 * Strictly parses a single CSS selector consisting ONLY of tag / #id / .class compounds
 * joined by whitespace (descendant) or `>` (direct child).
 * Fail-closed rejects `\`, `~`, `+`, `:`, `[`, `]`, `*`, `@`, `<`, `(`, `)`, or depth > 8.
 */
function parseStrictSelector(rawSelector: string): ParsedSelectorStep[] | null {
  if (!rawSelector || rawSelector.length > 512 || rawSelector.includes("\\")) return null;
  const trimmed = rawSelector.trim();
  if (!trimmed) return null;
  // Positive character allowlist: letters, digits, _, -, #, ., >, whitespace ONLY
  if (!/^[a-zA-Z0-9_.#\s>-]+$/.test(trimmed)) return null;

  // Tokenize compounds and `>` combinators
  const tokens = trimmed.replace(/\s*>\s*/g, " > ").split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  const steps: ParsedSelectorStep[] = [];
  let pendingCombinator: "descendant" | "child" | null = null;

  for (const tok of tokens) {
    if (tok === ">") {
      if (steps.length === 0 || pendingCombinator === "child") return null;
      pendingCombinator = "child";
      continue;
    }
    if (steps.length >= MAX_MERMAID_SELECTOR_STEPS) return null;
    const compound = parseStrictCompound(tok);
    if (!compound) return null;
    steps.push({
      compound,
      combinator: steps.length === 0 ? null : (pendingCombinator ?? "descendant"),
    });
    pendingCombinator = null;
  }

  if (pendingCombinator !== null || steps.length === 0) return null;
  return steps;
}

function serializeParsedSelector(
  steps: readonly ParsedSelectorStep[],
  targetScopeId: string,
  sourceRootId: string | null,
): string {
  const parts: string[] = [];
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]!;
    let idPart = step.compound.id;
    if (i === 0 && idPart && sourceRootId && idPart === sourceRootId) {
      idPart = targetScopeId;
    }
    const clsPart = step.compound.classes.map((c) => `.${c}`).join("");
    const compStr = `${step.compound.tag ?? ""}${idPart ? `#${idPart}` : ""}${clsPart}`;
    if (i === 0) {
      parts.push(compStr);
    } else if (step.combinator === "child") {
      parts.push(`> ${compStr}`);
    } else {
      parts.push(compStr);
    }
  }
  const joined = parts.join(" ");
  if (joined === `#${targetScopeId}` || joined.startsWith(`#${targetScopeId} `) || joined.startsWith(`#${targetScopeId}.`) || joined.startsWith(`#${targetScopeId}>`)) {
    return joined;
  }
  return `#${targetScopeId} ${joined}`;
}

function computeSpecificity(steps: readonly ParsedSelectorStep[]): readonly [number, number, number] {
  let ids = 0;
  let classes = 0;
  let tags = 0;
  for (const step of steps) {
    if (step.compound.id) ids += 1;
    classes += step.compound.classes.length;
    if (step.compound.tag) tags += 1;
  }
  return [ids, classes, tags];
}

function compareSpecificity(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

function parsePresentationRulesFromCss(
  cssText: string,
  idMap?: ReadonlyMap<string, string>,
  maxRules: number = MAX_MERMAID_STYLE_RULES,
): ParsedStyleRule[] {
  if (!cssText || cssText.length > MAX_MERMAID_STYLE_CHARS || maxRules <= 0) return [];
  const noComments = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  if (/<\/?style/i.test(noComments)) return [];

  const rules: ParsedStyleRule[] = [];
  let order = 0;
  let cursor = 0;
  const len = noComments.length;

  while (cursor < len && rules.length < maxRules) {
    const openBrace = noComments.indexOf("{", cursor);
    if (openBrace === -1) break;
    const rawHeader = noComments.slice(cursor, openBrace).trim();
    // Skip @-rules (including nested blocks like @media / @keyframes)
    if (rawHeader.startsWith("@")) {
      let depth = 1;
      let pos = openBrace + 1;
      while (pos < len && depth > 0) {
        if (noComments[pos] === "{") depth += 1;
        else if (noComments[pos] === "}") depth -= 1;
        pos += 1;
      }
      cursor = pos;
      continue;
    }

    const closeBrace = noComments.indexOf("}", openBrace + 1);
    if (closeBrace === -1) break;
    const rawBody = noComments.slice(openBrace + 1, closeBrace);
    cursor = closeBrace + 1;

    // Reject rule body containing nested braces or backslashes
    if (rawBody.includes("{") || rawBody.includes("\\") || rawHeader.includes("\\")) {
      continue;
    }

    // Strip any preceding at-rule statements terminated by `;` (e.g. `@import ...; .node rect`)
    const headerAfterSemi = rawHeader.includes(";")
      ? rawHeader.slice(rawHeader.lastIndexOf(";") + 1).trim()
      : rawHeader;
    if (!headerAfterSemi || headerAfterSemi.startsWith("@")) continue;

    const declarations: Array<readonly [keyof React.CSSProperties, string]> = [];
    for (const decl of rawBody.split(";")) {
      const colonIdx = decl.indexOf(":");
      if (colonIdx <= 0) continue;
      const prop = decl.slice(0, colonIdx).trim().toLowerCase();
      const val = decl.slice(colonIdx + 1).trim();
      const reactKey = SAFE_SVG_PRESENTATION_PROPS[prop];
      if (!reactKey) continue;
      const safeVal = sanitizePresentationValue(prop, val, idMap);
      if (!safeVal) continue;
      declarations.push([reactKey, safeVal]);
    }
    if (declarations.length === 0) continue;

    const selectorGroup = headerAfterSemi.split(",");
    const groupCap = Math.min(selectorGroup.length, MAX_MERMAID_SELECTOR_GROUP);
    for (let g = 0; g < groupCap && rules.length < maxRules; g += 1) {
      const steps = parseStrictSelector(selectorGroup[g]!);
      if (!steps) continue;
      rules.push({
        steps,
        specificity: computeSpecificity(steps),
        order: order++,
        declarations,
      });
    }
  }

  return rules;
}

interface DetachedNodeMeta {
  tag: string;
  id: string | null;
  classes: ReadonlySet<string>;
}

function matchesCompound(meta: DetachedNodeMeta, compound: ParsedCompoundSelector): boolean {
  if (compound.tag && meta.tag !== compound.tag) return false;
  if (compound.id && meta.id !== compound.id) return false;
  for (const cls of compound.classes) {
    if (!meta.classes.has(cls)) return false;
  }
  return true;
}

/**
 * Memoized O(steps * depth) selector matcher — zero exponential backtracking and zero deep recursion.
 */
function matchesSelectorStack(
  stack: readonly DetachedNodeMeta[],
  steps: readonly ParsedSelectorStep[],
): boolean {
  const numSteps = steps.length;
  const numNodes = stack.length;
  if (numSteps === 0 || numNodes === 0 || numSteps > MAX_MERMAID_SELECTOR_STEPS) return false;
  if (!matchesCompound(stack[numNodes - 1]!, steps[numSteps - 1]!.compound)) return false;

  // Iterative DP from rightmost step to leftmost step: track reachable node indices for current step
  let currentNodes: number[] = [numNodes - 1];
  for (let sIdx = numSteps - 1; sIdx > 0; sIdx -= 1) {
    const combinator = steps[sIdx]!.combinator;
    const prevCompound = steps[sIdx - 1]!.compound;
    const nextMatched = new Set<number>();

    if (combinator === "child") {
      for (const nIdx of currentNodes) {
        const parentIdx = nIdx - 1;
        if (parentIdx >= 0 && matchesCompound(stack[parentIdx]!, prevCompound)) {
          nextMatched.add(parentIdx);
        }
      }
    } else {
      // Descendant: only need to scan from the largest reachable node index downward once
      let maxNodeIdx = -1;
      for (const nIdx of currentNodes) {
        if (nIdx > maxNodeIdx) maxNodeIdx = nIdx;
      }
      for (let anc = maxNodeIdx - 1; anc >= 0; anc -= 1) {
        if (matchesCompound(stack[anc]!, prevCompound)) {
          nextMatched.add(anc);
        }
      }
    }

    if (nextMatched.size === 0) return false;
    currentNodes = Array.from(nextMatched);
  }

  return true;
}

/**
 * Sanitizes Mermaid-emitted `<style>` text using the closed 18-property SVG presentation
 * grammar and strict positive selector parser (Wave E Decision 1):
 * - Fail-closed rejects any backslash (`\`) escape, sibling combinator (`~`, `+`), pseudo-selector,
 *   attribute selector, universal `*`, or at-rule (`@import`, `@font-face`, etc.).
 * - Note: `renderSafeSvgToReact` never emits `<style>` tags into the live DOM at all; it inlines
 *   matched presentation styles directly onto React SVG elements in pure JS.
 */
export function sanitizeMermaidSvgStyle(
  cssText: string,
  targetScopeId: string | null | undefined,
  sourceRootId?: string | null,
): string {
  if (!cssText || !targetScopeId || !SAFE_SVG_ID_RE.test(targetScopeId)) return "";
  const safeSourceId = sourceRootId && SAFE_SVG_ID_RE.test(sourceRootId) ? sourceRootId : null;
  const parsed = parsePresentationRulesFromCss(cssText);
  if (parsed.length === 0) return "";

  const reactToCssProp = new Map<keyof React.CSSProperties, string>();
  for (const [cssProp, reactKey] of Object.entries(SAFE_SVG_PRESENTATION_PROPS)) {
    reactToCssProp.set(reactKey, cssProp);
  }

  const out: string[] = [];
  for (const rule of parsed) {
    const sel = serializeParsedSelector(rule.steps, targetScopeId, safeSourceId);
    const decls = rule.declarations
      .map(([reactKey, val]) => `${reactToCssProp.get(reactKey) ?? String(reactKey)}:${val}`)
      .join(";");
    if (sel && decls) {
      out.push(`${sel}{${decls}}`);
    }
  }
  return out.join("\n");
}

function parseSafeInlineSvgStyle(
  styleAttr: string,
  idMap: ReadonlyMap<string, string>,
): React.CSSProperties | undefined {
  if (!styleAttr || styleAttr.includes("\\")) return undefined;
  const noComments = styleAttr.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: Record<string, string> = {};
  let count = 0;
  for (const decl of noComments.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    const reactKey = SAFE_SVG_PRESENTATION_PROPS[prop];
    if (!reactKey) continue;
    const safeVal = sanitizePresentationValue(prop, val, idMap);
    if (!safeVal) continue;
    out[reactKey] = safeVal;
    count += 1;
  }
  return count > 0 ? (out as React.CSSProperties) : undefined;
}

const SVG_ATTR_TO_REACT: Readonly<Record<string, string>> = {
  viewbox: "viewBox",
  width: "width",
  height: "height",
  x: "x",
  y: "y",
  x1: "x1",
  y1: "y1",
  x2: "x2",
  y2: "y2",
  cx: "cx",
  cy: "cy",
  r: "r",
  rx: "rx",
  ry: "ry",
  d: "d",
  points: "points",
  transform: "transform",
  fill: "fill",
  "fill-opacity": "fillOpacity",
  "fill-rule": "fillRule",
  stroke: "stroke",
  "stroke-width": "strokeWidth",
  "stroke-dasharray": "strokeDasharray",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-opacity": "strokeOpacity",
  opacity: "opacity",
  "text-anchor": "textAnchor",
  "dominant-baseline": "dominantBaseline",
  dx: "dx",
  dy: "dy",
  "font-size": "fontSize",
  "font-weight": "fontWeight",
  "font-style": "fontStyle",
  "letter-spacing": "letterSpacing",
  id: "id",
  "marker-end": "markerEnd",
  "marker-start": "markerStart",
  "clip-path": "clipPath",
  mask: "mask",
  filter: "filter",
  offset: "offset",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  gradientunits: "gradientUnits",
  patternunits: "patternUnits",
  patterntransform: "patternTransform",
  markerwidth: "markerWidth",
  markerheight: "markerHeight",
  refx: "refX",
  refy: "refY",
  orient: "orient",
  preserveaspectratio: "preserveAspectRatio",
  type: "type",
  basefrequency: "baseFrequency",
  numoctaves: "numOctaves",
  seed: "seed",
  result: "result",
  in: "in",
  in2: "in2",
  scale: "scale",
  xchannelselector: "xChannelSelector",
  ychannelselector: "yChannelSelector",
  role: "role",
  "aria-label": "aria-label",
};

const SVG_TAG_CASE_MAP: Readonly<Record<string, string>> = {
  clippath: "clipPath",
  feturbulence: "feTurbulence",
  fedisplacementmap: "feDisplacementMap",
  lineargradient: "linearGradient",
  radialgradient: "radialGradient",
};

const MAX_SVG_DOM_NODES = 12_000;
const MAX_SVG_DOM_DEPTH = 48;

const URL_REF_SVG_ATTRS = new Set<string>([
  "fill",
  "stroke",
  "clip-path",
  "mask",
  "filter",
  "marker-end",
  "marker-start",
]);

function sanitizeSvgAttrValue(
  tagLower: string,
  attrLower: string,
  value: string,
  idMap: ReadonlyMap<string, string>,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.includes("\\")) return null;
  const compact = trimmed.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (
    compact.includes("javascript:") ||
    compact.includes("vbscript:") ||
    compact.includes("data:") ||
    compact.includes("expression(")
  ) {
    return null;
  }
  if (tagLower === "feturbulence" && attrLower === "numoctaves") {
    const parsed = Number.parseInt(trimmed, 10);
    const clamped = Number.isFinite(parsed) ? Math.min(4, Math.max(1, parsed)) : 1;
    return String(clamped);
  }
  if (attrLower === "id") {
    if (!SAFE_SVG_ID_RE.test(trimmed)) return null;
    return idMap.get(trimmed) ?? null;
  }
  if (URL_REF_SVG_ATTRS.has(attrLower) && compact.includes("url(")) {
    const m = SAFE_LOCAL_URL_RE.exec(trimmed);
    if (!m) return null;
    const mapped = idMap.get(m[1]!);
    return mapped ? `url(#${mapped})` : null;
  }
  return value;
}

let safeSvgScopeSeq = 0;

/**
 * Strictly parses an SVG string using DOMParser and rebuilds it as React SVG elements
 * with ZERO live `<style>` tags and ZERO untrusted `class` attributes (Wave E Decision 1):
 * - Fail-closed rejects `<!DOCTYPE` / `<!ENTITY` declarations prior to `DOMParser`
 * - Inlines Mermaid's `<style>` presentation properties (closed 18-property allowlist, zero `\` escapes)
 *   directly onto matching React SVG elements in pure JS without ever inserting `<style>` into the host DOM
 * - Namespaces root and every descendant `id` under `scopeId` and rewrites all local `url(#...)` refs
 * - Clamps `feTurbulence` `numOctaves` to `1..4`
 * - ZERO `dangerouslySetInnerHTML`, ZERO `<script>`, `<foreignObject>`, `<image>`, `<use>`, `<iframe>`, `on*`
 */
export function renderSafeSvgToReact(
  svgString: string,
  opts?: { look?: MermaidLook; ariaLabel?: string; scopeId?: string },
): React.ReactElement | null {
  if (!svgString || svgString.length > MERMAID_OUTPUT_LIMIT) return null;
  const trimmed = svgString.trim();
  if (FORBIDDEN_XML_DECL_RE.test(trimmed)) return null;
  if (!trimmed.startsWith("<svg") && !trimmed.includes("<svg")) return null;
  if (typeof DOMParser === "undefined") return null;

  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(trimmed, "image/svg+xml");
  } catch {
    return null;
  }

  if (doc.getElementsByTagName("parsererror").length > 0) {
    return null;
  }
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== "svg") {
    return null;
  }

  // Always assign a fresh component-owned root ID (never trust untrusted SVG `id`)
  const freshScopeId =
    opts?.scopeId && SAFE_SVG_ID_RE.test(opts.scopeId)
      ? opts.scopeId
      : `tb-mmd-scope-${++safeSvgScopeSeq}`;

  // Pre-pass 1: Collect every safe descendant ID across the detached SVG document so forward
  // `url(#...)` references (markers, gradients, clipPaths, masks, filters) rewrite deterministically.
  const idMap = new Map<string, string>();
  const styleTexts: string[] = [];
  let scanNodes = 0;

  const preScan = (node: Node, depth: number): void => {
    if (depth > MAX_SVG_DOM_DEPTH || scanNodes > MAX_SVG_DOM_NODES) return;
    if (node.nodeType !== 1 /* ELEMENT_NODE */) return;
    const el = node as Element;
    const tagLower = el.localName.toLowerCase();
    scanNodes += 1;
    if (tagLower === "style") {
      if (el.textContent) styleTexts.push(el.textContent);
      return;
    }
    if (!ALLOWED_SVG_TAGS.has(tagLower)) return;
    if (depth > 0) {
      const rawId = el.getAttribute("id")?.trim();
      if (rawId && SAFE_SVG_ID_RE.test(rawId) && !idMap.has(rawId)) {
        idMap.set(rawId, `${freshScopeId}-${rawId}`);
      }
    }
    for (let i = 0; i < el.childNodes.length; i += 1) {
      preScan(el.childNodes[i]!, depth + 1);
    }
  };
  preScan(root, 0);

  // Pre-pass 2: Parse in-memory presentation rules from detached `<style>` blocks (bounded <= 64 KB total & <= 500 rules)
  const parsedRules: ParsedStyleRule[] = [];
  let totalStyleChars = 0;
  for (const css of styleTexts) {
    if (parsedRules.length >= MAX_MERMAID_STYLE_RULES) break;
    if (totalStyleChars + css.length > MAX_MERMAID_STYLE_CHARS) continue;
    totalStyleChars += css.length;
    const remaining = MAX_MERMAID_STYLE_RULES - parsedRules.length;
    const nextRules = parsePresentationRulesFromCss(css, idMap, remaining);
    for (const r of nextRules) {
      parsedRules.push({ ...r, order: parsedRules.length });
    }
  }

  let nodeCount = 0;
  const ancestorStack: DetachedNodeMeta[] = [];

  const convertNode = (node: Node, depth: number, key: string): React.ReactNode => {
    if (depth > MAX_SVG_DOM_DEPTH || nodeCount > MAX_SVG_DOM_NODES) return null;
    if (node.nodeType === 3 /* TEXT_NODE */) {
      const text = stripBidiOverrides(node.textContent ?? "");
      return text.trim().length > 0 ? text : null;
    }
    if (node.nodeType !== 1 /* ELEMENT_NODE */) {
      return null;
    }
    const el = node as Element;
    const tagLower = el.localName.toLowerCase();
    // `<style>` is deliberately excluded from ALLOWED_SVG_TAGS — zero `<style>` in live DOM
    if (!ALLOWED_SVG_TAGS.has(tagLower)) {
      return null;
    }
    nodeCount += 1;

    const rawClass = el.getAttribute("class") ?? "";
    const classSet = new Set(rawClass.split(/\s+/).filter(Boolean));
    const rawId = el.getAttribute("id")?.trim() ?? null;
    const nodeMeta: DetachedNodeMeta = {
      tag: tagLower,
      id: rawId && SAFE_SVG_ID_RE.test(rawId) ? rawId : null,
      classes: classSet,
    };
    ancestorStack.push(nodeMeta);

    // Match detached XML `<style>` rules in pure JS by CSS specificity + source order
    let matchedRuleStyle: Record<string, string> | undefined;
    if (parsedRules.length > 0) {
      const hits: ParsedStyleRule[] = [];
      for (const rule of parsedRules) {
        if (matchesSelectorStack(ancestorStack, rule.steps)) {
          hits.push(rule);
        }
      }
      if (hits.length > 0) {
        hits.sort((a, b) => {
          const cmp = compareSpecificity(a.specificity, b.specificity);
          return cmp !== 0 ? cmp : a.order - b.order;
        });
        matchedRuleStyle = {};
        for (const hit of hits) {
          for (const [reactKey, safeVal] of hit.declarations) {
            matchedRuleStyle[reactKey] = safeVal;
          }
        }
      }
    }

    const reactProps: Record<string, unknown> = { key };
    let parsedInlineStyle: React.CSSProperties | undefined;
    for (let i = 0; i < el.attributes.length; i += 1) {
      const attr = el.attributes[i]!;
      const attrLower = attr.name.toLowerCase();
      if (attrLower.startsWith("on")) continue;
      if (attrLower === "href" || attrLower === "xlink:href" || attrLower === "class") continue;
      if (depth === 0 && attrLower === "id") continue;
      if (attrLower === "style") {
        parsedInlineStyle = parseSafeInlineSvgStyle(attr.value, idMap);
        continue;
      }
      const reactName = SVG_ATTR_TO_REACT[attrLower];
      if (!reactName) continue;
      const safeVal = sanitizeSvgAttrValue(tagLower, attrLower, attr.value, idMap);
      if (safeVal === null) continue;
      reactProps[reactName] = safeVal;
    }

    const mergedStyle: React.CSSProperties | undefined =
      matchedRuleStyle || parsedInlineStyle
        ? { ...(matchedRuleStyle as React.CSSProperties), ...parsedInlineStyle }
        : undefined;

    if (mergedStyle) {
      reactProps["style"] = mergedStyle;
    }

    if (depth === 0) {
      reactProps["id"] = freshScopeId;
      // Hardcoded root class ONLY — zero untrusted SVG classes ever reach the live DOM
      reactProps["className"] = "tb-mermaid-svg block h-auto max-w-full";
      reactProps["role"] = "img";
      reactProps["aria-label"] = stripBidiOverrides(opts?.ariaLabel ?? "Mermaid diagram");
      reactProps["style"] = {
        ...mergedStyle,
        fontFamily:
          opts?.look === "handDrawn" ? "var(--font-hand)" : "var(--font-sans)",
      };
    }

    const children: React.ReactNode[] = [];
    for (let i = 0; i < el.childNodes.length; i += 1) {
      const converted = convertNode(el.childNodes[i]!, depth + 1, `${key}-${i}`);
      if (converted !== null) {
        children.push(converted);
      }
    }

    ancestorStack.pop();
    const reactTag = SVG_TAG_CASE_MAP[tagLower] ?? tagLower;
    return React.createElement(reactTag, reactProps, ...children);
  };

  try {
    const result = convertNode(root, 0, "svg-root");
    return React.isValidElement(result) ? result : null;
  } catch {
    return null;
  }
}

type MermaidModule = typeof import("mermaid");

let mermaidPromise: Promise<MermaidModule> | null = null;
let mermaidRenderSeq = 0;
let mermaidRenderChain: Promise<unknown> = Promise.resolve();

function serializeMermaid<T>(fn: () => Promise<T>): Promise<T> {
  const next = mermaidRenderChain.then(fn, fn);
  mermaidRenderChain = next.catch(() => undefined);
  return next;
}

/** Total-byte bounded LRU cache (4 MB cap, P1-13). */
interface CacheEntry {
  svg: string | null;
  bytes: number;
}

const svgCache = new Map<string, CacheEntry>();
let svgCacheTotalBytes = 0;
const MAX_CACHE_ENTRIES = 96;

export function getMermaidCacheStats(): { entries: number; totalBytes: number; maxBytes: number } {
  return {
    entries: svgCache.size,
    totalBytes: svgCacheTotalBytes,
    maxBytes: MERMAID_CACHE_MAX_BYTES,
  };
}

export function clearMermaidCache(): void {
  svgCache.clear();
  svgCacheTotalBytes = 0;
}

export function rememberMermaidSvg(key: string, svg: string | null): string | null {
  // P1-13: Enforce output size limit BEFORE inserting into cache
  if (svg !== null && svg.length > MERMAID_OUTPUT_LIMIT) {
    return null;
  }
  const bytes = svg ? new TextEncoder().encode(svg).length : 0;
  if (bytes > MERMAID_CACHE_MAX_BYTES) {
    return null;
  }

  const existing = svgCache.get(key);
  if (existing) {
    svgCacheTotalBytes -= existing.bytes;
    svgCache.delete(key);
  }

  while (
    svgCache.size > 0 &&
    (svgCache.size >= MAX_CACHE_ENTRIES || svgCacheTotalBytes + bytes > MERMAID_CACHE_MAX_BYTES)
  ) {
    const oldestKey = svgCache.keys().next().value;
    if (typeof oldestKey !== "string") break;
    const oldest = svgCache.get(oldestKey);
    if (oldest) svgCacheTotalBytes -= oldest.bytes;
    svgCache.delete(oldestKey);
  }

  svgCache.set(key, { svg, bytes });
  svgCacheTotalBytes += bytes;
  return svg;
}

function getCachedMermaidSvg(key: string): { hit: boolean; svg: string | null } {
  const entry = svgCache.get(key);
  if (!entry) return { hit: false, svg: null };
  // Touch LRU order
  svgCache.delete(key);
  svgCache.set(key, entry);
  return { hit: true, svg: entry.svg };
}

function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").catch((err) => {
      mermaidPromise = null;
      throw err;
    });
  }
  return mermaidPromise;
}

function hasBrowserSvgLayout(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (typeof SVGElement === "undefined") return false;
  try {
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const proto = Object.getPrototypeOf(probe);
    const hasGetBBox =
      typeof (probe as SVGSVGElement).getBBox === "function" ||
      typeof proto?.getBBox === "function";
    if (!hasGetBBox) return false;
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    if (/HappyDOM|jsdom/i.test(ua)) return false;
    return true;
  } catch {
    return false;
  }
}

const TABULA_CLEAN_FONT_STACK = '"Geist", "Tabula Sans", ui-sans-serif, system-ui, sans-serif';
const TABULA_HAND_FONT_STACK = '"Patrick Hand", "Tabula Sans", cursive, sans-serif';

function readSafeCssColor(
  name: string,
  fallbackHex: string,
  scopeEl?: HTMLElement | null,
): string {
  if (typeof window === "undefined" || typeof document === "undefined") return fallbackHex;
  const target = scopeEl ?? document.documentElement;
  const val = getComputedStyle(target).getPropertyValue(name).trim();
  return sanitizeMermaidColor(val, fallbackHex);
}

function buildMermaidThemeVariables(
  dark: boolean,
  look: MermaidLook,
  scopeEl?: HTMLElement | null,
): Record<string, string> {
  if (look === "handDrawn") {
    const paper = readSafeCssColor("--pencil-paper", dark ? "#18191C" : "#FAFAFB", scopeEl);
    const stroke = readSafeCssColor("--pencil-stroke", dark ? "#E5E7EB" : "#2D2D30", scopeEl);
    const mutedStroke = readSafeCssColor(
      "--pencil-stroke-muted",
      dark ? "#9CA3AF" : "#52525B",
      scopeEl,
    );
    const ink = readSafeCssColor("--pencil-text", dark ? "#F3F4F6" : "#1F2024", scopeEl);
    return {
      darkMode: dark ? "true" : "false",
      fontFamily: TABULA_HAND_FONT_STACK,
      fontSize: "15px",
      background: paper,
      primaryColor: paper,
      primaryTextColor: ink,
      primaryBorderColor: stroke,
      secondaryColor: paper,
      secondaryTextColor: ink,
      secondaryBorderColor: mutedStroke,
      tertiaryColor: paper,
      tertiaryTextColor: ink,
      tertiaryBorderColor: mutedStroke,
      lineColor: stroke,
      textColor: ink,
      mainBkg: paper,
      nodeBorder: stroke,
      clusterBkg: paper,
      clusterBorder: mutedStroke,
      edgeLabelBackground: paper,
      actorBkg: paper,
      actorBorder: stroke,
      actorTextColor: ink,
      actorLineColor: mutedStroke,
      signalColor: stroke,
      signalTextColor: ink,
      noteBkgColor: paper,
      noteTextColor: ink,
      noteBorderColor: stroke,
    };
  }

  const card = readSafeCssColor("--card", dark ? "#1F2125" : "#FFFFFF", scopeEl);
  const fg = readSafeCssColor("--foreground", dark ? "#F3F4F6" : "#111827", scopeEl);
  const mutedFg = readSafeCssColor("--muted-foreground", dark ? "#9CA3AF" : "#4B5563", scopeEl);
  const primary = readSafeCssColor(
    dark ? "--ring" : "--primary",
    dark ? "#5AA9FF" : "#0071E3",
    scopeEl,
  );
  const subtle = readSafeCssColor("--surface-subtle", dark ? "#18191C" : "#F6F7F9", scopeEl);
  const surfaceCode = readSafeCssColor("--surface-code", dark ? "#18191C" : "#F5F5F7", scopeEl);
  const accent = readSafeCssColor("--accent", dark ? "#2C2F36" : "#E6E8EC", scopeEl);

  return {
    darkMode: dark ? "true" : "false",
    fontFamily: TABULA_CLEAN_FONT_STACK,
    fontSize: "13px",
    background: card,
    primaryColor: subtle,
    primaryTextColor: fg,
    primaryBorderColor: primary,
    secondaryColor: surfaceCode,
    secondaryTextColor: fg,
    secondaryBorderColor: accent,
    tertiaryColor: accent,
    tertiaryTextColor: fg,
    tertiaryBorderColor: accent,
    lineColor: mutedFg,
    textColor: fg,
    mainBkg: subtle,
    nodeBorder: primary,
    clusterBkg: surfaceCode,
    clusterBorder: accent,
    edgeLabelBackground: card,
    actorBkg: subtle,
    actorBorder: primary,
    actorTextColor: fg,
    actorLineColor: mutedFg,
    signalColor: fg,
    signalTextColor: fg,
    noteBkgColor: subtle,
    noteTextColor: fg,
    noteBorderColor: primary,
  };
}

function getScopedThemeSig(
  scopeEl: HTMLElement | null | undefined,
  look: MermaidLook,
  explicitDark?: boolean,
): { sig: string; dark: boolean; themeVars: Record<string, string> } {
  const themedAncestor =
    typeof document !== "undefined"
      ? (scopeEl?.closest<HTMLElement>("[data-theme],[data-appearance]") ?? document.documentElement)
      : null;
  const dark =
    explicitDark ?? (themedAncestor ? isDocumentDark(themedAncestor) : false);
  const themeVars = buildMermaidThemeVariables(dark, look, scopeEl);
  const varsSig = Object.entries(themeVars)
    .map(([k, v]) => `${k}=${v}`)
    .join("|");
  if (!themedAncestor || typeof document === "undefined") {
    return { sig: `default:${dark ? "dark" : "light"}:${varsSig}`, dark, themeVars };
  }
  const theme =
    themedAncestor.getAttribute("data-theme") ??
    document.documentElement.getAttribute("data-theme") ??
    "default";
  const appearance =
    themedAncestor.getAttribute("data-appearance") ??
    document.documentElement.getAttribute("data-appearance") ??
    (dark ? "dark" : "light");
  return { sig: `${theme}:${appearance}:${varsSig}`, dark, themeVars };
}

export interface RenderMermaidOptions {
  look?: MermaidLook;
  dark?: boolean;
  themeSig?: string;
  scopeEl?: HTMLElement | null;
  /** Optional custom/fallback SVG renderer (zero external engine coupling). */
  sketchRenderer?: (
    sanitizedSource: string,
    options: { look: MermaidLook; dark: boolean },
  ) => Promise<string | null> | string | null;
}

const sketchRendererIds = new WeakMap<
  NonNullable<RenderMermaidOptions["sketchRenderer"]>,
  number
>();
let nextSketchRendererId = 0;

function getSketchRendererCacheId(
  renderer?: RenderMermaidOptions["sketchRenderer"],
): string {
  if (!renderer) return "default";
  let id = sketchRendererIds.get(renderer);
  if (id === undefined) {
    id = ++nextSketchRendererId;
    sketchRendererIds.set(renderer, id);
  }
  return `sr${id}`;
}

export async function renderMermaidToSvg(
  source: string,
  options: RenderMermaidOptions = {},
): Promise<string | null> {
  if (!source || source.length > MERMAID_SOURCE_LIMIT) return null;
  // P1-13 & Wave H P0-1: Strip all spaced YAML frontmatter & %%{init...}%% directives to fixed point BEFORE rendering
  const sanitized = stripMermaidDirectives(source);
  if (!sanitized) return null;
  // Fail-closed if an unclosed frontmatter fence or unclosed directive survived preprocessing
  if (LEADING_UNCLOSED_FENCE_RE.test(sanitized) || sanitized.includes("%%{")) {
    return null;
  }
  // Wave J P0-1: Fail-closed BEFORE mermaid.render() / sketchRenderer if diagram source contains
  // image/resource node syntax that could trigger outbound browser Image/network loads prior to SVG allow-list sanitization.
  if (hasDisallowedMermaidResourceSyntax(sanitized)) {
    return null;
  }

  const look: MermaidLook = options.look ?? "classic";
  const scoped = getScopedThemeSig(options.scopeEl, look, options.dark);
  const dark: boolean = scoped.dark;
  const themeSig: string = options.themeSig ?? scoped.sig;
  const rendererKey = getSketchRendererCacheId(options.sketchRenderer);
  const cacheKey = `${look}:${dark ? "dark" : "light"}:${themeSig}:${rendererKey}:${sanitized}`;
  const cached = getCachedMermaidSvg(cacheKey);
  if (cached.hit) return cached.svg;

  if (options.sketchRenderer && look === "handDrawn") {
    try {
      const customSvg = await options.sketchRenderer(sanitized, { look, dark });
      if (customSvg && customSvg.length <= MERMAID_OUTPUT_LIMIT && customSvg.includes("<svg")) {
        return rememberMermaidSvg(cacheKey, customSvg);
      }
    } catch {
      // Fall through to standard Mermaid renderer
    }
  }

  if (hasBrowserSvgLayout()) {
    try {
      const svgOut = await serializeMermaid(async () => {
        const mod = await loadMermaid();
        const mermaid = mod.default ?? (mod as unknown as MermaidModule["default"]);
        mermaid.initialize({
          startOnLoad: false,
          suppressErrorRendering: true,
          securityLevel: "strict",
          htmlLabels: false,
          theme: "base",
          look: look === "handDrawn" ? "handDrawn" : "classic",
          handDrawnSeed: 7,
          themeVariables: scoped.themeVars,
          flowchart: {
            htmlLabels: false,
            padding: 18,
            nodeSpacing: 48,
            rankSpacing: 56,
            curve: "basis",
          },
          sequence: { diagramMarginX: 20, diagramMarginY: 16, actorMargin: 48, boxMargin: 10 },
        });
        const renderId = `tb-mmd-${++mermaidRenderSeq}`;
        try {
          const result = await mermaid.render(renderId, sanitized);
          return result?.svg ?? null;
        } finally {
          if (typeof document !== "undefined") {
            document.getElementById(`d${renderId}`)?.remove();
            document.getElementById(renderId)?.remove();
          }
        }
      });
      if (svgOut && svgOut.length <= MERMAID_OUTPUT_LIMIT && svgOut.includes("<svg")) {
        return rememberMermaidSvg(cacheKey, svgOut);
      }
    } catch {
      // Fall through to custom renderer or source view
    }
  }

  if (options.sketchRenderer) {
    try {
      const fallbackSvg = await options.sketchRenderer(sanitized, { look, dark });
      if (
        fallbackSvg &&
        fallbackSvg.length <= MERMAID_OUTPUT_LIMIT &&
        fallbackSvg.includes("<svg")
      ) {
        return rememberMermaidSvg(cacheKey, fallbackSvg);
      }
    } catch {
      // Ignore fallback errors
    }
  }

  // Do not permanently cache transient failures so later retries can succeed
  return null;
}

export interface MermaidDiagramProps {
  source: string;
  /** Optional pre-rendered SVG string (validated & rendered strictly via DOMParser allow-list React elements). */
  preRenderedSvg?: string;
  /** Optional external sketch/fallback renderer prop (zero external engine coupling). */
  sketchRenderer?: RenderMermaidOptions["sketchRenderer"];
  /** Initial rendering look: crisp "classic" or Rough.js "handDrawn" sketch mode. */
  look?: MermaidLook;
  /** Optional caption shown in the diagram header bar. */
  title?: string;
}

/**
 * Hardened Mermaid diagram renderer (P1-13):
 * - Strips all `%%{init...}%%` directives prior to render
 * - Strictly allow-lists hex/rgb theme variables
 * - Renders output through `DOMParser` allow-list React SVG elements (ZERO `dangerouslySetInnerHTML`, crisp CJK via Tabula Sans)
 * - Enforces output size limit before caching + 4 MB total-byte LRU cache cap
 * - Zero external engine coupling (optional `sketchRenderer` prop)
 */
export function MermaidDiagram({
  source,
  preRenderedSvg,
  sketchRenderer,
  look: initialLook = "classic",
  title,
}: MermaidDiagramProps) {
  const messages = useTabulaMessages();
  const instanceId = React.useId();
  const safeIdBase = React.useMemo(
    () => instanceId.replace(/[^a-zA-Z0-9_-]/g, ""),
    [instanceId],
  );
  const inlineScopeId = `tb-mmd-inline-${safeIdBase}`;
  const modalScopeId = `tb-mmd-modal-${safeIdBase}`;
  const safeTitle = React.useMemo(
    () => (title ? stripBidiOverrides(title) : undefined),
    [title],
  );
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [look, setLook] = React.useState<MermaidLook>(initialLook);
  const [dark, setDark] = React.useState<boolean>(false);
  const [themeSig, setThemeSig] = React.useState<string>("default:light");
  // P1-19: Defer DOMParser SVG conversion until client mount so SSR and initial hydration markup match identically.
  const [hydrated, setHydrated] = React.useState(false);

  // P1-20: Enforce MERMAID_SOURCE_LIMIT BEFORE directive stripping or cache-key hashing.
  const isOversized = source.length > MERMAID_SOURCE_LIMIT;

  const validPreRendered =
    !isOversized &&
    preRenderedSvg &&
    preRenderedSvg.length <= MERMAID_OUTPUT_LIMIT &&
    preRenderedSvg.trim().startsWith("<svg")
      ? preRenderedSvg
      : null;

  const [svg, setSvg] = React.useState<string | null>(null);
  const [showSource, setShowSource] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    setHydrated(true);
  }, []);

  React.useEffect(() => {
    setLook(initialLook);
  }, [initialLook]);

  React.useEffect(() => {
    const syncScope = () => {
      const next = getScopedThemeSig(containerRef.current, look);
      setDark(next.dark);
      setThemeSig(next.sig);
    };
    syncScope();
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(syncScope);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-appearance", "style"],
    });
    const scopedAncestor = containerRef.current?.closest<HTMLElement>(
      "[data-theme],[data-appearance]",
    );
    if (scopedAncestor && scopedAncestor !== document.documentElement) {
      observer.observe(scopedAncestor, {
        attributes: true,
        attributeFilter: ["data-theme", "data-appearance", "style"],
      });
    }
    return () => observer.disconnect();
  }, [look]);

  React.useEffect(() => {
    if (isOversized) {
      setSvg(null);
      return;
    }
    if (validPreRendered) {
      setSvg(validPreRendered);
      return;
    }
    let cancelled = false;
    void renderMermaidToSvg(source, {
      look,
      dark,
      themeSig,
      scopeEl: containerRef.current,
      sketchRenderer,
    }).then((result) => {
      if (!cancelled) setSvg(result);
    });
    return () => {
      cancelled = true;
    };
  }, [source, isOversized, validPreRendered, look, dark, themeSig, sketchRenderer]);

  const isHandDrawn = look === "handDrawn";
  const diagramAriaLabel = safeTitle ? `Mermaid diagram: ${safeTitle}` : "Mermaid diagram";
  const inlineSvgElement = React.useMemo(
    () =>
      hydrated && svg && !isOversized
        ? renderSafeSvgToReact(svg, {
            look,
            scopeId: inlineScopeId,
            ariaLabel: diagramAriaLabel,
          })
        : null,
    [hydrated, svg, isOversized, look, inlineScopeId, diagramAriaLabel],
  );
  const modalSvgElement = React.useMemo(
    () =>
      expanded && hydrated && svg && !isOversized
        ? renderSafeSvgToReact(svg, {
            look,
            scopeId: modalScopeId,
            ariaLabel: diagramAriaLabel,
          })
        : null,
    [expanded, hydrated, svg, isOversized, look, modalScopeId, diagramAriaLabel],
  );
  const canRenderDiagram = Boolean(inlineSvgElement);
  const previewSource = React.useMemo(() => {
    const capped = isOversized ? source.slice(0, MAX_MERMAID_FALLBACK_PREVIEW_CHARS) : source;
    return stripBidiOverrides(capped);
  }, [source, isOversized]);

  return (
    <>
      <Surface
        ref={containerRef}
        tone="card"
        className="my-2 min-w-0 max-w-full overflow-hidden shadow-[var(--shadow-card)]"
        data-slot="mermaid-diagram"
        data-testid="mermaid-diagram"
        data-look={look}
        data-theme-sig={themeSig}
      >
        <div
          data-slot="toolbar"
          className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3 py-1.5"
        >
          <span className="inline-flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="tb-bidi-plaintext truncate">{safeTitle ?? "mermaid"}</span>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-micro font-medium text-muted-foreground">
              {isHandDrawn ? "Pencil Sketch" : "Clean"}
            </span>
          </span>
          <div className="tb-touch-row flex shrink-0 items-center gap-1">
            {!validPreRendered ? (
              <IconButton
                size="sm"
                variant={isHandDrawn ? "tonal" : "standard"}
                ariaLabel="Toggle pencil sketch diagram style"
                tooltip={isHandDrawn ? "Switch to Clean style" : "Switch to Pencil Sketch style"}
                pressed={isHandDrawn}
                onClick={() => setLook((prev) => (prev === "handDrawn" ? "classic" : "handDrawn"))}
              >
                <Pencil aria-hidden="true" />
              </IconButton>
            ) : null}
            {canRenderDiagram ? (
              <IconButton
                size="sm"
                ariaLabel={showSource ? messages.hideSource : messages.showSource}
                tooltip={showSource ? messages.hideSource : messages.showSource}
                pressed={showSource}
                onClick={() => setShowSource((v) => !v)}
              >
                {showSource ? <Eye aria-hidden="true" /> : <Code2 aria-hidden="true" />}
              </IconButton>
            ) : null}
            <CopyButton value={previewSource} label={messages.copy} />
            {canRenderDiagram ? (
              <IconButton
                size="sm"
                ariaLabel="Expand diagram"
                tooltip="Expand diagram"
                onClick={() => setExpanded(true)}
              >
                <Maximize2 aria-hidden="true" />
              </IconButton>
            ) : null}
          </div>
        </div>
        {!showSource && inlineSvgElement ? (
          <div
            data-testid="mermaid-svg-stage"
            className={`flex justify-center overflow-x-auto p-5 ${isHandDrawn ? "bg-[var(--pencil-paper)]" : "bg-card"}`}
          >
            {inlineSvgElement}
          </div>
        ) : (
          <div className="bg-surface-code">
            <pre className="tb-bidi-plaintext m-0 overflow-x-auto p-3.5 font-mono text-xs text-foreground">
              {previewSource}
            </pre>
            {isOversized ? (
              <p
                role="status"
                data-testid="mermaid-source-truncated"
                className="m-0 border-t border-border px-3.5 py-2 text-xs text-muted-foreground"
              >
                Diagram source truncated (exceeds {MERMAID_SOURCE_LIMIT.toLocaleString("en-US")}-character
                limit; showing first {MAX_MERMAID_FALLBACK_PREVIEW_CHARS.toLocaleString("en-US")} characters).
              </p>
            ) : null}
          </div>
        )}
      </Surface>

      {inlineSvgElement ? (
        <Dialog open={expanded} onOpenChange={setExpanded}>
          <DialogContent size="xl">
            <DialogHeader>
              <DialogTitle className="tb-bidi-plaintext">
                {safeTitle ?? "Mermaid Diagram"} ({isHandDrawn ? "Pencil Sketch" : "Clean"})
              </DialogTitle>
            </DialogHeader>
            <Surface
              tone="card"
              radius="control"
              padding="lg"
              data-testid="mermaid-modal-stage"
              className={`flex justify-center overflow-auto ${isHandDrawn ? "bg-[var(--pencil-paper)]" : "bg-background"}`}
            >
              {modalSvgElement}
            </Surface>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
