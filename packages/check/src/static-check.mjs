/**
 * Structural Static AST & CSS Contract Verifier (@tabula-ui/check).
 *
 * Uses the real TypeScript Compiler API for .ts/.tsx/.js/.jsx AST walking
 * and PostCSS for .css AST walking — zero fragile regex bypasses.
 */

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import postcss from "postcss";

const TS_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs", ".cts", ".cjs"]);
const JSX_EXTENSIONS = new Set([".tsx", ".jsx"]);
const CSS_EXTENSIONS = new Set([".css"]);

const ALWAYS_IGNORES = ["node_modules", ".git"];
const ROOT_LEVEL_IGNORES = ["dist", ".next", ".wt", "coverage", ".turbo"];

const DEFAULT_PORTABILITY_ALLOWLIST = [
  "tabula-provider",
  "portal-container",
  "display-profile",
  "theme.ts",
  "theme.tsx",
  "theme.mjs",
  "use-theme",
];

const RAW_HTML_CONTROL_TAGS = new Set([
  "input",
  "select",
  "textarea",
  "button",
  "table",
  "dialog",
  "progress",
  "details",
]);

const RAW_HTML_CONTROL_ROLES = new Set([
  "button",
  "switch",
  "checkbox",
  "radio",
  "tab",
  "slider",
  "combobox",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
]);

const LIBRARY_SLOTTED_CUSTOM_ROLES = new Set(["slider"]);

const NATIVELY_FOCUSABLE_TAGS = new Set(["input", "textarea", "select", "button", "a"]);

const CONSUMER_CONTAINER_TAGS = new Set(["div", "section", "article", "aside", "main", "form"]);

const BARE_CSS_ELEMENT_TAGS = new Set([
  "input",
  "select",
  "textarea",
  "button",
  "table",
  "code",
  "pre",
  "kbd",
]);

const PHYSICAL_CSS_PROPS = new Set([
  "padding-left",
  "padding-right",
  "margin-left",
  "margin-right",
  "left",
  "right",
  "border-left",
  "border-right",
  "border-left-width",
  "border-right-width",
  "border-left-color",
  "border-right-color",
  "border-left-style",
  "border-right-style",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "scroll-margin-left",
  "scroll-margin-right",
  "scroll-padding-left",
  "scroll-padding-right",
]);

const PHYSICAL_CSS_VALUE_PROPS = new Set(["text-align", "float", "clear"]);

const PHYSICAL_CSS_4SIDE_SHORTHANDS = new Set([
  "margin",
  "padding",
  "inset",
  "scroll-margin",
  "scroll-padding",
  "border-width",
  "border-style",
  "border-color",
]);

const PHYSICAL_CSS_POSITION_SHORTHANDS = new Set([
  "background-position",
  "background-position-x",
  "background",
  "transform-origin",
  "object-position",
  "mask-position",
  "-webkit-mask-position",
]);

const PHYSICAL_JSX_STYLE_PROPS = new Set([
  "paddingLeft",
  "paddingRight",
  "marginLeft",
  "marginRight",
  "left",
  "right",
  "borderLeft",
  "borderRight",
  "borderLeftWidth",
  "borderRightWidth",
  "borderLeftColor",
  "borderRightColor",
  "borderLeftStyle",
  "borderRightStyle",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
  "scrollMarginLeft",
  "scrollMarginRight",
  "scrollPaddingLeft",
  "scrollPaddingRight",
]);

const FORBIDDEN_RING_JSX_STYLE_PROPS = new Set(["outlineOffset", "outline-offset"]);

function isForbiddenRingJsxStyleProp(key) {
  return FORBIDDEN_RING_JSX_STYLE_PROPS.has(key) || /ring-?offset/i.test(key);
}

const PHYSICAL_JSX_STYLE_VALUE_PROPS = new Set(["textAlign", "float", "clear"]);

const REACT_RUNTIME_MODULES = new Set([
  "react",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
]);

const REACT_CREATE_ELEMENT_EXPORTS = new Set([
  "createElement",
  "jsx",
  "jsxs",
  "jsxDEV",
]);

const CREATE_ELEMENT_CALLEES = new Set([
  "createElement",
  "React.createElement",
  "jsx",
  "jsxs",
  "jsxDEV",
  "_jsx",
  "_jsxs",
]);

const CLASS_HELPER_NAMES = new Set([
  "cva",
  "tv",
  "cn",
  "clsx",
  "cx",
  "twMerge",
  "twJoin",
  "classNames",
  "classnames",
]);

const PHYSICAL_RTL_CLASS_RE =
  /^(?:ml-|mr-|pl-|pr-|left-|right-|border-l(?:$|-)|border-r(?:$|-)|text-left$|text-right$|rounded-l(?:$|-)|rounded-r(?:$|-)|rounded-tl(?:$|-)|rounded-tr(?:$|-)|rounded-bl(?:$|-)|rounded-br(?:$|-)|scroll-ml-|scroll-mr-|scroll-pl-|scroll-pr-|float-left$|float-right$|clear-left$|clear-right$|origin-left$|origin-right$|origin-top-left$|origin-top-right$|origin-bottom-left$|origin-bottom-right$|object-left(?:$|-(?:top|bottom)$)|object-right(?:$|-(?:top|bottom)$))/;

const FORBIDDEN_RING_CLASS_RE =
  /^(?:outline-offset-|ring-offset-|outline-ring(?:\/|$)|ring-ring(?:\/|$))/;

const ALLOW_PHYSICAL_MARKER = "tabula-allow-physical";
const ALLOW_SURFACE_MARKER = "tabula-allow-surface";
const ALLOW_PORTABILITY_MARKER = "tabula-allow-portability";
const ALLOW_HTML_MARKER = "tabula-allow-html";

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function stripVariantPrefixes(token) {
  let t = token.trim();
  // Strip chained Tailwind variants like sm:, hover:, data-[state=open]:, [&>svg]:
  while (t.length > 0) {
    let bracketDepth = 0;
    let colonIdx = -1;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch === "[") bracketDepth++;
      else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
      else if (ch === ":" && bracketDepth === 0) {
        colonIdx = i;
        break;
      }
    }
    if (colonIdx === -1) break;
    t = t.slice(colonIdx + 1);
  }
  if (t.startsWith("!")) t = t.slice(1);
  if (t.endsWith("!")) t = t.slice(0, -1);
  if (t.startsWith("-")) t = t.slice(1);
  return t;
}

function splitCssValueTokens(rawVal) {
  const cleaned = String(rawVal)
    .replace(/!\s*important\s*$/i, "")
    .trim();
  const tokens = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && /\s/.test(ch)) {
      if (cur) {
        tokens.push(cur.toLowerCase());
        cur = "";
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur.toLowerCase());
  return tokens;
}

function isPhysicalCssShorthand(prop, rawVal) {
  const p = prop.toLowerCase();
  const cleaned = String(rawVal)
    .replace(/!\s*important\s*$/i, "")
    .trim()
    .toLowerCase();
  if (!cleaned) return false;

  if (PHYSICAL_CSS_4SIDE_SHORTHANDS.has(p)) {
    const tokens = splitCssValueTokens(cleaned);
    // 4-value form: top right bottom left -> physical asymmetry whenever right !== left
    if (tokens.length === 4 && tokens[1] !== tokens[3]) {
      return true;
    }
    return false;
  }

  if (p === "border-radius") {
    const halves = cleaned.split("/").map((h) => splitCssValueTokens(h));
    for (const tokens of halves) {
      if (tokens.length === 2 && tokens[0] !== tokens[1]) return true;
      if (tokens.length === 3 && (tokens[0] !== tokens[1] || tokens[0] !== tokens[2])) return true;
      if (tokens.length === 4 && (tokens[0] !== tokens[1] || tokens[3] !== tokens[2])) return true;
    }
    return false;
  }

  if (PHYSICAL_CSS_POSITION_SHORTHANDS.has(p)) {
    const tokens = splitCssValueTokens(cleaned);
    if (tokens.includes("left") || tokens.includes("right")) return true;
  }

  return false;
}

function isPhysicalArbitraryClass(baseTok) {
  const m = baseTok.match(/^\[([^:\]]+):(.+)\]$/);
  if (!m) return false;
  const prop = m[1].trim().toLowerCase();
  const val = m[2].trim().replace(/_/g, " ").toLowerCase();
  if (PHYSICAL_CSS_PROPS.has(prop)) return true;
  if (PHYSICAL_CSS_VALUE_PROPS.has(prop) && (val === "left" || val === "right")) return true;
  return isPhysicalCssShorthand(prop, val);
}

function shouldIgnorePath(filePath, root, userIgnorePatterns) {
  const relFromRoot = toPosix(path.relative(root, filePath));
  const segments = relFromRoot.split("/");
  for (const pat of ALWAYS_IGNORES) {
    if (segments.includes(pat)) return true;
  }
  // Ignore build/cache directories only at root top-level, never inside src/ (e.g. src/dist/Raw.tsx)
  for (const pat of ROOT_LEVEL_IGNORES) {
    if (segments[0] === pat) return true;
  }
  for (const pat of userIgnorePatterns) {
    if (!pat) continue;
    if (segments.includes(pat)) return true;
    if (relFromRoot === pat || relFromRoot.startsWith(`${pat}/`) || relFromRoot.includes(`/${pat}/`)) {
      return true;
    }
    if (pat.startsWith("*.") && relFromRoot.endsWith(pat.slice(1))) return true;
  }
  if (relFromRoot.endsWith(".d.ts")) return true;
  return false;
}

function walkFiles(
  targetPath,
  root,
  userIgnorePatterns,
  results = [],
  visitedRealDirs = new Set()
) {
  let stat;
  try {
    stat = fs.statSync(targetPath);
  } catch {
    return results;
  }
  if (stat.isFile()) {
    // Explicit file targets are always honored unless .d.ts
    if (!targetPath.endsWith(".d.ts")) {
      results.push(targetPath);
    }
    return results;
  }
  if (!stat.isDirectory()) return results;

  let realDir;
  try {
    realDir = fs.realpathSync(targetPath);
  } catch {
    return results;
  }
  if (visitedRealDirs.has(realDir)) return results;
  visitedRealDirs.add(realDir);

  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    const full = path.join(targetPath, entry.name);
    if (shouldIgnorePath(full, root, userIgnorePatterns)) continue;

    if (entry.isSymbolicLink()) {
      let linkStat;
      try {
        linkStat = fs.statSync(full);
      } catch {
        continue; // Ignore dangling symlinks safely
      }
      if (linkStat.isDirectory()) {
        walkFiles(full, root, userIgnorePatterns, results, visitedRealDirs);
      } else if (linkStat.isFile()) {
        results.push(full);
      }
    } else if (entry.isDirectory()) {
      walkFiles(full, root, userIgnorePatterns, results, visitedRealDirs);
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function isInsidePrimitivesDir(filePath, root, srcDirs, primitivesDir) {
  if (!primitivesDir) return false;
  const normFile = toPosix(path.resolve(filePath));
  const normPrim = toPosix(primitivesDir).replace(/^\/+|\/+$/g, "");
  if (!normPrim) return false;

  const candidateRoots = [path.resolve(root, normPrim)];
  for (const s of srcDirs) {
    candidateRoots.push(path.resolve(s, normPrim));
  }
  for (const cand of candidateRoots) {
    const normCand = toPosix(cand);
    if (normFile === normCand || normFile.startsWith(`${normCand}/`)) {
      return true;
    }
  }
  return false;
}

function getLineCol(sf, pos) {
  const lc = sf.getLineAndCharacterOfPosition(pos);
  return { line: lc.line + 1, column: lc.character + 1 };
}

function hasLineAllowMarker(sourceText, line1Based, marker) {
  const lines = sourceText.split(/\r?\n/);
  const cur = lines[line1Based - 1] ?? "";
  const prev = lines[line1Based - 2] ?? "";
  return cur.includes(marker) || prev.includes(marker);
}

function hasNodeAllowMarker(sourceText, sf, node, marker) {
  const { line } = getLineCol(sf, node.getStart(sf));
  if (hasLineAllowMarker(sourceText, line, marker)) return true;
  const leading = ts.getLeadingCommentRanges(sourceText, node.pos) ?? [];
  for (const r of leading) {
    if (sourceText.slice(r.pos, r.end).includes(marker)) return true;
  }
  const trailing = ts.getTrailingCommentRanges(sourceText, node.end) ?? [];
  for (const r of trailing) {
    if (sourceText.slice(r.pos, r.end).includes(marker)) return true;
  }
  return false;
}

function getJsxTagName(node) {
  const tag = node.tagName;
  if (ts.isIdentifier(tag)) return tag.text;
  if (ts.isPropertyAccessExpression(tag)) return tag.getText();
  if (ts.isJsxNamespacedName(tag)) return `${tag.namespace.text}:${tag.name.text}`;
  return "";
}

function getJsxAttribute(node, attrName) {
  for (const prop of node.attributes.properties) {
    if (ts.isJsxAttribute(prop) && prop.name.getText() === attrName) {
      return prop;
    }
  }
  return null;
}

function collectStringLiterals(node, out = []) {
  if (!node) return out;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    out.push({ text: node.text, node });
    return out;
  }
  if (ts.isTemplateExpression(node)) {
    out.push({ text: node.head.text, node: node.head });
    for (const span of node.templateSpans) {
      collectStringLiterals(span.expression, out);
      out.push({ text: span.literal.text, node: span.literal });
    }
    return out;
  }
  ts.forEachChild(node, (child) => {
    collectStringLiterals(child, out);
  });
  return out;
}

function getJsxAttributeStrings(attr) {
  if (!attr || !attr.initializer) return [];
  if (ts.isStringLiteral(attr.initializer)) {
    return [{ text: attr.initializer.text, node: attr.initializer }];
  }
  if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
    return collectStringLiterals(attr.initializer.expression, []);
  }
  return [];
}

function isHiddenFileInput(jsxNode) {
  const typeAttr = getJsxAttribute(jsxNode, "type");
  const typeVals = getJsxAttributeStrings(typeAttr).map((x) => x.text.trim().toLowerCase());
  if (!typeVals.includes("file")) return false;

  const hiddenAttr = getJsxAttribute(jsxNode, "hidden");
  if (hiddenAttr) {
    if (!hiddenAttr.initializer) return true; // boolean `hidden`
    if (
      ts.isJsxExpression(hiddenAttr.initializer) &&
      hiddenAttr.initializer.expression &&
      hiddenAttr.initializer.expression.kind === ts.SyntaxKind.TrueKeyword
    ) {
      return true;
    }
  }

  const classAttr = getJsxAttribute(jsxNode, "className") ?? getJsxAttribute(jsxNode, "class");
  const classStrings = getJsxAttributeStrings(classAttr);
  for (const { text } of classStrings) {
    const tokens = text.split(/\s+/).map(stripVariantPrefixes);
    if (tokens.includes("sr-only") || tokens.includes("hidden")) {
      return true;
    }
  }
  return false;
}

function isClassBearingExpression(node) {
  let cur = node.parent;
  while (cur) {
    if (ts.isJsxAttribute(cur)) {
      const name = cur.name.getText();
      return name === "className" || name === "class" || /Class(?:Name|es)?$/.test(name);
    }
    if (ts.isCallExpression(cur)) {
      const expr = cur.expression;
      const fnName = ts.isIdentifier(expr)
        ? expr.text
        : ts.isPropertyAccessExpression(expr)
          ? expr.name.text
          : "";
      if (CLASS_HELPER_NAMES.has(fnName)) return true;
      // Allow array/string builders like `["flex", "pl-4"].filter(Boolean).join(" ")` inside className/cn/cva/tv
      if (
        ts.isPropertyAccessExpression(expr) &&
        (fnName === "join" || fnName === "filter" || fnName === "map" || fnName === "concat")
      ) {
        cur = cur.parent;
        continue;
      }
      // Stop climbing past unrelated function calls (like console.log or t(...))
      return false;
    }
    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name)) {
      if (/(?:Class|Classes|ClassName|Variants)$/.test(cur.name.text)) return true;
    }
    if (ts.isPropertyAssignment(cur) && ts.isIdentifier(cur.name)) {
      if (cur.name.text === "className" || /(?:Class|Classes|ClassName)$/.test(cur.name.text)) {
        return true;
      }
    }
    if (
      ts.isFunctionLike(cur) ||
      ts.isSourceFile(cur) ||
      ts.isImportDeclaration(cur) ||
      ts.isExportDeclaration(cur)
    ) {
      return false;
    }
    cur = cur.parent;
  }
  return false;
}

function getClassRenderMember(classNode) {
  if (!ts.isClassDeclaration(classNode) && !ts.isClassExpression(classNode)) return null;
  for (const member of classNode.members) {
    const memberName =
      member.name && (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name))
        ? member.name.text
        : null;
    if (memberName !== "render") continue;
    if (ts.isMethodDeclaration(member) && member.body) {
      return member;
    }
    if (ts.isPropertyDeclaration(member) && member.initializer) {
      const init = unwrapComponentExpr(member.initializer);
      if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
        return init;
      }
    }
  }
  return null;
}

function unwrapComponentExpr(expr) {
  if (!expr) return null;
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr)) {
    return unwrapComponentExpr(expr.expression);
  }
  if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr) || ts.isClassExpression(expr)) {
    return expr;
  }
  if (ts.isCallExpression(expr)) {
    const callee = expr.expression.getText();
    if (
      callee === "forwardRef" ||
      callee === "React.forwardRef" ||
      callee === "memo" ||
      callee === "React.memo" ||
      callee === "Object.assign"
    ) {
      if (expr.arguments.length > 0) {
        return unwrapComponentExpr(expr.arguments[0]);
      }
    }
  }
  return expr;
}

function analyzeComponentBody(fnNode, localComponentMap, visited = new Set()) {
  let hasJsx = false;
  let hasDataSlot = false;
  let hasOnlyContextProvider = true;
  const renderedLocalComponents = new Set();

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      hasJsx = true;
      const tag = getJsxTagName(node);
      if (
        !tag.endsWith(".Provider") &&
        !tag.endsWith("Context") &&
        !tag.endsWith("PortalScope") &&
        !tag.endsWith("Primitive.Root")
      ) {
        hasOnlyContextProvider = false;
      }
      if (getJsxAttribute(node, "data-slot")) {
        hasDataSlot = true;
      }
      if (/^[A-Z]/.test(tag) && !tag.includes(".") && localComponentMap.has(tag)) {
        renderedLocalComponents.add(tag);
      }
    } else if (ts.isJsxFragment(node)) {
      hasJsx = true;
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression.getText();
      if (callee === "createElement" || callee === "React.createElement") {
        hasJsx = true;
        hasOnlyContextProvider = false;
        const propsArg = node.arguments[1];
        if (propsArg && ts.isObjectLiteralExpression(propsArg)) {
          for (const p of propsArg.properties) {
            if (ts.isPropertyAssignment(p)) {
              const key = p.name.getText().replace(/^["']|["']$/g, "");
              if (key === "data-slot") hasDataSlot = true;
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(fnNode);

  if (!hasDataSlot && renderedLocalComponents.size > 0) {
    for (const targetName of renderedLocalComponents) {
      if (visited.has(targetName)) continue;
      visited.add(targetName);
      const targetNode = localComponentMap.get(targetName);
      if (targetNode) {
        const sub = analyzeComponentBody(targetNode, localComponentMap, visited);
        if (sub.hasDataSlot) {
          hasDataSlot = true;
          break;
        }
      }
    }
  }

  return { hasJsx, hasDataSlot, hasOnlyContextProvider: hasJsx && hasOnlyContextProvider };
}

function hasExportModifier(node) {
  return Boolean(
    node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

function checkComponentDataSlotCoverage(sf, relFile, violations) {
  /** @type {Map<string, ts.Node>} */
  const localDecls = new Map();
  /** @type {Array<{ name: string, node: ts.Node, reportNode: ts.Node }>} */
  const exportedComponents = [];

  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      localDecls.set(stmt.name.text, stmt);
      if (hasExportModifier(stmt)) {
        exportedComponents.push({ name: stmt.name.text, node: stmt, reportNode: stmt.name });
      }
    } else if (ts.isFunctionDeclaration(stmt) && !stmt.name && hasExportModifier(stmt)) {
      exportedComponents.push({ name: "default", node: stmt, reportNode: stmt });
    } else if (ts.isClassDeclaration(stmt) && stmt.name) {
      localDecls.set(stmt.name.text, stmt);
      if (hasExportModifier(stmt)) {
        exportedComponents.push({ name: stmt.name.text, node: stmt, reportNode: stmt.name });
      }
    } else if (ts.isClassDeclaration(stmt) && !stmt.name && hasExportModifier(stmt)) {
      exportedComponents.push({ name: "default", node: stmt, reportNode: stmt });
    } else if (ts.isVariableStatement(stmt)) {
      const exported = hasExportModifier(stmt);
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const unwrapped = unwrapComponentExpr(decl.initializer);
          if (unwrapped) {
            localDecls.set(decl.name.text, unwrapped);
            if (exported) {
              exportedComponents.push({ name: decl.name.text, node: unwrapped, reportNode: decl.name });
            }
          }
        }
      }
    }
  }

  // Handle `export { Button, ButtonGroup as Group }` and `export default Button`
  const seenExportNodes = new Set(exportedComponents.map((e) => e.node));
  for (const stmt of sf.statements) {
    if (ts.isExportDeclaration(stmt) && stmt.exportClause && ts.isNamedExports(stmt.exportClause) && !stmt.moduleSpecifier) {
      for (const spec of stmt.exportClause.elements) {
        const localName = (spec.propertyName ?? spec.name).text;
        const exportName = spec.name.text;
        const declNode = localDecls.get(localName);
        if (declNode && !seenExportNodes.has(declNode)) {
          seenExportNodes.add(declNode);
          exportedComponents.push({ name: exportName, node: declNode, reportNode: spec.name });
        }
      }
    } else if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
      if (ts.isIdentifier(stmt.expression)) {
        const declNode = localDecls.get(stmt.expression.text);
        if (declNode && !seenExportNodes.has(declNode)) {
          seenExportNodes.add(declNode);
          exportedComponents.push({ name: stmt.expression.text, node: declNode, reportNode: stmt.expression });
        }
      } else {
        const unwrapped = unwrapComponentExpr(stmt.expression);
        if (
          unwrapped &&
          (ts.isArrowFunction(unwrapped) ||
            ts.isFunctionExpression(unwrapped) ||
            ts.isClassExpression(unwrapped))
        ) {
          exportedComponents.push({ name: "default", node: unwrapped, reportNode: stmt });
        }
      }
    }
  }

  let checkedCount = 0;
  for (const comp of exportedComponents) {
    if (comp.name !== "default" && !/^[A-Z]/.test(comp.name)) continue;

    // Resolve alias chains like `export const Foo = Bar`
    let target = comp.node;
    if (ts.isIdentifier(target) && localDecls.has(target.text)) {
      target = localDecls.get(target.text);
    }

    let analysisTarget = null;
    if (
      ts.isFunctionDeclaration(target) ||
      ts.isFunctionExpression(target) ||
      ts.isArrowFunction(target)
    ) {
      analysisTarget = target;
    } else if (ts.isClassDeclaration(target) || ts.isClassExpression(target)) {
      if (getClassRenderMember(target)) {
        analysisTarget = target;
      }
    }

    if (!analysisTarget) {
      continue;
    }

    const analysis = analyzeComponentBody(analysisTarget, localDecls);
    if (!analysis.hasJsx || analysis.hasOnlyContextProvider) continue;

    checkedCount++;
    if (!analysis.hasDataSlot) {
      const { line, column } = getLineCol(sf, comp.reportNode.getStart(sf));
      violations.push({
        rule: "missing-data-slot",
        file: relFile,
        line,
        column,
        message: `Exported primitive component "${comp.name}" does not render a data-slot="..." attribute.`,
      });
    }
  }
  return checkedCount;
}

function isTypeOnlyPosition(node) {
  let cur = node.parent;
  while (cur) {
    if (
      ts.isTypeNode(cur) ||
      ts.isTypeAliasDeclaration(cur) ||
      ts.isInterfaceDeclaration(cur) ||
      ts.isTypeQueryNode(cur)
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function isStorageRuntimeAccess(node) {
  if (isTypeOnlyPosition(node)) return false;

  // Bracket access: window["localStorage"], globalThis["sessionStorage"]
  if (ts.isElementAccessExpression(node) && node.argumentExpression) {
    const objText = node.expression.getText();
    if (objText === "window" || objText === "globalThis" || objText === "self") {
      const arg = node.argumentExpression;
      if (
        (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) &&
        (arg.text === "localStorage" || arg.text === "sessionStorage")
      ) {
        return true;
      }
    }
    return false;
  }

  // Destructuring: const { localStorage } = window / globalThis
  if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
    const initText = node.initializer.getText();
    if (initText === "window" || initText === "globalThis" || initText === "self") {
      for (const el of node.name.elements) {
        const propName = (el.propertyName ?? el.name).getText();
        if (propName === "localStorage" || propName === "sessionStorage") return true;
      }
    }
    return false;
  }

  if (!ts.isIdentifier(node) || (node.text !== "localStorage" && node.text !== "sessionStorage")) {
    return false;
  }
  const p = node.parent;
  if (!p) return false;
  if (ts.isPropertyAssignment(p) && p.name === node) return false;
  if (ts.isParameter(p) && p.name === node) return false;
  if (ts.isVariableDeclaration(p) && p.name === node) return false;
  if (ts.isImportSpecifier(p) || ts.isBindingElement(p)) return false;
  if (ts.isPropertySignature(p) && p.name === node) return false;
  if (ts.isPropertyAccessExpression(p) && p.name === node) {
    const objText = p.expression.getText();
    return objText === "window" || objText === "globalThis" || objText === "self";
  }
  return true;
}

function isDocumentElementAccess(node) {
  if (isTypeOnlyPosition(node)) return false;

  // Property access: document.documentElement
  if (ts.isPropertyAccessExpression(node) && node.name.text === "documentElement") {
    const objText = node.expression.getText();
    return objText === "document" || objText === "window.document" || objText === "globalThis.document";
  }

  // Bracket access: document["documentElement"]
  if (ts.isElementAccessExpression(node) && node.argumentExpression) {
    const objText = node.expression.getText();
    if (objText === "document" || objText === "window.document" || objText === "globalThis.document") {
      const arg = node.argumentExpression;
      if (
        (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) &&
        arg.text === "documentElement"
      ) {
        return true;
      }
    }
    return false;
  }

  // Destructuring: const { documentElement } = document
  if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
    const initText = node.initializer.getText();
    if (initText === "document" || initText === "window.document" || initText === "globalThis.document") {
      for (const el of node.name.elements) {
        const propName = (el.propertyName ?? el.name).getText();
        if (propName === "documentElement") return true;
      }
    }
  }

  return false;
}

function extractObjectPropKey(prop, localConstSingleString = null) {
  if (ts.isShorthandPropertyAssignment(prop)) {
    return prop.name.text;
  }
  if (!ts.isPropertyAssignment(prop)) return null;
  if (ts.isComputedPropertyName(prop.name)) {
    const inner = unwrapStyleExpr(prop.name.expression);
    if (!inner) return null;
    if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) {
      return inner.text;
    }
    if (ts.isIdentifier(inner) && localConstSingleString?.has(inner.text)) {
      return localConstSingleString.get(inner.text);
    }
    return null;
  }
  return prop.name.getText().replace(/^["']|["']$/g, "");
}

function getObjectLiteralProp(objLit, keyName, localConstSingleString = null) {
  if (!objLit || !ts.isObjectLiteralExpression(objLit)) return null;
  for (const prop of objLit.properties) {
    const key = extractObjectPropKey(prop, localConstSingleString);
    if (key === keyName) {
      return ts.isPropertyAssignment(prop) ? prop.initializer : prop.name;
    }
  }
  return null;
}

function collectResolvedStringLiterals(expr, localStringBindings, out = []) {
  if (!expr) return out;
  const seen = new Set();
  function walk(node) {
    if (!node) return;
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      out.push({ text: node.text, node });
      return;
    }
    if (
      ts.isIdentifier(node) &&
      !(node.parent && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) &&
      !(node.parent && ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
      localStringBindings?.has(node.text) &&
      !seen.has(node.text)
    ) {
      seen.add(node.text);
      for (const entry of localStringBindings.get(node.text)) {
        out.push(entry);
      }
      return;
    }
    ts.forEachChild(node, walk);
  }
  walk(expr);
  return out;
}

function findObjectPropsInExpr(
  rawExpr,
  targetKeys,
  localStyleBindings,
  localConstSingleString,
  seenIdentifiers = new Set(),
  out = []
) {
  const expr = unwrapStyleExpr(rawExpr);
  if (!expr) return out;
  if (ts.isConditionalExpression(expr)) {
    findObjectPropsInExpr(
      expr.whenTrue,
      targetKeys,
      localStyleBindings,
      localConstSingleString,
      new Set(seenIdentifiers),
      out
    );
    findObjectPropsInExpr(
      expr.whenFalse,
      targetKeys,
      localStyleBindings,
      localConstSingleString,
      new Set(seenIdentifiers),
      out
    );
    return out;
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return findObjectPropsInExpr(
        expr.right,
        targetKeys,
        localStyleBindings,
        localConstSingleString,
        seenIdentifiers,
        out
      );
    }
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      findObjectPropsInExpr(
        expr.left,
        targetKeys,
        localStyleBindings,
        localConstSingleString,
        new Set(seenIdentifiers),
        out
      );
      findObjectPropsInExpr(
        expr.right,
        targetKeys,
        localStyleBindings,
        localConstSingleString,
        new Set(seenIdentifiers),
        out
      );
      return out;
    }
  }
  if (ts.isObjectLiteralExpression(expr)) {
    for (const prop of expr.properties) {
      if (ts.isSpreadAssignment(prop)) {
        findObjectPropsInExpr(
          prop.expression,
          targetKeys,
          localStyleBindings,
          localConstSingleString,
          new Set(seenIdentifiers),
          out
        );
        continue;
      }
      const key = extractObjectPropKey(prop, localConstSingleString);
      if (key && targetKeys.includes(key)) {
        const valueExpr = ts.isPropertyAssignment(prop) ? prop.initializer : prop.name;
        out.push({ prop, valueExpr });
      }
    }
    return out;
  }
  if (ts.isIdentifier(expr) && localStyleBindings && !seenIdentifiers.has(expr.text)) {
    const binding = localStyleBindings.get(expr.text);
    if (binding && binding.literals.length > 0) {
      const nextSeen = new Set(seenIdentifiers);
      nextSeen.add(expr.text);
      for (const lit of binding.literals) {
        findObjectPropsInExpr(
          lit,
          targetKeys,
          localStyleBindings,
          localConstSingleString,
          new Set(nextSeen),
          out
        );
      }
    }
  }
  return out;
}

function findUnsafeHtmlPropInExpr(
  rawExpr,
  localStyleBindings,
  localConstSingleString
) {
  const matches = findObjectPropsInExpr(
    rawExpr,
    ["dangerouslySetInnerHTML"],
    localStyleBindings,
    localConstSingleString
  );
  return matches.length > 0 ? matches[0].prop : null;
}

function isHiddenFileInputPropsObj(propsArg) {
  if (!propsArg || !ts.isObjectLiteralExpression(propsArg)) return false;
  const typeExpr = getObjectLiteralProp(propsArg, "type");
  const typeVals = collectStringLiterals(typeExpr, []).map((x) => x.text.trim().toLowerCase());
  if (!typeVals.includes("file")) return false;

  const hiddenExpr = getObjectLiteralProp(propsArg, "hidden");
  if (hiddenExpr && hiddenExpr.kind === ts.SyntaxKind.TrueKeyword) return true;

  const classExpr =
    getObjectLiteralProp(propsArg, "className") ?? getObjectLiteralProp(propsArg, "class");
  for (const { text } of collectStringLiterals(classExpr, [])) {
    const tokens = text.split(/\s+/).map(stripVariantPrefixes);
    if (tokens.includes("sr-only") || tokens.includes("hidden")) return true;
  }
  return false;
}

function collectCreateElementAliases(sf) {
  const directCallees = new Set(CREATE_ELEMENT_CALLEES);
  const namespaces = new Set(["React"]);

  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) continue;
    if (!ts.isStringLiteral(stmt.moduleSpecifier)) continue;
    const modName = stmt.moduleSpecifier.text;
    if (!REACT_RUNTIME_MODULES.has(modName)) continue;

    if (stmt.importClause.name) {
      namespaces.add(stmt.importClause.name.text);
    }
    const bindings = stmt.importClause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) {
      namespaces.add(bindings.name.text);
    } else if (bindings && ts.isNamedImports(bindings)) {
      for (const spec of bindings.elements) {
        const importedName = (spec.propertyName ?? spec.name).text;
        if (REACT_CREATE_ELEMENT_EXPORTS.has(importedName)) {
          directCallees.add(spec.name.text);
        }
      }
    }
  }

  // Track local destructuring / aliasing (e.g. `const { createElement: ce } = R`, `const ce = R.createElement`)
  function collectLocalAliases(node) {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const init = node.initializer;
      // require("react") / require("react/jsx-runtime")
      const isReactRequire =
        ts.isCallExpression(init) &&
        ts.isIdentifier(init.expression) &&
        init.expression.text === "require" &&
        init.arguments.length === 1 &&
        ts.isStringLiteral(init.arguments[0]) &&
        REACT_RUNTIME_MODULES.has(init.arguments[0].text);

      if (ts.isIdentifier(node.name)) {
        if (isReactRequire) {
          namespaces.add(node.name.text);
        } else if (ts.isIdentifier(init) && directCallees.has(init.text)) {
          directCallees.add(node.name.text);
        } else if (
          ts.isPropertyAccessExpression(init) &&
          namespaces.has(init.expression.getText()) &&
          REACT_CREATE_ELEMENT_EXPORTS.has(init.name.text)
        ) {
          directCallees.add(node.name.text);
        } else if (
          ts.isElementAccessExpression(init) &&
          init.argumentExpression &&
          (ts.isStringLiteral(init.argumentExpression) ||
            ts.isNoSubstitutionTemplateLiteral(init.argumentExpression)) &&
          namespaces.has(init.expression.getText()) &&
          REACT_CREATE_ELEMENT_EXPORTS.has(init.argumentExpression.text)
        ) {
          directCallees.add(node.name.text);
        }
      } else if (ts.isObjectBindingPattern(node.name)) {
        const fromNamespace = isReactRequire || namespaces.has(init.getText());
        if (fromNamespace) {
          for (const el of node.name.elements) {
            const propName = (el.propertyName ?? el.name).getText().replace(/^["']|["']$/g, "");
            if (REACT_CREATE_ELEMENT_EXPORTS.has(propName) && ts.isIdentifier(el.name)) {
              directCallees.add(el.name.text);
            }
          }
        }
      }
    }
    ts.forEachChild(node, collectLocalAliases);
  }
  collectLocalAliases(sf);

  return { directCallees, namespaces };
}

function isCreateElementCallExpr(expr, aliases) {
  if (ts.isIdentifier(expr)) {
    return aliases.directCallees.has(expr.text);
  }
  if (ts.isPropertyAccessExpression(expr)) {
    return (
      aliases.namespaces.has(expr.expression.getText()) &&
      REACT_CREATE_ELEMENT_EXPORTS.has(expr.name.text)
    );
  }
  if (
    ts.isElementAccessExpression(expr) &&
    expr.argumentExpression &&
    (ts.isStringLiteral(expr.argumentExpression) ||
      ts.isNoSubstitutionTemplateLiteral(expr.argumentExpression))
  ) {
    return (
      aliases.namespaces.has(expr.expression.getText()) &&
      REACT_CREATE_ELEMENT_EXPORTS.has(expr.argumentExpression.text)
    );
  }
  return aliases.directCallees.has(expr.getText());
}

function formatScopeClause(primitivesDir) {
  return primitivesDir ? `outside "${primitivesDir}"` : "in consumer mode";
}

function checkCreateElementRawControl(
  callNode,
  sf,
  relFile,
  ctx,
  createElementAliases,
  localConstSingleString,
  localStyleBindings,
  localStringBindings
) {
  if (!isCreateElementCallExpr(callNode.expression, createElementAliases)) return;
  const callee = callNode.expression.getText();
  const tagArg = callNode.arguments[0];
  let tag = null;
  if (tagArg && (ts.isStringLiteral(tagArg) || ts.isNoSubstitutionTemplateLiteral(tagArg))) {
    tag = tagArg.text;
  } else if (tagArg && ts.isIdentifier(tagArg) && localConstSingleString?.has(tagArg.text)) {
    tag = localConstSingleString.get(tagArg.text);
  }
  if (!tag || !/^[a-z]/.test(tag)) return;
  const propsArg = callNode.arguments[1];
  const scopeClause = formatScopeClause(ctx.primitivesDir);

  if (RAW_HTML_CONTROL_TAGS.has(tag)) {
    if (!(tag === "input" && isHiddenFileInputPropsObj(propsArg))) {
      const { line, column } = getLineCol(sf, callNode.getStart(sf));
      violationsPush(
        ctx.violations,
        "raw-html-control",
        relFile,
        line,
        column,
        `Raw HTML control via ${callee}("${tag}") ${scopeClause}; use a Tabula UI primitive instead.`
      );
    }
  }

  if (propsArg) {
    const roleMatches = findObjectPropsInExpr(
      propsArg,
      ["role"],
      localStyleBindings,
      localConstSingleString
    );
    const hasDataSlot =
      findObjectPropsInExpr(propsArg, ["data-slot"], localStyleBindings, localConstSingleString)
        .length > 0;
    for (const { valueExpr } of roleMatches) {
      for (const { text } of collectResolvedStringLiterals(valueExpr, localStringBindings)) {
        const roleVal = text.trim().toLowerCase();
        if (
          RAW_HTML_CONTROL_ROLES.has(roleVal) &&
          !(ctx.mode === "library" && hasDataSlot && LIBRARY_SLOTTED_CUSTOM_ROLES.has(roleVal))
        ) {
          const { line, column } = getLineCol(sf, valueExpr.getStart(sf));
          violationsPush(
            ctx.violations,
            "raw-html-control",
            relFile,
            line,
            column,
            `Raw ${callee}("${tag}", { role: "${roleVal}" }) ${scopeClause}; use a Tabula primitive instead.`
          );
        }
      }
    }
  }
}

function checkCreateElementInlineStyle(
  callNode,
  sourceText,
  sf,
  relFile,
  violations,
  inPrimitives,
  createElementAliases,
  localStyleBindings,
  localConstSingleString,
  localStringBindings,
  inspectClassStringNode
) {
  if (!isCreateElementCallExpr(callNode.expression, createElementAliases)) return;
  const propsArg = callNode.arguments[1];
  if (!propsArg) return;

  const styleMatches = findObjectPropsInExpr(
    propsArg,
    ["style"],
    localStyleBindings,
    localConstSingleString
  );
  for (const { prop, valueExpr } of styleMatches) {
    if (
      !hasNodeAllowMarker(sourceText, sf, prop, ALLOW_PHYSICAL_MARKER) &&
      !hasNodeAllowMarker(sourceText, sf, callNode, ALLOW_PHYSICAL_MARKER)
    ) {
      inspectStyleExpression(
        valueExpr,
        sourceText,
        sf,
        relFile,
        violations,
        inPrimitives,
        localStyleBindings
      );
    }
  }

  if (inspectClassStringNode) {
    const classMatches = findObjectPropsInExpr(
      propsArg,
      ["className", "class"],
      localStyleBindings,
      localConstSingleString
    );
    for (const { prop, valueExpr } of classMatches) {
      const physicalAllowed =
        hasNodeAllowMarker(sourceText, sf, prop, ALLOW_PHYSICAL_MARKER) ||
        hasNodeAllowMarker(sourceText, sf, callNode, ALLOW_PHYSICAL_MARKER);
      for (const entry of collectResolvedStringLiterals(valueExpr, localStringBindings)) {
        inspectClassStringNode(entry.node, entry.text, physicalAllowed);
      }
    }
  }

  const unsafeHtmlProp = findUnsafeHtmlPropInExpr(
    propsArg,
    localStyleBindings,
    localConstSingleString
  );
  if (
    unsafeHtmlProp &&
    !hasNodeAllowMarker(sourceText, sf, unsafeHtmlProp, ALLOW_HTML_MARKER) &&
    !hasNodeAllowMarker(sourceText, sf, callNode, ALLOW_HTML_MARKER)
  ) {
    const { line, column } = getLineCol(sf, callNode.getStart(sf));
    violationsPush(
      violations,
      "unsafe-raw-html",
      relFile,
      line,
      column,
      `Forbidden dangerouslySetInnerHTML in ${callNode.expression.getText()}; use MarkdownView/MermaidDiagram or allowlist with /* ${ALLOW_HTML_MARKER} */.`
    );
  }
}

function extractStylePropKey(prop) {
  if (ts.isShorthandPropertyAssignment(prop)) {
    return prop.name.text;
  }
  if (!ts.isPropertyAssignment(prop)) return null;
  if (ts.isComputedPropertyName(prop.name)) {
    const inner = prop.name.expression;
    if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) {
      return inner.text;
    }
    return null;
  }
  return prop.name.getText().replace(/^["']|["']$/g, "");
}

function unwrapStyleExpr(expr) {
  let cur = expr;
  while (
    cur &&
    (ts.isParenthesizedExpression(cur) ||
      ts.isAsExpression(cur) ||
      ts.isSatisfiesExpression(cur) ||
      ts.isNonNullExpression(cur))
  ) {
    cur = cur.expression;
  }
  return cur;
}

function collectLocalStyleBindings(sf) {
  /** @type {Map<string, { literals: ts.ObjectLiteralExpression[], hasNonLiteral: boolean }>} */
  const bindings = new Map();
  const markNonLiteral = (name) => {
    const entry = bindings.get(name) ?? { literals: [], hasNonLiteral: false };
    entry.hasNonLiteral = true;
    bindings.set(name, entry);
  };

  function walk(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const name = node.name.text;
      const isConst = Boolean(
        node.parent &&
          ts.isVariableDeclarationList(node.parent) &&
          (node.parent.flags & ts.NodeFlags.Const) !== 0
      );
      const init = node.initializer ? unwrapStyleExpr(node.initializer) : null;
      if (isConst && init && ts.isObjectLiteralExpression(init)) {
        const entry = bindings.get(name) ?? { literals: [], hasNonLiteral: false };
        entry.literals.push(init);
        bindings.set(name, entry);
      } else {
        markNonLiteral(name);
      }
    } else if (ts.isParameter(node) && ts.isIdentifier(node.name)) {
      markNonLiteral(node.name.text);
    }
    ts.forEachChild(node, (child) => {
      walk(child);
    });
  }
  walk(sf);
  return bindings;
}

function isAllowedPrimitiveStyleSpread(spreadExpr) {
  const inner = unwrapStyleExpr(spreadExpr);
  if (!inner) return false;
  const text = inner.getText().trim();
  return text === "style" || text === "props.style" || text === "cssVars";
}

function inspectStyleObjectLiteral(expr, sourceText, sf, relFile, violations, inPrimitives) {
  const propNames = new Set();
  for (const prop of expr.properties) {
    const key = extractStylePropKey(prop);
    if (key) propNames.add(key);
  }
  const is2dCanvasRect =
    propNames.has("left") &&
    propNames.has("top") &&
    propNames.has("width") &&
    propNames.has("height");

  for (const prop of expr.properties) {
    if (hasNodeAllowMarker(sourceText, sf, prop, ALLOW_PHYSICAL_MARKER)) continue;

    // Flag unannotated object spreads in style={{ ...box }} (cannot statically guarantee logical RTL)
    if (ts.isSpreadAssignment(prop)) {
      if (inPrimitives && isAllowedPrimitiveStyleSpread(prop.expression)) {
        continue;
      }
      const { line, column } = getLineCol(sf, prop.getStart(sf));
      violationsPush(
        violations,
        "physical-rtl-css",
        relFile,
        line,
        column,
        `Unverified inline style spread "...${prop.expression.getText()}" may introduce physical RTL properties; specify logical inline properties explicitly or allowlist with /* ${ALLOW_PHYSICAL_MARKER} */.`
      );
      continue;
    }

    const key = extractStylePropKey(prop);
    if (!key) continue;

    // Rule 3c (JSX inline style): Forbidden outlineOffset / ringOffset overrides
    if (isForbiddenRingJsxStyleProp(key)) {
      const { line, column } = getLineCol(sf, prop.getStart(sf));
      violationsPush(
        violations,
        "css-forbidden-ring",
        relFile,
        line,
        column,
        `Forbidden inline style "${key}" (zero-gap 2px focus bloom required).`
      );
      continue;
    }

    // Allow dynamic 2D cartesian canvas bounding-box coordinates (left + top + width + height)
    if (
      key === "left" &&
      is2dCanvasRect &&
      ts.isPropertyAssignment(prop) &&
      !ts.isNumericLiteral(prop.initializer) &&
      !ts.isStringLiteral(prop.initializer)
    ) {
      continue;
    }

    let violated = false;
    let detail = key;
    if (PHYSICAL_JSX_STYLE_PROPS.has(key)) {
      violated = true;
    } else if (ts.isPropertyAssignment(prop)) {
      if (PHYSICAL_JSX_STYLE_VALUE_PROPS.has(key)) {
        const vals = collectStringLiterals(prop.initializer, []).map((x) => x.text.trim().toLowerCase());
        if (vals.includes("left") || vals.includes("right")) {
          violated = true;
          detail = `${key}: "${vals[0]}"`;
        }
      } else {
        const kebab = key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        const vals = collectStringLiterals(prop.initializer, []).map((x) => x.text);
        for (const v of vals) {
          if (isPhysicalCssShorthand(kebab, v)) {
            violated = true;
            detail = `${key}: "${v}"`;
            break;
          }
        }
      }
    }

    if (violated) {
      const { line, column } = getLineCol(sf, prop.getStart(sf));
      violationsPush(
        violations,
        "physical-rtl-css",
        relFile,
        line,
        column,
        `Physical directional inline style "${detail}" breaks RTL; use logical CSS properties or allowlist with /* ${ALLOW_PHYSICAL_MARKER} */.`
      );
    }
  }
}

function inspectStyleExpression(
  rawExpr,
  sourceText,
  sf,
  relFile,
  violations,
  inPrimitives,
  localStyleBindings,
  seenIdentifiers = new Set()
) {
  const expr = unwrapStyleExpr(rawExpr);
  if (!expr) return;
  if (hasNodeAllowMarker(sourceText, sf, expr, ALLOW_PHYSICAL_MARKER)) return;

  if (
    expr.kind === ts.SyntaxKind.UndefinedKeyword ||
    expr.kind === ts.SyntaxKind.NullKeyword ||
    expr.kind === ts.SyntaxKind.FalseKeyword ||
    (ts.isIdentifier(expr) && expr.text === "undefined")
  ) {
    return;
  }

  if (ts.isConditionalExpression(expr)) {
    inspectStyleExpression(
      expr.whenTrue,
      sourceText,
      sf,
      relFile,
      violations,
      inPrimitives,
      localStyleBindings,
      seenIdentifiers
    );
    inspectStyleExpression(
      expr.whenFalse,
      sourceText,
      sf,
      relFile,
      violations,
      inPrimitives,
      localStyleBindings,
      seenIdentifiers
    );
    return;
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
      inspectStyleExpression(
        expr.right,
        sourceText,
        sf,
        relFile,
        violations,
        inPrimitives,
        localStyleBindings,
        seenIdentifiers
      );
      return;
    }
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      inspectStyleExpression(
        expr.left,
        sourceText,
        sf,
        relFile,
        violations,
        inPrimitives,
        localStyleBindings,
        seenIdentifiers
      );
      inspectStyleExpression(
        expr.right,
        sourceText,
        sf,
        relFile,
        violations,
        inPrimitives,
        localStyleBindings,
        seenIdentifiers
      );
      return;
    }
  }

  if (ts.isObjectLiteralExpression(expr)) {
    inspectStyleObjectLiteral(expr, sourceText, sf, relFile, violations, inPrimitives);
    return;
  }

  if (inPrimitives && isAllowedPrimitiveStyleSpread(expr)) {
    return;
  }

  if (ts.isIdentifier(expr) && localStyleBindings && !seenIdentifiers.has(expr.text)) {
    const binding = localStyleBindings.get(expr.text);
    if (binding && binding.literals.length > 0 && !binding.hasNonLiteral) {
      seenIdentifiers.add(expr.text);
      for (const lit of binding.literals) {
        inspectStyleObjectLiteral(lit, sourceText, sf, relFile, violations, inPrimitives);
      }
      return;
    }
  }

  const { line, column } = getLineCol(sf, expr.getStart(sf));
  violationsPush(
    violations,
    "physical-rtl-css",
    relFile,
    line,
    column,
    `Unverified non-literal inline style "${expr.getText()}" may introduce physical RTL properties; pass a literal logical style object or allowlist with /* ${ALLOW_PHYSICAL_MARKER} */.`
  );
}

function checkInlineStylePhysicalRtl(
  jsxNode,
  sourceText,
  sf,
  relFile,
  violations,
  inPrimitives,
  localStyleBindings,
  localConstSingleString
) {
  const styleAttr = getJsxAttribute(jsxNode, "style");
  if (
    styleAttr &&
    styleAttr.initializer &&
    ts.isJsxExpression(styleAttr.initializer) &&
    styleAttr.initializer.expression &&
    !hasNodeAllowMarker(sourceText, sf, styleAttr, ALLOW_PHYSICAL_MARKER)
  ) {
    inspectStyleExpression(
      styleAttr.initializer.expression,
      sourceText,
      sf,
      relFile,
      violations,
      inPrimitives,
      localStyleBindings
    );
  }

  // Also resolve `style` inside JSX spreads (e.g. `const p = { style: { marginLeft: 8 } }; <div {...p} />`)
  for (const attrProp of jsxNode.attributes.properties) {
    if (!ts.isJsxSpreadAttribute(attrProp)) continue;
    if (hasNodeAllowMarker(sourceText, sf, attrProp, ALLOW_PHYSICAL_MARKER)) continue;
    const styleMatches = findObjectPropsInExpr(
      attrProp.expression,
      ["style"],
      localStyleBindings,
      localConstSingleString
    );
    for (const { prop, valueExpr } of styleMatches) {
      if (hasNodeAllowMarker(sourceText, sf, prop, ALLOW_PHYSICAL_MARKER)) continue;
      inspectStyleExpression(
        valueExpr,
        sourceText,
        sf,
        relFile,
        violations,
        inPrimitives,
        localStyleBindings
      );
    }
  }
}

function checkConsumerHandRolledSurface(
  jsxNode,
  sourceText,
  sf,
  relFile,
  violations,
  localStyleBindings,
  localConstSingleString,
  localStringBindings
) {
  const tag = getJsxTagName(jsxNode);
  if (!CONSUMER_CONTAINER_TAGS.has(tag)) return;
  if (getJsxAttribute(jsxNode, "data-slot")) return;
  for (const attrProp of jsxNode.attributes.properties) {
    if (!ts.isJsxSpreadAttribute(attrProp)) continue;
    if (
      findObjectPropsInExpr(
        attrProp.expression,
        ["data-slot"],
        localStyleBindings,
        localConstSingleString
      ).length > 0
    ) {
      return;
    }
  }
  if (hasNodeAllowMarker(sourceText, sf, jsxNode, ALLOW_SURFACE_MARKER)) return;

  const classTexts = [];
  const classAttr = getJsxAttribute(jsxNode, "className") ?? getJsxAttribute(jsxNode, "class");
  if (classAttr) {
    if (classAttr.initializer && ts.isStringLiteral(classAttr.initializer)) {
      classTexts.push(classAttr.initializer.text);
    } else if (
      classAttr.initializer &&
      ts.isJsxExpression(classAttr.initializer) &&
      classAttr.initializer.expression
    ) {
      for (const entry of collectResolvedStringLiterals(
        classAttr.initializer.expression,
        localStringBindings
      )) {
        classTexts.push(entry.text);
      }
    }
  }
  for (const attrProp of jsxNode.attributes.properties) {
    if (!ts.isJsxSpreadAttribute(attrProp)) continue;
    const spreadClasses = findObjectPropsInExpr(
      attrProp.expression,
      ["className", "class"],
      localStyleBindings,
      localConstSingleString
    );
    for (const { valueExpr } of spreadClasses) {
      for (const entry of collectResolvedStringLiterals(valueExpr, localStringBindings)) {
        classTexts.push(entry.text);
      }
    }
  }
  if (classTexts.length === 0) return;

  const tokens = classTexts
    .flatMap((s) => s.split(/\s+/))
    .map(stripVariantPrefixes)
    .filter(Boolean);

  const hasBorder = tokens.some(
    (t) => t === "border" || /^border-(?:[1248]|border|subtle|field|input|muted|zinc-|slate-|neutral-|gray-)/.test(t)
  );
  const hasRounded = tokens.some((t) =>
    /^rounded(?:-(?:sm|md|lg|xl|2xl|3xl|full|\[[^\]]+\]))?$/.test(t)
  );
  const hasSurfaceBg = tokens.some((t) =>
    /^bg-(?:card|surface|popover|background|muted|composer|white|zinc-|slate-|neutral-|gray-)/.test(t)
  );

  if (hasBorder && hasRounded && hasSurfaceBg) {
    const { line, column } = getLineCol(sf, jsxNode.getStart(sf));
    violations.push({
      rule: "consumer-hand-rolled-surface",
      file: relFile,
      line,
      column,
      message: `Hand-rolled bordered surface <${tag}> detected in consumer mode; use a Tabula surface primitive (<Card>, <Panel>, <Surface>) or allowlist with /* ${ALLOW_SURFACE_MARKER} */.`,
    });
  }
}

function isStaticallyDisabledJsx(jsxNode) {
  const disabledAttr = getJsxAttribute(jsxNode, "disabled");
  if (!disabledAttr) return false;
  // Boolean `<input disabled />`
  if (!disabledAttr.initializer) return true;
  if (ts.isStringLiteral(disabledAttr.initializer)) return true;
  if (ts.isJsxExpression(disabledAttr.initializer) && disabledAttr.initializer.expression) {
    const expr = disabledAttr.initializer.expression;
    return expr.kind === ts.SyntaxKind.TrueKeyword;
  }
  return false;
}

function hasUsableHrefJsx(jsxNode) {
  const hrefAttr = getJsxAttribute(jsxNode, "href");
  if (!hrefAttr || !hrefAttr.initializer) return false;
  if (ts.isStringLiteral(hrefAttr.initializer)) {
    return hrefAttr.initializer.text.trim().length > 0;
  }
  if (ts.isJsxExpression(hrefAttr.initializer) && hrefAttr.initializer.expression) {
    const expr = hrefAttr.initializer.expression;
    if (
      expr.kind === ts.SyntaxKind.UndefinedKeyword ||
      expr.kind === ts.SyntaxKind.NullKeyword ||
      (ts.isIdentifier(expr) && expr.text === "undefined")
    ) {
      return false;
    }
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
      return expr.text.trim().length > 0;
    }
    return true;
  }
  return false;
}

function isStaticallyBooleanAttrTrue(jsxNode, attrName) {
  const attr = getJsxAttribute(jsxNode, attrName);
  if (!attr) return false;
  // Bare boolean attribute: `<input hidden />` or `<div inert />`
  if (!attr.initializer) return true;
  if (ts.isStringLiteral(attr.initializer)) return true;
  if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
    const expr = unwrapStyleExpr(attr.initializer.expression);
    if (!expr) return false;
    if (expr.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return true;
  }
  return false;
}

function findHiddenOrInertReason(jsxNode) {
  if (isStaticallyBooleanAttrTrue(jsxNode, "hidden")) return "hidden";
  if (isStaticallyBooleanAttrTrue(jsxNode, "inert")) return "inert";
  let cur = jsxNode.parent;
  while (cur) {
    if (ts.isJsxElement(cur) && cur.openingElement !== jsxNode) {
      if (isStaticallyBooleanAttrTrue(cur.openingElement, "hidden")) return "hidden ancestor";
      if (isStaticallyBooleanAttrTrue(cur.openingElement, "inert")) return "inert ancestor";
    }
    if (ts.isFunctionLike(cur) || ts.isSourceFile(cur)) break;
    cur = cur.parent;
  }
  return null;
}

function checkAriaActiveDescendant(jsxNode, sf, relFile, violations) {
  const activeDescAttr = getJsxAttribute(jsxNode, "aria-activedescendant");
  if (!activeDescAttr) return;
  const tag = getJsxTagName(jsxNode);

  // Statically hidden or inert elements/ancestors cannot receive focus
  const hiddenOrInert = findHiddenOrInertReason(jsxNode);
  if (hiddenOrInert) {
    const { line, column } = getLineCol(sf, activeDescAttr.getStart(sf));
    violations.push({
      rule: "a11y-activedescendant-nonfocusable",
      file: relFile,
      line,
      column,
      message: `Element <${tag}> (${hiddenOrInert}) uses aria-activedescendant but cannot receive focus.`,
    });
    return;
  }

  // Disabled native form controls cannot receive focus even with tabIndex
  if (
    (tag === "input" || tag === "textarea" || tag === "select" || tag === "button") &&
    isStaticallyDisabledJsx(jsxNode)
  ) {
    const { line, column } = getLineCol(sf, activeDescAttr.getStart(sf));
    violations.push({
      rule: "a11y-activedescendant-nonfocusable",
      file: relFile,
      line,
      column,
      message: `Disabled <${tag}> uses aria-activedescendant but cannot receive focus.`,
    });
    return;
  }

  // Hidden <input type="hidden"> is never focusable
  if (tag === "input") {
    const typeAttr = getJsxAttribute(jsxNode, "type");
    const typeVals = getJsxAttributeStrings(typeAttr).map((x) => x.text.trim().toLowerCase());
    if (typeVals.includes("hidden")) {
      const { line, column } = getLineCol(sf, activeDescAttr.getStart(sf));
      violations.push({
        rule: "a11y-activedescendant-nonfocusable",
        file: relFile,
        line,
        column,
        message: `<input type="hidden"> uses aria-activedescendant but cannot receive focus.`,
      });
      return;
    }
  }

  const isNativelyFocusable =
    tag === "a" ? hasUsableHrefJsx(jsxNode) : NATIVELY_FOCUSABLE_TAGS.has(tag);

  if (isNativelyFocusable) {
    // Even on natively focusable elements, explicit tabIndex={-1} removes keyboard Tab focusability
    const tabIndexAttr = getJsxAttribute(jsxNode, "tabIndex");
    if (tabIndexAttr && tabIndexAttr.initializer) {
      const valText = ts.isStringLiteral(tabIndexAttr.initializer)
        ? tabIndexAttr.initializer.text.trim()
        : ts.isJsxExpression(tabIndexAttr.initializer) && tabIndexAttr.initializer.expression
          ? tabIndexAttr.initializer.expression.getText().trim()
          : "";
      if (valText === "-1") {
        const { line, column } = getLineCol(sf, activeDescAttr.getStart(sf));
        violations.push({
          rule: "a11y-activedescendant-nonfocusable",
          file: relFile,
          line,
          column,
          message: `Element <${tag} tabIndex={-1}> uses aria-activedescendant without keyboard Tab focusability.`,
        });
      }
    }
    return;
  }

  const tabIndexAttr = getJsxAttribute(jsxNode, "tabIndex");
  let isFocusable = false;
  if (tabIndexAttr && tabIndexAttr.initializer) {
    if (ts.isStringLiteral(tabIndexAttr.initializer)) {
      isFocusable = Number(tabIndexAttr.initializer.text) >= 0;
    } else if (ts.isJsxExpression(tabIndexAttr.initializer) && tabIndexAttr.initializer.expression) {
      const expr = tabIndexAttr.initializer.expression;
      const exprText = expr.getText().trim();
      if (exprText === "-1") {
        isFocusable = false;
      } else {
        isFocusable = true;
      }
    }
  }
  if (!isFocusable) {
    const { line, column } = getLineCol(sf, activeDescAttr.getStart(sf));
    violations.push({
      rule: "a11y-activedescendant-nonfocusable",
      file: relFile,
      line,
      column,
      message:
        tag === "a"
          ? `Anchor <a> without href uses aria-activedescendant without a focusable tabIndex (tabIndex >= 0).`
          : `Element <${tag}> uses aria-activedescendant without a focusable tabIndex (tabIndex >= 0).`,
    });
  }
}

function checkTsFile(filePath, sourceText, ctx) {
  const ext = path.extname(filePath).toLowerCase();
  const isJsx = JSX_EXTENSIONS.has(ext);
  const scriptKind =
    ext === ".tsx"
      ? ts.ScriptKind.TSX
      : ext === ".jsx"
        ? ts.ScriptKind.JSX
        : ext === ".ts" || ext === ".mts" || ext === ".cts"
          ? ts.ScriptKind.TS
          : ts.ScriptKind.JS;

  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, scriptKind);
  const relFile = toPosix(path.relative(ctx.root, filePath));

  // Report TypeScript / JSX syntax errors instead of silently treating broken files as clean
  const parseDiagnostics = /** @type {any} */ (sf).parseDiagnostics ?? [];
  for (const diag of parseDiagnostics) {
    const pos = typeof diag.start === "number" ? diag.start : 0;
    const { line, column } = getLineCol(sf, pos);
    const msg = ts.flattenDiagnosticMessageText(diag.messageText, " ");
    violationsPush(ctx.violations, "ts-parse-error", relFile, line, column, `Syntax error: ${msg}`);
  }

  const inPrimitives = isInsidePrimitivesDir(filePath, ctx.root, ctx.srcDirs, ctx.primitivesDir);
  const baseName = path.basename(filePath);

  if (inPrimitives && isJsx && baseName !== "index.tsx" && baseName !== "index.jsx") {
    ctx.stats.componentsChecked += checkComponentDataSlotCoverage(sf, relFile, ctx.violations);
  }

  const relFileLower = relFile.toLowerCase();
  const portabilityAllowed =
    !ctx.strictPortability ||
    ctx.portabilityAllowlist.some((pat) => relFileLower.includes(pat.toLowerCase()));
  const createElementAliases = collectCreateElementAliases(sf);
  const localStyleBindings = collectLocalStyleBindings(sf);
  /** @type {Map<string, Array<{ text: string, node: ts.Node }>>} */
  const localStringBindings = new Map();
  /** @type {Map<string, string>} */
  const localConstSingleString = new Map();
  /** @type {Set<string>} */
  const ambiguousSingleString = new Set();
  function collectLocalStringBindings(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      node.parent &&
      ts.isVariableDeclarationList(node.parent) &&
      (node.parent.flags & ts.NodeFlags.Const) !== 0
    ) {
      const lits = collectStringLiterals(node.initializer, []);
      if (lits.length > 0) {
        const existing = localStringBindings.get(node.name.text) ?? [];
        existing.push(...lits);
        localStringBindings.set(node.name.text, existing);
      }
      const unwrapped = unwrapStyleExpr(node.initializer);
      if (unwrapped && (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped))) {
        if (!ambiguousSingleString.has(node.name.text)) {
          if (localConstSingleString.has(node.name.text) && localConstSingleString.get(node.name.text) !== unwrapped.text) {
            localConstSingleString.delete(node.name.text);
            ambiguousSingleString.add(node.name.text);
          } else {
            localConstSingleString.set(node.name.text, unwrapped.text);
          }
        }
      }
    }
    ts.forEachChild(node, (child) => {
      collectLocalStringBindings(child);
    });
  }
  collectLocalStringBindings(sf);

  /** @type {WeakSet<ts.Node>} */
  const checkedClassStringNodes = new WeakSet();

  const inspectClassStringNode = (strNode, text, extraAllowPhysical = false) => {
    if (checkedClassStringNodes.has(strNode)) return;
    checkedClassStringNodes.add(strNode);
    const tokens = text.split(/\s+/).filter(Boolean);
    const { line, column } = getLineCol(sf, strNode.getStart(sf));
    const physicalAllowed =
      extraAllowPhysical || hasNodeAllowMarker(sourceText, sf, strNode, ALLOW_PHYSICAL_MARKER);

    for (const rawTok of tokens) {
      const baseTok = stripVariantPrefixes(rawTok);
      if (FORBIDDEN_RING_CLASS_RE.test(baseTok)) {
        violationsPush(
          ctx.violations,
          "css-forbidden-ring",
          relFile,
          line,
          column,
          `Forbidden gap-ring/ring-token class "${rawTok}" (zero-gap 2px focus bloom required).`
        );
      }
      if (
        !physicalAllowed &&
        (PHYSICAL_RTL_CLASS_RE.test(baseTok) || isPhysicalArbitraryClass(baseTok))
      ) {
        violationsPush(
          ctx.violations,
          "physical-rtl-class",
          relFile,
          line,
          column,
          `Physical directional utility "${rawTok}" breaks RTL; use logical utilities (ms-/me-/ps-/pe-/start-/end-/border-s/border-e/text-start/text-end) or allowlist with /* ${ALLOW_PHYSICAL_MARKER} */.`
        );
      }
    }
  };

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const rawTag = getJsxTagName(node);
      const resolvedTag =
        /^[A-Z]/.test(rawTag) && !rawTag.includes(".") && localConstSingleString.has(rawTag)
          ? localConstSingleString.get(rawTag)
          : rawTag;
      const tag = resolvedTag;
      const scopeClause = formatScopeClause(ctx.primitivesDir);

      // Rule 1: Zero raw HTML controls outside primitives-dir (including `const Tag = "button"; <Tag />`)
      if (!inPrimitives && /^[a-z]/.test(tag)) {
        if (RAW_HTML_CONTROL_TAGS.has(tag)) {
          if (!(tag === "input" && isHiddenFileInput(node))) {
            const { line, column } = getLineCol(sf, node.getStart(sf));
            const aliasNote = rawTag !== tag ? ` via <${rawTag}>` : "";
            violationsPush(
              ctx.violations,
              "raw-html-control",
              relFile,
              line,
              column,
              `Raw HTML control <${tag}>${aliasNote} ${scopeClause}; use a Tabula UI primitive instead.`
            );
          }
        }
        const roleAttr = getJsxAttribute(node, "role");
        let hasDataSlot = Boolean(getJsxAttribute(node, "data-slot"));
        if (!hasDataSlot) {
          for (const attrProp of node.attributes.properties) {
            if (!ts.isJsxSpreadAttribute(attrProp)) continue;
            if (
              findObjectPropsInExpr(
                attrProp.expression,
                ["data-slot"],
                localStyleBindings,
                localConstSingleString
              ).length > 0
            ) {
              hasDataSlot = true;
              break;
            }
          }
        }
        if (roleAttr) {
          const roleStrings =
            roleAttr.initializer && ts.isStringLiteral(roleAttr.initializer)
              ? [{ text: roleAttr.initializer.text, node: roleAttr.initializer }]
              : roleAttr.initializer &&
                  ts.isJsxExpression(roleAttr.initializer) &&
                  roleAttr.initializer.expression
                ? collectResolvedStringLiterals(
                    roleAttr.initializer.expression,
                    localStringBindings
                  )
                : [];
          for (const { text } of roleStrings) {
            const roleVal = text.trim().toLowerCase();
            if (
              RAW_HTML_CONTROL_ROLES.has(roleVal) &&
              !(ctx.mode === "library" && hasDataSlot && LIBRARY_SLOTTED_CUSTOM_ROLES.has(roleVal))
            ) {
              const { line, column } = getLineCol(sf, roleAttr.getStart(sf));
              violationsPush(
                ctx.violations,
                "raw-html-control",
                relFile,
                line,
                column,
                `Raw <${tag} role="${roleVal}"> ${scopeClause}; use a Tabula primitive instead.`
              );
            }
          }
        }
        // Also resolve `role` inside local-object JSX spreads (e.g. `const p = { role: "button" }; <div {...p} />`)
        for (const attrProp of node.attributes.properties) {
          if (!ts.isJsxSpreadAttribute(attrProp)) continue;
          const roleMatches = findObjectPropsInExpr(
            attrProp.expression,
            ["role"],
            localStyleBindings,
            localConstSingleString
          );
          for (const { valueExpr } of roleMatches) {
            for (const { text } of collectResolvedStringLiterals(valueExpr, localStringBindings)) {
              const roleVal = text.trim().toLowerCase();
              if (
                RAW_HTML_CONTROL_ROLES.has(roleVal) &&
                !(
                  ctx.mode === "library" &&
                  hasDataSlot &&
                  LIBRARY_SLOTTED_CUSTOM_ROLES.has(roleVal)
                )
              ) {
                const { line, column } = getLineCol(sf, attrProp.getStart(sf));
                violationsPush(
                  ctx.violations,
                  "raw-html-control",
                  relFile,
                  line,
                  column,
                  `Raw <${tag} role="${roleVal}"> via spread {...${attrProp.expression.getText()}} ${scopeClause}; use a Tabula primitive instead.`
                );
              }
            }
          }
        }
      }

      // Rule 3b + 4a: className / class inside local-object JSX spreads (including shorthand/computed/const bindings)
      for (const attrProp of node.attributes.properties) {
        if (!ts.isJsxSpreadAttribute(attrProp)) continue;
        const spreadAllowPhysical = hasNodeAllowMarker(
          sourceText,
          sf,
          attrProp,
          ALLOW_PHYSICAL_MARKER
        );
        const classMatches = findObjectPropsInExpr(
          attrProp.expression,
          ["className", "class"],
          localStyleBindings,
          localConstSingleString
        );
        for (const { prop, valueExpr } of classMatches) {
          const propAllowPhysical =
            spreadAllowPhysical ||
            hasNodeAllowMarker(sourceText, sf, prop, ALLOW_PHYSICAL_MARKER);
          for (const entry of collectResolvedStringLiterals(valueExpr, localStringBindings)) {
            inspectClassStringNode(entry.node, entry.text, propAllowPhysical);
          }
        }
      }

      // Rule 7: Zero raw dangerouslySetInnerHTML injection (direct JSX attr, spread const object, or computed key)
      const htmlAttr = getJsxAttribute(node, "dangerouslySetInnerHTML");
      if (htmlAttr && !hasNodeAllowMarker(sourceText, sf, htmlAttr, ALLOW_HTML_MARKER)) {
        const { line, column } = getLineCol(sf, htmlAttr.getStart(sf));
        violationsPush(
          ctx.violations,
          "unsafe-raw-html",
          relFile,
          line,
          column,
          `Forbidden dangerouslySetInnerHTML on <${rawTag}>; use MarkdownView/MermaidDiagram or allowlist with /* ${ALLOW_HTML_MARKER} */.`
        );
      }
      for (const attrProp of node.attributes.properties) {
        if (!ts.isJsxSpreadAttribute(attrProp)) continue;
        if (hasNodeAllowMarker(sourceText, sf, attrProp, ALLOW_HTML_MARKER)) continue;
        const unsafeProp = findUnsafeHtmlPropInExpr(
          attrProp.expression,
          localStyleBindings,
          localConstSingleString
        );
        if (unsafeProp && !hasNodeAllowMarker(sourceText, sf, unsafeProp, ALLOW_HTML_MARKER)) {
          const { line, column } = getLineCol(sf, attrProp.getStart(sf));
          violationsPush(
            ctx.violations,
            "unsafe-raw-html",
            relFile,
            line,
            column,
            `Forbidden dangerouslySetInnerHTML via spread {...${attrProp.expression.getText()}} on <${rawTag}>; use MarkdownView/MermaidDiagram or allowlist with /* ${ALLOW_HTML_MARKER} */.`
          );
        }
      }

      // Rule 4c: Inline style physical RTL properties (including non-literal style={s} and JSX spread style)
      checkInlineStylePhysicalRtl(
        node,
        sourceText,
        sf,
        relFile,
        ctx.violations,
        inPrimitives,
        localStyleBindings,
        localConstSingleString
      );

      // Rule 5a: Consumer chrome check
      if (ctx.mode === "consumer" && !inPrimitives) {
        checkConsumerHandRolledSurface(
          node,
          sourceText,
          sf,
          relFile,
          ctx.violations,
          localStyleBindings,
          localConstSingleString,
          localStringBindings
        );
      }

      // Rule 5c: aria-activedescendant on non-focusable element
      checkAriaActiveDescendant(node, sf, relFile, ctx.violations);
    }

    // Rule 1b + Rule 4c: React.createElement / createElement / jsx / jsxs raw HTML controls & inline styles
    if (ts.isCallExpression(node)) {
      if (!inPrimitives) {
        checkCreateElementRawControl(
          node,
          sf,
          relFile,
          ctx,
          createElementAliases,
          localConstSingleString,
          localStyleBindings,
          localStringBindings
        );
      }
      checkCreateElementInlineStyle(
        node,
        sourceText,
        sf,
        relFile,
        ctx.violations,
        inPrimitives,
        createElementAliases,
        localStyleBindings,
        localConstSingleString,
        localStringBindings,
        inspectClassStringNode
      );
    }

    // Rule 3b + Rule 4a: Forbidden ring utilities & physical RTL utilities in class-bearing strings
    // (including non-*Class* local `const` string bindings flowing into className/cn/clsx/cva)
    if (
      (ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)) &&
      isClassBearingExpression(node)
    ) {
      inspectClassStringNode(node, node.text);
    } else if (ts.isIdentifier(node) && localStringBindings.has(node.text) && isClassBearingExpression(node)) {
      const usagePhysicalAllowed = hasNodeAllowMarker(sourceText, sf, node, ALLOW_PHYSICAL_MARKER);
      for (const entry of localStringBindings.get(node.text)) {
        inspectClassStringNode(entry.node, entry.text, usagePhysicalAllowed);
      }
    }

    // Rule 5b: Portability hygiene (strictPortability)
    if (!portabilityAllowed) {
      if (isDocumentElementAccess(node) && !hasNodeAllowMarker(sourceText, sf, node, ALLOW_PORTABILITY_MARKER)) {
        const { line, column } = getLineCol(sf, node.getStart(sf));
        violationsPush(
          ctx.violations,
          "portability-global-access",
          relFile,
          line,
          column,
          `Direct document.documentElement access outside portability allowlist; route through TabulaProvider / injected rootEl.`
        );
      } else if (
        isStorageRuntimeAccess(node) &&
        !hasNodeAllowMarker(sourceText, sf, node, ALLOW_PORTABILITY_MARKER)
      ) {
        const { line, column } = getLineCol(sf, node.getStart(sf));
        violationsPush(
          ctx.violations,
          "portability-global-access",
          relFile,
          line,
          column,
          `Direct localStorage/sessionStorage access outside portability allowlist; inject storage adapter via TabulaProvider.`
        );
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
}

function violationsPush(list, rule, file, line, column, message) {
  list.push({ rule, file, line, column, message });
}

// --- PostCSS Selector & Cascade Analysis ---

function isPositiveForcedColorsMedia(params) {
  const queries = String(params)
    .split(",")
    .map((q) => q.trim())
    .filter(Boolean);
  if (queries.length === 0) return false;
  return queries.every(
    (q) =>
      /forced-colors\s*:\s*active/i.test(q) &&
      !/\bnot\b[\s\S]*forced-colors\s*:\s*active/i.test(q)
  );
}

function getEnclosingCssContext(node) {
  const layers = [];
  let inForcedColors = false;
  let inKeyframes = false;
  let ancestorScoped = false;
  let cur = node.parent;
  while (cur) {
    if (cur.type === "atrule") {
      const name = cur.name.toLowerCase();
      if (name === "layer") {
        layers.unshift(cur.params.trim());
      } else if (name === "media" && isPositiveForcedColorsMedia(cur.params)) {
        inForcedColors = true;
      } else if (name === "keyframes" || name === "-webkit-keyframes") {
        inKeyframes = true;
      }
    } else if (cur.type === "rule" && Array.isArray(cur.selectors)) {
      if (cur.selectors.length > 0 && cur.selectors.every((s) => isCompoundScoped(s))) {
        ancestorScoped = true;
      }
    }
    cur = cur.parent;
  }
  return { layers, inForcedColors, inKeyframes, ancestorScoped };
}

function hasCssAllowPhysical(node, cssText) {
  const prev = node.prev();
  if (prev && prev.type === "comment" && prev.text.includes(ALLOW_PHYSICAL_MARKER)) {
    return true;
  }
  const parentPrev = node.parent?.prev?.();
  if (parentPrev && parentPrev.type === "comment" && parentPrev.text.includes(ALLOW_PHYSICAL_MARKER)) {
    return true;
  }
  const line = node.source?.start?.line;
  if (line && hasLineAllowMarker(cssText, line, ALLOW_PHYSICAL_MARKER)) {
    return true;
  }
  return false;
}

/**
 * Split a single CSS selector (no top-level commas) into combinator-tagged compound parts,
 * preserving combinators (" ", ">", "+", "~"), parenthesized pseudo-classes, and attribute brackets.
 * @returns {Array<{ compound: string, combinatorBefore: string | null }>}
 */
function splitCompoundChain(selector) {
  const parts = [];
  let cur = "";
  let pendingCombinator = null;
  let parenDepth = 0;
  let bracketDepth = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === "(") parenDepth++;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === "[") bracketDepth++;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);

    if (parenDepth === 0 && bracketDepth === 0 && (ch === ">" || ch === "+" || ch === "~")) {
      if (cur.trim()) {
        parts.push({ compound: cur.trim(), combinatorBefore: pendingCombinator });
        cur = "";
      }
      pendingCombinator = ch;
    } else if (parenDepth === 0 && bracketDepth === 0 && /\s/.test(ch)) {
      if (cur.trim()) {
        parts.push({ compound: cur.trim(), combinatorBefore: pendingCombinator });
        cur = "";
        pendingCombinator = " ";
      }
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) {
    parts.push({ compound: cur.trim(), combinatorBefore: pendingCombinator });
  }
  return parts;
}

/**
 * Remove balanced functional pseudo-classes (e.g. `:not(...)`, `:has(...)`) so
 * negated or relational lookahead selectors like `button:not(.tb-x)` or
 * `div:has(.tb-card) button` cannot masquerade as scoped.
 */
function stripPseudoFunctions(selector, fnNames) {
  const prefixes = fnNames.map((n) => `:${n.toLowerCase()}(`);
  let out = "";
  let i = 0;
  while (i < selector.length) {
    let matchedPrefix = null;
    for (const prefix of prefixes) {
      if (selector.slice(i, i + prefix.length).toLowerCase() === prefix) {
        matchedPrefix = prefix;
        break;
      }
    }
    if (matchedPrefix) {
      let depth = 1;
      i += matchedPrefix.length;
      while (i < selector.length && depth > 0) {
        if (selector[i] === "(") depth++;
        else if (selector[i] === ")") depth--;
        i++;
      }
    } else {
      out += selector[i];
      i++;
    }
  }
  return out;
}

function stripNotPseudos(selector) {
  return stripPseudoFunctions(selector, ["not"]);
}

function extractFunctionalSelectorGroups(compound, fnNames) {
  const groups = [];
  const fnRe = new RegExp(`:(?:${fnNames.join("|")})\\(`, "gi");
  let match;
  while ((match = fnRe.exec(compound)) !== null) {
    const start = match.index + match[0].length;
    let depth = 1;
    let i = start;
    for (; i < compound.length; i++) {
      if (compound[i] === "(") depth++;
      else if (compound[i] === ")") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth === 0) {
      const inner = compound.slice(start, i);
      const branches = [];
      let cur = "";
      let p = 0;
      let b = 0;
      for (let j = 0; j < inner.length; j++) {
        const ch = inner[j];
        if (ch === "(") p++;
        else if (ch === ")") p--;
        else if (ch === "[") b++;
        else if (ch === "]") b--;
        else if (ch === "," && p === 0 && b === 0) {
          if (cur.trim()) branches.push(cur.trim());
          cur = "";
          continue;
        }
        cur += ch;
      }
      if (cur.trim()) branches.push(cur.trim());
      if (branches.length > 0) groups.push(branches);
    }
  }
  return groups;
}

function isSelectorChainScoped(selector) {
  const chain = splitCompoundChain(selector);
  if (chain.length === 0) return false;
  let parentScoped = false;
  let prevScoped = false;
  for (const { compound, combinatorBefore } of chain) {
    if (combinatorBefore === " " || combinatorBefore === ">") {
      parentScoped = prevScoped;
    }
    const effective = parentScoped || isCompoundScoped(compound);
    prevScoped = effective;
  }
  return prevScoped;
}

function isCompoundScoped(compound) {
  // Strip :not(...), :has(...), :is(...), and :where(...) before checking direct scope on this compound
  const direct = stripPseudoFunctions(compound, ["not", "has", "is", "where"]);
  if (/\[data-slot(?:[=~|^$*\]]|\s)/i.test(direct)) return true;
  if (/\.(?:tb|gv)-[a-zA-Z0-9_-]+/.test(direct)) return true;

  // For :is(...) / :where(...), EVERY branch must be scoped (AND across branches, never OR!)
  const groups = extractFunctionalSelectorGroups(stripPseudoFunctions(compound, ["not", "has"]), [
    "is",
    "where",
  ]);
  for (const branches of groups) {
    if (branches.every((branch) => isSelectorChainScoped(branch))) {
      return true;
    }
  }
  return false;
}

function extractLeadingTypeTag(compound) {
  // Strip leading universal or namespace; check for type selector at start of compound
  const m = compound.match(/^([a-z][a-z0-9-]*)(?=$|[.#:\[])/i);
  return m ? m[1].toLowerCase() : null;
}

function extractNestedFunctionalSelectors(compound) {
  const nested = [];
  const fnRe = /:(?:is|where|not|has)\(/gi;
  let match;
  while ((match = fnRe.exec(compound)) !== null) {
    const start = match.index + match[0].length;
    let depth = 1;
    let i = start;
    for (; i < compound.length; i++) {
      if (compound[i] === "(") depth++;
      else if (compound[i] === ")") {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth === 0) {
      const inner = compound.slice(start, i);
      // Split inner by top-level comma
      let cur = "";
      let p = 0;
      let b = 0;
      for (let j = 0; j < inner.length; j++) {
        const ch = inner[j];
        if (ch === "(") p++;
        else if (ch === ")") p--;
        else if (ch === "[") b++;
        else if (ch === "]") b--;
        else if (ch === "," && p === 0 && b === 0) {
          if (cur.trim()) nested.push(cur.trim());
          cur = "";
          continue;
        }
        cur += ch;
      }
      if (cur.trim()) nested.push(cur.trim());
    }
  }
  return nested;
}

/**
 * Find any bare forbidden HTML element tag in a selector not scoped under [data-slot=...], .tb-*, or .gv-*.
 * @returns {string | null}
 */
function findUnscopedBareElement(selector, ancestorScoped = false) {
  const chain = splitCompoundChain(selector);
  let parentScoped = ancestorScoped;
  let prevScoped = ancestorScoped;

  for (const { compound, combinatorBefore } of chain) {
    if (combinatorBefore === " " || combinatorBefore === ">") {
      // Descended into the previous compound: inherit its scope as ancestor scope
      parentScoped = prevScoped;
    } else if (combinatorBefore === "+" || combinatorBefore === "~") {
      // Moved to a sibling of the previous compound: do NOT inherit sibling's own scope!
      // (parentScoped remains whatever true ancestor we are already inside.)
    }

    const selfScoped = isCompoundScoped(compound);
    const effectiveScoped = parentScoped || selfScoped;

    const tag = extractLeadingTypeTag(compound);
    if (tag && BARE_CSS_ELEMENT_TAGS.has(tag) && !effectiveScoped) {
      return tag;
    }

    // Inspect selectors inside :where(...), :is(...), :has(...) (excluding :not(...))
    const nonNotNested = extractNestedFunctionalSelectors(stripNotPseudos(compound));
    for (const innerSel of nonNotNested) {
      const bad = findUnscopedBareElement(innerSel, effectiveScoped);
      if (bad) return bad;
    }

    prevScoped = effectiveScoped;
  }

  return null;
}

function checkCssFile(filePath, cssText, ctx) {
  const relFile = toPosix(path.relative(ctx.root, filePath));
  let root;
  try {
    root = postcss.parse(cssText, { from: filePath });
  } catch (err) {
    violationsPush(
      ctx.violations,
      "css-parse-error",
      relFile,
      err.line ?? 1,
      err.column ?? 1,
      `Failed to parse CSS: ${err.reason ?? err.message}`
    );
    return;
  }

  root.walkRules((rule) => {
    const { layers, inKeyframes, ancestorScoped } = getEnclosingCssContext(rule);
    if (inKeyframes) return;
    const line = rule.source?.start?.line ?? 1;
    const column = rule.source?.start?.column ?? 1;

    for (const sel of rule.selectors) {
      // Rule 3a: Bare element selectors (including inside @layer base!)
      const bareTag = findUnscopedBareElement(sel, ancestorScoped);
      if (bareTag) {
        violationsPush(
          ctx.violations,
          "css-bare-element",
          relFile,
          line,
          column,
          `Bare element selector "${bareTag}" in "${sel}" outside [data-slot=...] / .tb-* / .gv-* scope.`
        );
      }

      // Rule 3b: Unlayered [data-slot=...] rules outside @layer components
      if (/\[data-slot(?:[=~|^$*\]]|\s)/i.test(sel)) {
        const inComponentsLayer = layers.some(
          (l) => l === "components" || l.startsWith("components.")
        );
        if (!inComponentsLayer) {
          violationsPush(
            ctx.violations,
            "css-unlayered-slot",
            relFile,
            line,
            column,
            `[data-slot=...] rule "${sel}" must live inside @layer components (found: ${layers.length ? `@layer ${layers.join(".")}` : "unlayered"}).`
          );
        }
      }
    }
  });

  root.walkDecls((decl) => {
    const { inForcedColors } = getEnclosingCssContext(decl);
    const prop = decl.prop.toLowerCase();
    const val = decl.value.trim();
    const valLower = val.toLowerCase();
    const line = decl.source?.start?.line ?? 1;
    const column = decl.source?.start?.column ?? 1;

    // Rule 3c: Forbidden gap-ring / ring-token properties
    if (prop === "outline-offset" && !inForcedColors) {
      violationsPush(
        ctx.violations,
        "css-forbidden-ring",
        relFile,
        line,
        column,
        `Forbidden "outline-offset: ${val}" outside @media (forced-colors: active); use zero-gap 2px box-shadow focus bloom.`
      );
    } else if (prop.includes("ring-offset")) {
      violationsPush(
        ctx.violations,
        "css-forbidden-ring",
        relFile,
        line,
        column,
        `Forbidden "${decl.prop}: ${val}"; gap rings are disallowed.`
      );
    } else if (/\b(?:outline-offset|ring-offset|outline-ring|ring-ring)\b/.test(valLower)) {
      violationsPush(
        ctx.violations,
        "css-forbidden-ring",
        relFile,
        line,
        column,
        `Forbidden ring/offset token reference in "${decl.prop}: ${val}".`
      );
    }

    // Rule 4b: Physical RTL CSS declarations (longhands, directional values, and asymmetric shorthands)
    const isPhysicalProp = PHYSICAL_CSS_PROPS.has(prop);
    const isPhysicalVal =
      PHYSICAL_CSS_VALUE_PROPS.has(prop) && (valLower === "left" || valLower === "right");
    const isPhysicalShorthand = isPhysicalCssShorthand(prop, val);
    if ((isPhysicalProp || isPhysicalVal || isPhysicalShorthand) && !hasCssAllowPhysical(decl, cssText)) {
      violationsPush(
        ctx.violations,
        "physical-rtl-css",
        relFile,
        line,
        column,
        `Physical directional CSS "${decl.prop}: ${val}" breaks RTL; use logical properties (padding-inline-start, inset-inline-end, text-align: start, etc.) or allowlist with /* ${ALLOW_PHYSICAL_MARKER} */.`
      );
    }
  });

  root.walkAtRules("apply", (atRule) => {
    const line = atRule.source?.start?.line ?? 1;
    const column = atRule.source?.start?.column ?? 1;
    const tokens = atRule.params.split(/\s+/).filter(Boolean);
    const physicalAllowed = hasCssAllowPhysical(atRule, cssText);

    for (const rawTok of tokens) {
      const baseTok = stripVariantPrefixes(rawTok);
      if (FORBIDDEN_RING_CLASS_RE.test(baseTok)) {
        violationsPush(
          ctx.violations,
          "css-forbidden-ring",
          relFile,
          line,
          column,
          `Forbidden @apply utility "${rawTok}".`
        );
      }
      if (
        !physicalAllowed &&
        (PHYSICAL_RTL_CLASS_RE.test(baseTok) || isPhysicalArbitraryClass(baseTok))
      ) {
        violationsPush(
          ctx.violations,
          "physical-rtl-css",
          relFile,
          line,
          column,
          `Physical directional @apply utility "${rawTok}" breaks RTL; use logical utilities or /* ${ALLOW_PHYSICAL_MARKER} */.`
        );
      }
    }
  });
}

/**
 * Run the static AST + CSS contract check.
 * @param {object} [options]
 */
export function runStaticCheck(options = {}) {
  const root = path.resolve(options.root ?? process.cwd());
  const mode = options.mode ?? "library";
  // In consumer mode, NEVER silently exempt components/ui unless explicitly passed via --primitives-dir
  const primitivesDir =
    options.primitivesDir !== undefined
      ? options.primitivesDir || null
      : mode === "consumer"
        ? null
        : "components/ui";
  const strictPortability = Boolean(options.strictPortability);
  const portabilityAllowlist = [
    ...DEFAULT_PORTABILITY_ALLOWLIST,
    ...(options.portabilityAllowlist ?? []),
  ];
  const userIgnorePatterns = [...(options.ignore ?? [])];

  const violations = [];
  const stats = {
    tsFilesChecked: 0,
    cssFilesChecked: 0,
    componentsChecked: 0,
    violationsCount: 0,
  };

  let srcDirs = [];
  let hasMissingPath = false;
  let hasEmptySrcTarget = false;
  const hasExplicitSrc = Boolean(options.src && options.src.length > 0);
  if (hasExplicitSrc) {
    srcDirs = options.src.map((s) => path.resolve(root, s));
    for (const dir of srcDirs) {
      if (!fs.existsSync(dir)) {
        hasMissingPath = true;
        violationsPush(
          violations,
          "missing-target-path",
          toPosix(path.relative(root, dir)),
          0,
          0,
          `Specified --src path does not exist: ${dir}`
        );
      }
    }
  } else {
    const defaultSrc = path.join(root, "src");
    srcDirs = [fs.existsSync(defaultSrc) ? defaultSrc : root];
  }

  const tsFiles = new Set();
  const cssFiles = new Set();

  for (const dir of srcDirs) {
    if (!fs.existsSync(dir)) continue;
    // If dir is explicitly under a root-level ignore (e.g. --src dist/web), use dir as root for ignore check
    const relDir = toPosix(path.relative(root, dir));
    const dirFirstSeg = relDir.split("/")[0];
    const ignoreBase = ROOT_LEVEL_IGNORES.includes(dirFirstSeg) ? dir : root;
    let matchedInTarget = 0;
    for (const file of walkFiles(dir, ignoreBase, userIgnorePatterns)) {
      const ext = path.extname(file).toLowerCase();
      if (TS_EXTENSIONS.has(ext)) {
        tsFiles.add(file);
        matchedInTarget++;
      } else if (CSS_EXTENSIONS.has(ext)) {
        cssFiles.add(file);
        matchedInTarget++;
      }
    }
    if (hasExplicitSrc && matchedInTarget === 0) {
      hasEmptySrcTarget = true;
      violationsPush(
        violations,
        "no-files-matched",
        relDir || ".",
        0,
        0,
        `Specified --src path matched 0 supported TS/JS/CSS files: ${dir}`
      );
    }
  }

  if (options.styles && options.styles.length > 0) {
    for (const styleTarget of options.styles) {
      const resolved = path.resolve(root, styleTarget);
      if (!fs.existsSync(resolved)) {
        hasMissingPath = true;
        violationsPush(
          violations,
          "missing-target-path",
          toPosix(path.relative(root, resolved)),
          0,
          0,
          `Specified --styles path does not exist: ${resolved}`
        );
        continue;
      }
      const relTarget = toPosix(path.relative(root, resolved));
      const targetFirstSeg = relTarget.split("/")[0];
      const ignoreBase = ROOT_LEVEL_IGNORES.includes(targetFirstSeg) ? resolved : root;
      let matchedInTarget = 0;
      for (const file of walkFiles(resolved, ignoreBase, userIgnorePatterns)) {
        if (CSS_EXTENSIONS.has(path.extname(file).toLowerCase())) {
          cssFiles.add(file);
          matchedInTarget++;
        }
      }
      if (matchedInTarget === 0) {
        violationsPush(
          violations,
          "empty-styles-target",
          relTarget || ".",
          0,
          0,
          `Specified --styles path matched 0 .css files: ${resolved}`
        );
      }
    }
  }

  const ctx = {
    root,
    srcDirs,
    primitivesDir,
    mode,
    strictPortability,
    portabilityAllowlist,
    violations,
    stats,
  };

  for (const tsFile of [...tsFiles].sort()) {
    const sourceText = fs.readFileSync(tsFile, "utf8");
    stats.tsFilesChecked++;
    checkTsFile(tsFile, sourceText, ctx);
  }

  for (const cssFile of [...cssFiles].sort()) {
    const cssText = fs.readFileSync(cssFile, "utf8");
    stats.cssFilesChecked++;
    checkCssFile(cssFile, cssText, ctx);
  }

  if (stats.tsFilesChecked + stats.cssFilesChecked === 0 && !hasMissingPath && !hasEmptySrcTarget) {
    violationsPush(
      violations,
      "no-files-matched",
      toPosix(path.relative(root, srcDirs[0] ?? root)) || ".",
      0,
      0,
      `Static check matched 0 TS/JS/CSS files; refusing to report false PASS on an empty target.`
    );
  }

  stats.violationsCount = violations.length;
  return {
    ok: violations.length === 0,
    mode,
    root,
    primitivesDir,
    stats,
    violations,
  };
}
