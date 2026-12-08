#!/usr/bin/env node
/**
 * Deterministic AST-based generator for `components.manifest.json` at repo root.
 * Uses the TypeScript Compiler API to scan `@tabula-ui/react` sub-path entrypoints and extract:
 * - Every exported React component (including multi-uppercase prefixes like `AIImage`, excluding UPPER_SNAKE_CASE constants)
 * - Exact source file path
 * - Component-scoped `data-slot` attributes (falling back to file-level slots for thin wrappers)
 * - Real `keyProps` extracted from `<Name>Props` interfaces/types, `forwardRef<..., Props>`, and inline parameter types
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const reactDir = path.join(repoRoot, "packages/react");
const reactSrc = path.join(reactDir, "src");

const req = createRequire(path.join(reactDir, "package.json"));
const ts = req("typescript");

const ENTRYPOINTS = [
  { subpath: ".", file: "index.ts", category: "core" },
  { subpath: "./ai", file: "ai.ts", category: "ai" },
  { subpath: "./charts", file: "charts.ts", category: "charts" },
  { subpath: "./mermaid", file: "mermaid.ts", category: "mermaid" },
  { subpath: "./media", file: "media.ts", category: "media" },
  { subpath: "./studio", file: "studio.ts", category: "studio" },
  { subpath: "./gallery", file: "gallery/index.ts", category: "gallery" },
  { subpath: "./gallery-charts", file: "gallery-charts.ts", category: "gallery" },
];

const isCheckMode = process.argv.includes("--check");
const sourceCache = new Map();

// Build a TypeScript Program once so wrapped/aliased/re-exported primitives (Radix, Recharts, local aliases)
// resolve their exact component-specific props via the TypeChecker.
let _tsProgram = null;
let _tsChecker = null;
function getTypeChecker() {
  if (_tsChecker) return { program: _tsProgram, checker: _tsChecker };
  const tsconfigPath = path.join(reactDir, "tsconfig.json");
  const configFile = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, reactDir);
  _tsProgram = ts.createProgram({
    rootNames: parsed.fileNames,
    options: { ...parsed.options, noEmit: true },
  });
  _tsChecker = _tsProgram.getTypeChecker();
  return { program: _tsProgram, checker: _tsChecker };
}

function extractPropsViaTypeChecker(filePath, exportName, origName) {
  const { program, checker } = getTypeChecker();
  const sf = program.getSourceFile(filePath);
  if (!sf) return [];
  const moduleSym = checker.getSymbolAtLocation(sf);
  if (!moduleSym) return [];
  const exportsList = checker.getExportsOfModule(moduleSym);
  const sym = exportsList.find((s) => s.name === origName || s.name === exportName);
  if (!sym) return [];

  const resolvedSym =
    (sym.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(sym) : sym;
  const type = checker.getTypeOfSymbolAtLocation(resolvedSym, sf);

  // Extract props type from call signatures (FC / ForwardRefExoticComponent) or construct signatures (Class component)
  const sigs = [...type.getCallSignatures(), ...type.getConstructSignatures()];
  const propsTypes = [];
  for (const sig of sigs) {
    const p0 = sig.parameters[0];
    if (p0) {
      propsTypes.push(checker.getTypeOfSymbolAtLocation(p0, sf));
    }
  }
  if (propsTypes.length === 0) return [];

  const ownProps = new Set();
  const fallbackProps = new Set();

  for (const pType of propsTypes) {
    const unionParts = pType.isUnion() ? pType.types : [pType];
    for (const part of unionParts) {
      for (const prop of part.getProperties()) {
        const name = prop.name;
        if (!name || name.startsWith("aria-") || name.startsWith("__") || name === "ref" || name === "key") {
          continue;
        }
        const decls = prop.declarations ?? [];
        const isReactDomOnly =
          decls.length === 0 ||
          decls.every((d) => {
            const fname = d.getSourceFile().fileName;
            return (
              fname.includes("@types/react/") ||
              fname.includes("/typescript/lib/") ||
              fname.includes("lib.dom.d.ts") ||
              fname.includes("recharts/types/util/types.d.ts")
            );
          });
        if (!isReactDomOnly) {
          ownProps.add(name);
        } else if (name === "children" || name === "className" || name === "style" || name === "id") {
          fallbackProps.add(name);
        }
      }
    }
  }

  return ownProps.size > 0 ? [...ownProps] : [...fallbackProps];
}

function getSourceFile(filePath) {
  if (sourceCache.has(filePath)) return sourceCache.get(filePath);
  const text = fs.readFileSync(filePath, "utf8");
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, kind);
  sourceCache.set(filePath, sf);
  return sf;
}

function resolveSourceFile(baseDir, relSpec) {
  const candidate = path.resolve(baseDir, relSpec);
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    const withExt = candidate.replace(/\.(?:tsx|ts)$/, "") + ext;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) return withExt;
  }
  return null;
}

/** Include PascalCase components including multi-uppercase prefixes (`AIImage`, `KpiRow`), exclude UPPER_SNAKE_CASE constants. */
function isComponentExportName(name) {
  if (!/^[A-Z]/.test(name)) return false;
  if (/^[A-Z0-9_]+$/.test(name)) return false; // UPPER_SNAKE_CASE constant
  return true;
}

/** Detect actual React.createContext(...) / createContext(...) objects so public UI components named `Context` are kept. */
function isReactContextObject(filePath, symbolName) {
  if (!filePath) return false;
  const sf = getSourceFile(filePath);
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || decl.name.text !== symbolName || !decl.initializer) continue;
      let init = decl.initializer;
      while (
        ts.isParenthesizedExpression(init) ||
        ts.isAsExpression(init) ||
        ts.isSatisfiesExpression(init)
      ) {
        init = init.expression;
      }
      if (ts.isCallExpression(init)) {
        const callee = init.expression.getText(sf);
        if (callee === "createContext" || callee === "React.createContext") {
          return true;
        }
      }
    }
  }
  return false;
}

function parseReExports(entryFilePath) {
  const sf = getSourceFile(entryFilePath);
  const baseDir = path.dirname(entryFilePath);
  const results = [];

  for (const stmt of sf.statements) {
    if (!ts.isExportDeclaration(stmt) || !stmt.moduleSpecifier || !ts.isStringLiteral(stmt.moduleSpecifier)) {
      continue;
    }
    if (stmt.isTypeOnly) continue;
    const resolved = resolveSourceFile(baseDir, stmt.moduleSpecifier.text);
    const clause = stmt.exportClause;
    if (!clause || !ts.isNamedExports(clause)) continue;

    for (const el of clause.elements) {
      if (el.isTypeOnly) continue;
      const exportName = el.name.text;
      const origName = el.propertyName ? el.propertyName.text : exportName;
      if (!isComponentExportName(exportName)) continue;
      if (isReactContextObject(resolved, origName)) continue;
      results.push({ exportName, origName, resolved });
    }
  }
  return results;
}

function collectSlotsFromNode(node, outSet) {
  if (!node) return;
  if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === "data-slot") {
    if (node.initializer && ts.isStringLiteral(node.initializer)) {
      outSet.add(node.initializer.text);
    } else if (
      node.initializer &&
      ts.isJsxExpression(node.initializer) &&
      node.initializer.expression &&
      ts.isStringLiteral(node.initializer.expression)
    ) {
      outSet.add(node.initializer.expression.text);
    }
  }
  if (ts.isPropertyAssignment(node)) {
    const key =
      ts.isStringLiteral(node.name) || ts.isIdentifier(node.name) ? node.name.text : null;
    if (key === "data-slot" && ts.isStringLiteral(node.initializer)) {
      outSet.add(node.initializer.text);
    }
  }
  ts.forEachChild(node, (child) => collectSlotsFromNode(child, outSet));
}

function extractPropNamesFromTypeNode(typeNode, typeMap, visited = new Set()) {
  if (!typeNode) return [];
  const props = [];

  if (ts.isTypeLiteralNode(typeNode)) {
    for (const member of typeNode.members) {
      if ((ts.isPropertySignature(member) || ts.isMethodSignature(member)) && member.name) {
        const name = ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)
          ? member.name.text
          : null;
        if (name) props.push(name);
      }
    }
    return props;
  }

  if (ts.isIntersectionTypeNode(typeNode)) {
    for (const t of typeNode.types) {
      props.push(...extractPropNamesFromTypeNode(t, typeMap, visited));
    }
    return props;
  }

  if (ts.isParenthesizedTypeNode(typeNode)) {
    return extractPropNamesFromTypeNode(typeNode.type, typeMap, visited);
  }

  if (ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName)) {
    const refName = typeNode.typeName.text;
    if (visited.has(refName)) return [];
    visited.add(refName);
    const decl = typeMap.get(refName);
    if (decl) {
      if (ts.isInterfaceDeclaration(decl)) {
        for (const member of decl.members) {
          if ((ts.isPropertySignature(member) || ts.isMethodSignature(member)) && member.name) {
            const name = ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)
              ? member.name.text
              : null;
            if (name) props.push(name);
          }
        }
      } else if (ts.isTypeAliasDeclaration(decl)) {
        props.push(...extractPropNamesFromTypeNode(decl.type, typeMap, visited));
      }
    }
  }

  return props;
}

function extractDestructuredPropNames(param) {
  if (!param || !ts.isObjectBindingPattern(param.name)) return [];
  const names = [];
  for (const el of param.name.elements) {
    if (el.dotDotDotToken) continue;
    if (el.propertyName) {
      const pn = ts.isIdentifier(el.propertyName) || ts.isStringLiteral(el.propertyName)
        ? el.propertyName.text
        : null;
      if (pn) names.push(pn);
    } else if (ts.isIdentifier(el.name)) {
      names.push(el.name.text);
    }
  }
  return names;
}

function analyzeComponentInFile(filePath, exportName, origName) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { dataSlots: [], keyProps: [] };
  }
  const sf = getSourceFile(filePath);
  const typeMap = new Map();
  let componentDecl = null;

  for (const stmt of sf.statements) {
    if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt)) {
      typeMap.set(stmt.name.text, stmt);
    }
    if (ts.isFunctionDeclaration(stmt) && stmt.name && (stmt.name.text === origName || stmt.name.text === exportName)) {
      componentDecl = stmt;
    }
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && (decl.name.text === origName || decl.name.text === exportName)) {
          componentDecl = decl;
        }
      }
    }
    if (ts.isClassDeclaration(stmt) && stmt.name && (stmt.name.text === origName || stmt.name.text === exportName)) {
      componentDecl = stmt;
    }
  }

  // 1. Extract component-scoped data-slot attributes
  const slots = new Set();
  if (componentDecl) {
    collectSlotsFromNode(componentDecl, slots);
  }

  // 2. Extract real keyProps via AST (named Props interface/type -> forwardRef type arg -> parameter type -> destructured keys)
  const propSet = new Set();
  const addProps = (list) => {
    for (const p of list) {
      if (p && !p.startsWith("aria-")) propSet.add(p);
    }
  };

  for (const candidate of [`${origName}Props`, `${exportName}Props`]) {
    const decl = typeMap.get(candidate);
    if (decl) {
      if (ts.isInterfaceDeclaration(decl)) {
        for (const m of decl.members) {
          if ((ts.isPropertySignature(m) || ts.isMethodSignature(m)) && m.name) {
            const name = ts.isIdentifier(m.name) || ts.isStringLiteral(m.name) ? m.name.text : null;
            if (name) propSet.add(name);
          }
        }
      } else if (ts.isTypeAliasDeclaration(decl)) {
        addProps(extractPropNamesFromTypeNode(decl.type, typeMap));
      }
    }
  }

  if (componentDecl) {
    if (ts.isFunctionDeclaration(componentDecl) && componentDecl.parameters.length > 0) {
      const p0 = componentDecl.parameters[0];
      if (p0.type) addProps(extractPropNamesFromTypeNode(p0.type, typeMap));
      if (propSet.size === 0) addProps(extractDestructuredPropNames(p0));
    } else if (ts.isVariableDeclaration(componentDecl) && componentDecl.initializer) {
      let init = componentDecl.initializer;
      // Unwrap React.forwardRef<Ref, Props>((props, ref) => ...) or React.memo(...)
      if (ts.isCallExpression(init)) {
        if (init.typeArguments && init.typeArguments.length >= 2) {
          addProps(extractPropNamesFromTypeNode(init.typeArguments[1], typeMap));
        }
        const arg0 = init.arguments[0];
        if (arg0 && (ts.isArrowFunction(arg0) || ts.isFunctionExpression(arg0)) && arg0.parameters.length > 0) {
          const p0 = arg0.parameters[0];
          if (p0.type) addProps(extractPropNamesFromTypeNode(p0.type, typeMap));
          if (propSet.size === 0) addProps(extractDestructuredPropNames(p0));
        }
      } else if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
        const p0 = init.parameters[0];
        if (p0) {
          if (p0.type) addProps(extractPropNamesFromTypeNode(p0.type, typeMap));
          if (propSet.size === 0) addProps(extractDestructuredPropNames(p0));
        }
      } else if (ts.isIdentifier(init)) {
        // Local alias (e.g. `export const Subagent = Agent;`)
        const aliasTarget = init.text;
        if (aliasTarget !== origName && aliasTarget !== exportName) {
          const aliased = analyzeComponentInFile(filePath, aliasTarget, aliasTarget);
          for (const s of aliased.dataSlots) slots.add(s);
          addProps(aliased.keyProps);
        }
      }
    } else if (ts.isClassDeclaration(componentDecl) && componentDecl.heritageClauses) {
      for (const hc of componentDecl.heritageClauses) {
        for (const t of hc.types) {
          if (t.typeArguments && t.typeArguments.length > 0) {
            addProps(extractPropNamesFromTypeNode(t.typeArguments[0], typeMap));
          }
        }
      }
    }
  }

  // 3. Fallback to TypeScript TypeChecker for Radix/Recharts re-exported primitives & wrappers
  if (propSet.size === 0) {
    addProps(extractPropsViaTypeChecker(filePath, exportName, origName));
  }

  return {
    dataSlots: [...slots].sort(),
    keyProps: [...propSet].slice(0, 20),
  };
}

const components = [];
const seen = new Set();

for (const entry of ENTRYPOINTS) {
  const entryPath = path.join(reactSrc, entry.file);
  if (!fs.existsSync(entryPath)) continue;

  const directExports = parseReExports(entryPath);
  for (const item of directExports) {
    let targetFile = item.resolved;
    let origName = item.origName;
    // Follow up to 2 levels of barrel re-export (e.g. provider/index.ts, shells/index.ts)
    for (let depth = 0; depth < 2; depth += 1) {
      if (targetFile && /index\.tsx?$/.test(targetFile)) {
        const subExports = parseReExports(targetFile);
        const found = subExports.find((s) => s.exportName === origName);
        if (found?.resolved) {
          targetFile = found.resolved;
          origName = found.origName;
          continue;
        }
      }
      break;
    }

    const key = `${entry.subpath}::${item.exportName}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const relSource = targetFile ? path.relative(repoRoot, targetFile).split(path.sep).join("/") : null;
    const { dataSlots, keyProps } = analyzeComponentInFile(targetFile, item.exportName, origName);

    components.push({
      name: item.exportName,
      package: "@tabula-ui/react",
      subpath: entry.subpath,
      category: entry.category,
      source: relSource,
      dataSlots,
      keyProps,
    });
  }
}

components.sort((a, b) => a.subpath.localeCompare(b.subpath) || a.name.localeCompare(b.name));

const manifest = {
  schema: "tabula-components-manifest.v1",
  version: "1.0.0",
  packages: {
    tokens: "@tabula-ui/tokens",
    react: "@tabula-ui/react",
    check: "@tabula-ui/check",
  },
  themes: [
    "washi",
    "sumi",
    "nord-light",
    "nord-dark",
    "dracula-light",
    "dracula-dark",
    "gruvbox-light",
    "gruvbox-dark",
    "solarized-light",
    "solarized-dark",
  ],
  componentCount: components.length,
  components,
};

const outPath = path.join(repoRoot, "components.manifest.json");
const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
const withProps = components.filter((c) => c.keyProps.length > 0).length;

if (isCheckMode) {
  const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
  if (existing !== serialized) {
    console.error(
      `Manifest out of date (${path.relative(repoRoot, outPath)}). Run: node scripts/gen-manifest.mjs`,
    );
    process.exit(1);
  }
  console.log(
    `Verified ${path.relative(repoRoot, outPath)} (${components.length} components, ${withProps} with extracted keyProps)`,
  );
} else {
  fs.writeFileSync(outPath, serialized, "utf8");
  console.log(
    `Generated ${path.relative(repoRoot, outPath)} (${components.length} components, ${withProps} with extracted keyProps)`,
  );
}
