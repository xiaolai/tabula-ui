import * as React from "react";
import { ChevronDown, ChevronRight, FileCode2, Folder, FolderOpen } from "lucide-react";
import { stripBidiOverrides } from "../../lib/sanitize.ts";
import { cn } from "../../lib/utils.ts";
import { Surface } from "../ui/surface.tsx";

export interface FileTreeNode {
  path: string;
  name: string;
  kind: "folder" | "file";
  gitStatus?: "M" | "A" | "D";
  children?: readonly FileTreeNode[];
}

export interface FileTreeProps {
  nodes: readonly FileTreeNode[];
  selectedPath?: string;
  defaultExpanded?: readonly string[];
  onSelect?: (path: string) => void;
  className?: string;
}

interface FlatTreeEntry {
  node: FileTreeNode;
  parentPath: string | null;
}

function flattenVisibleTree(
  list: readonly FileTreeNode[],
  expanded: ReadonlySet<string>,
  parentPath: string | null = null,
): FlatTreeEntry[] {
  const out: FlatTreeEntry[] = [];
  for (const node of list) {
    out.push({ node, parentPath });
    if (node.kind === "folder" && expanded.has(node.path) && node.children?.length) {
      out.push(...flattenVisibleTree(node.children, expanded, node.path));
    }
  }
  return out;
}

export function FileTree({
  nodes,
  selectedPath,
  defaultExpanded = [],
  onSelect,
  className,
}: FileTreeProps) {
  const [expanded, setExpanded] = React.useState<Set<string>>(() => new Set(defaultExpanded));
  const [internalSelected, setInternalSelected] = React.useState<string | undefined>(selectedPath);
  const currentSelected = selectedPath ?? internalSelected;
  const treeRef = React.useRef<HTMLUListElement | null>(null);
  const itemRefs = React.useRef<Map<string, HTMLLIElement | null>>(new Map());
  const prevVisibleRef = React.useRef<readonly FlatTreeEntry[]>([]);
  const hadTreeFocusRef = React.useRef(false);

  const visibleEntries = React.useMemo(
    () => flattenVisibleTree(nodes, expanded),
    [nodes, expanded],
  );

  const [focusedPath, setFocusedPath] = React.useState<string | undefined>(
    () => currentSelected ?? visibleEntries[0]?.node.path,
  );

  const resolvedFocusedPath = React.useMemo(() => {
    if (focusedPath && visibleEntries.some((e) => e.node.path === focusedPath)) {
      return focusedPath;
    }
    if (currentSelected && visibleEntries.some((e) => e.node.path === currentSelected)) {
      return currentSelected;
    }
    return visibleEntries[0]?.node.path;
  }, [focusedPath, currentSelected, visibleEntries]);

  // P1-16: When the currently focused treeitem is removed or collapsed out of view, restore DOM focus
  // to the nearest surviving sibling or parent treeitem so focus never drops to document.body.
  React.useEffect(() => {
    const prevVisible = prevVisibleRef.current;
    prevVisibleRef.current = visibleEntries;

    if (!focusedPath || visibleEntries.length === 0) return;
    const stillVisible = visibleEntries.some((e) => e.node.path === focusedPath);
    if (stillVisible) return;

    const prevIdx = prevVisible.findIndex((e) => e.node.path === focusedPath);
    const prevEntry = prevIdx >= 0 ? prevVisible[prevIdx] : undefined;
    const visibleSet = new Set(visibleEntries.map((e) => e.node.path));

    let fallbackPath: string | undefined;
    if (prevIdx >= 0) {
      // Check next surviving entry at or after prevIdx, then before prevIdx
      for (let i = prevIdx + 1; i < prevVisible.length; i += 1) {
        const candidate = prevVisible[i]!.node.path;
        if (visibleSet.has(candidate)) {
          fallbackPath = candidate;
          break;
        }
      }
      if (!fallbackPath) {
        for (let i = prevIdx - 1; i >= 0; i -= 1) {
          const candidate = prevVisible[i]!.node.path;
          if (visibleSet.has(candidate)) {
            fallbackPath = candidate;
            break;
          }
        }
      }
    }
    if (!fallbackPath && prevEntry?.parentPath && visibleSet.has(prevEntry.parentPath)) {
      fallbackPath = prevEntry.parentPath;
    }
    fallbackPath ??= visibleEntries[0]?.node.path;

    if (fallbackPath) {
      setFocusedPath(fallbackPath);
      if (hadTreeFocusRef.current) {
        itemRefs.current.get(fallbackPath)?.focus();
      }
    }
  }, [visibleEntries, focusedPath]);

  const focusNode = (path: string) => {
    setFocusedPath(path);
    itemRefs.current.get(path)?.focus();
  };

  const toggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleItemKeyDown = (
    event: React.KeyboardEvent<HTMLLIElement>,
    node: FileTreeNode,
  ) => {
    const idx = visibleEntries.findIndex((e) => e.node.path === node.path);
    if (idx < 0) return;
    const isFolder = node.kind === "folder";
    const isOpen = expanded.has(node.path);

    // Wave N P1-3: Only stopPropagation() for keys actually handled by FileTree so Escape/Tab bubble to parent drawers/dialogs.
    switch (event.key) {
      case "Enter":
      case " ": {
        event.preventDefault();
        event.stopPropagation();
        if (isFolder) {
          toggle(node.path);
        } else {
          setInternalSelected(node.path);
          onSelect?.(node.path);
        }
        break;
      }
      case "ArrowDown": {
        event.preventDefault();
        event.stopPropagation();
        const next = visibleEntries[Math.min(visibleEntries.length - 1, idx + 1)];
        if (next) focusNode(next.node.path);
        break;
      }
      case "ArrowUp": {
        event.preventDefault();
        event.stopPropagation();
        const prev = visibleEntries[Math.max(0, idx - 1)];
        if (prev) focusNode(prev.node.path);
        break;
      }
      case "Home": {
        event.preventDefault();
        event.stopPropagation();
        const first = visibleEntries[0];
        if (first) focusNode(first.node.path);
        break;
      }
      case "End": {
        event.preventDefault();
        event.stopPropagation();
        const last = visibleEntries[visibleEntries.length - 1];
        if (last) focusNode(last.node.path);
        break;
      }
      case "ArrowRight":
      case "ArrowLeft": {
        event.preventDefault();
        event.stopPropagation();
        // Wave D: Mirror expand/collapse horizontal arrow directions when rendered in RTL
        const isRtl =
          treeRef.current !== null &&
          typeof getComputedStyle === "function" &&
          getComputedStyle(treeRef.current).direction === "rtl";
        const isExpandKey = isRtl ? event.key === "ArrowLeft" : event.key === "ArrowRight";
        if (isExpandKey) {
          if (isFolder) {
            if (!isOpen) {
              toggle(node.path);
            } else if (node.children && node.children.length > 0) {
              focusNode(node.children[0]!.path);
            }
          }
        } else if (isFolder && isOpen) {
          toggle(node.path);
        } else {
          const parentPath = visibleEntries[idx]?.parentPath;
          if (parentPath) focusNode(parentPath);
        }
        break;
      }
      default:
        break;
    }
  };

  const renderNodes = (list: readonly FileTreeNode[], depth: number) =>
    list.map((node) => {
      const isFolder = node.kind === "folder";
      const isOpen = expanded.has(node.path);
      const isSelected = currentSelected === node.path;
      const isTabStop = resolvedFocusedPath === node.path;
      const safeName = stripBidiOverrides(node.name);
      const statusTone =
        node.gitStatus === "A"
          ? "text-ok"
          : node.gitStatus === "D"
            ? "text-destructive"
            : "text-warn";

      return (
        <li
          key={node.path}
          ref={(el) => {
            itemRefs.current.set(node.path, el);
          }}
          role="treeitem"
          data-slot="tree-item"
          data-tree-path={node.path}
          aria-selected={isSelected}
          aria-expanded={isFolder ? isOpen : undefined}
          tabIndex={isTabStop ? 0 : -1}
          onFocus={(ev) => {
            if (ev.target === ev.currentTarget) {
              setFocusedPath(node.path);
            }
          }}
          onKeyDown={(ev) => handleItemKeyDown(ev, node)}
          className="rounded-[var(--radius-control)] outline-none"
        >
          <div
            data-slot="tree-item-row"
            onClick={(ev) => {
              ev.stopPropagation();
              focusNode(node.path);
              if (isFolder) toggle(node.path);
              else {
                setInternalSelected(node.path);
                onSelect?.(node.path);
              }
            }}
            style={{ "--tree-depth": Math.min(5, depth) } as React.CSSProperties}
            className={cn(
              "tb-file-tree-item tb-motion-interactive flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] py-1.5 pe-2.5 text-start font-mono text-xs",
              isSelected
                ? "bg-[var(--chip-selected-bg)] font-medium text-[var(--chip-selected-fg)]"
                : "text-foreground hover:bg-surface-subtle",
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {isFolder ? (
                <>
                  {isOpen ? (
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  ) : (
                    <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </>
              ) : (
                <>
                  <span className="inline-block w-3.5 shrink-0" aria-hidden="true" />
                  <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </>
              )}
              <span className="truncate">{safeName}</span>
            </span>
            {node.gitStatus ? (
              <span className={cn("shrink-0 font-mono text-micro font-semibold", statusTone)}>
                {node.gitStatus}
              </span>
            ) : null}
          </div>
          {isFolder && isOpen && node.children && node.children.length > 0 ? (
            <ul role="group" className="m-0 list-none p-0">
              {renderNodes(node.children, depth + 1)}
            </ul>
          ) : null}
        </li>
      );
    });

  return (
    <Surface
      tone="card"
      className={cn("overflow-hidden p-2 text-card-foreground", className)}
      data-testid="ai-file-tree"
    >
      <ul
        ref={treeRef}
        role="tree"
        aria-label="Workspace files"
        onFocus={() => {
          hadTreeFocusRef.current = true;
        }}
        onBlur={(ev) => {
          const next = ev.relatedTarget as Node | null;
          if (!next || !treeRef.current?.contains(next)) {
            if ((ev.target as Node | null)?.isConnected !== false) {
              hadTreeFocusRef.current = false;
            }
          }
        }}
        className="m-0 list-none p-0"
      >
        {renderNodes(nodes, 0)}
      </ul>
    </Surface>
  );
}
