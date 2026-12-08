import * as React from "react";
import { LocateFixed, Minus, Plus } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface WorkflowNodeItem {
  id: string;
  label: string;
  subtitle: string;
  status: "done" | "active" | "pending";
  x: number;
  y: number;
}

export interface WorkflowEdgeItem {
  id: string;
  from: string;
  to: string;
  animated?: boolean;
}

export interface WorkflowCanvasProps {
  nodes: readonly WorkflowNodeItem[];
  edges: readonly WorkflowEdgeItem[];
  selectedId?: string;
  defaultSelectedId?: string;
  onSelectNode?: (id: string) => void;
  zoom?: number;
  defaultZoom?: number;
  onZoomChange?: (zoom: number) => void;
  className?: string;
}

const VIEW_W = 680;
const VIEW_H = 210;
const NODE_W = 152;
const NODE_H = 56;

export const WorkflowCanvas = React.forwardRef<HTMLDivElement, WorkflowCanvasProps>(
  (
    {
      nodes,
      edges,
      selectedId: controlledSelectedId,
      defaultSelectedId,
      onSelectNode,
      zoom: controlledZoom,
      defaultZoom = 1,
      onZoomChange,
      className,
    },
    ref,
  ) => {
    const rawId = React.useId();
    const patternId = `lgCanvasDots-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const [uncontrolledZoom, setUncontrolledZoom] = React.useState(defaultZoom);
    const [uncontrolledSelectedId, setUncontrolledSelectedId] = React.useState<string>(
      defaultSelectedId ?? nodes[0]?.id ?? "",
    );
    const nodeBtnRefs = React.useRef<Map<string, HTMLButtonElement | null>>(new Map());

    const zoom = controlledZoom ?? uncontrolledZoom;
    const selectedId = controlledSelectedId ?? uncontrolledSelectedId;

    const updateZoom = React.useCallback(
      (next: number) => {
        const clamped = Math.max(0.75, Math.min(1.35, Number(next.toFixed(2))));
        if (controlledZoom === undefined) setUncontrolledZoom(clamped);
        onZoomChange?.(clamped);
      },
      [controlledZoom, onZoomChange],
    );

    const selectNode = React.useCallback(
      (id: string) => {
        if (controlledSelectedId === undefined) setUncontrolledSelectedId(id);
        onSelectNode?.(id);
      },
      [controlledSelectedId, onSelectNode],
    );

    const byId = React.useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
    const selected = byId.get(selectedId) ?? nodes[0];

    const handleNodeKeyDown = (ev: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
      if (nodes.length === 0) return;
      let nextIdx: number | null = null;
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        nextIdx = (idx + 1) % nodes.length;
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        nextIdx = (idx - 1 + nodes.length) % nodes.length;
      } else if (ev.key === "Home") {
        nextIdx = 0;
      } else if (ev.key === "End") {
        nextIdx = nodes.length - 1;
      }
      if (nextIdx !== null) {
        ev.preventDefault();
        const targetNode = nodes[nextIdx];
        if (targetNode) {
          selectNode(targetNode.id);
          nodeBtnRefs.current.get(targetNode.id)?.focus();
        }
      }
    };

    return (
      <Surface
        ref={ref}
        tone="card"
        className={cn(
          "flex min-w-0 flex-col overflow-hidden text-card-foreground shadow-[var(--shadow-card)]",
          className,
        )}
        data-testid="ai-workflow-canvas"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3 py-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-foreground">Agent Workflow Graph</span>
            {selected ? (
              <Badge variant="tonal">
                {selected.label}: {selected.status}
              </Badge>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            <IconButton
              size="sm"
              ariaLabel="Zoom out workflow"
              tooltip="Zoom out"
              onClick={() => updateZoom(zoom - 0.15)}
            >
              <Minus aria-hidden="true" />
            </IconButton>
            <span className="w-10 text-center font-mono text-micro text-muted-foreground tb-tabular">
              {Math.round(zoom * 100)}%
            </span>
            <IconButton
              size="sm"
              ariaLabel="Zoom in workflow"
              tooltip="Zoom in"
              onClick={() => updateZoom(zoom + 0.15)}
            >
              <Plus aria-hidden="true" />
            </IconButton>
            <IconButton
              size="sm"
              ariaLabel="Reset workflow zoom"
              tooltip="Reset view"
              onClick={() => updateZoom(1)}
            >
              <LocateFixed aria-hidden="true" />
            </IconButton>
          </div>
        </div>

        <div className="tb-scroll-thin overflow-x-auto bg-surface-code/50 p-3 sm:p-4">
          <div
            role="group"
            aria-label="Interactive agent workflow nodes"
            className="tb-workflow-stage relative mx-auto w-full min-w-[42.5rem] aspect-[var(--aspect-workflow)]"
            style={{ "--canvas-zoom": String(zoom) } as React.CSSProperties}
          >
            {/* Purely decorative SVG grid & Bézier connectors */}
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="pointer-events-none size-full overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <pattern id={patternId} width="18" height="18" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="var(--border-strong)" />
                </pattern>
              </defs>
              <rect width={VIEW_W} height={VIEW_H} rx="10" fill={`url(#${patternId})`} />

              {edges.map((edge) => {
                const a = byId.get(edge.from);
                const b = byId.get(edge.to);
                if (!a || !b) return null;
                const x1 = a.x + NODE_W;
                const y1 = a.y + NODE_H / 2;
                const x2 = b.x;
                const y2 = b.y + NODE_H / 2;
                const cx = (x1 + x2) / 2;
                return (
                  <path
                    key={edge.id}
                    d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={edge.animated ? "var(--primary)" : "var(--border-strong)"}
                    strokeWidth={edge.animated ? 2 : 1.5}
                    strokeDasharray={edge.animated ? "5 4" : undefined}
                  />
                );
              })}
            </svg>

            {/* Keyboard-accessible semantic HTML node controls positioned over the SVG stage */}
            {nodes.map((node, idx) => {
              const isSelected = node.id === selected?.id;
              const statusDotClass =
                node.status === "done"
                  ? "bg-status-ready"
                  : node.status === "active"
                    ? "bg-primary"
                    : "bg-status-stopped";
              return (
                <Button
                  key={node.id}
                  ref={(el) => {
                    nodeBtnRefs.current.set(node.id, el);
                  }}
                  variant="outline"
                  size="sm"
                  aria-pressed={isSelected}
                  onClick={() => selectNode(node.id)}
                  onKeyDown={(ev) => handleNodeKeyDown(ev, idx)}
                  style={{
                    left: `${(node.x / VIEW_W) * 100}%`,
                    top: `${(node.y / VIEW_H) * 100}%`,
                    width: `${(NODE_W / VIEW_W) * 100}%`,
                    height: `${(NODE_H / VIEW_H) * 100}%`,
                  }}
                  className={cn(
                    "absolute h-auto flex-col items-stretch justify-center rounded-[var(--radius-lg)] bg-card px-3 py-1.5 text-start",
                    isSelected
                      ? "border-2 border-primary"
                      : "border-border-hover hover:border-primary/60",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={cn("inline-block size-2 shrink-0 rounded-full", statusDotClass)}
                      aria-hidden="true"
                    />
                    <span className="truncate text-xs font-semibold text-foreground">{node.label}</span>
                  </span>
                  <span className="mt-0.5 truncate font-mono text-micro text-muted-foreground">
                    {node.subtitle}
                  </span>
                  <span className="sr-only"> ({node.status})</span>
                </Button>
              );
            })}
          </div>
        </div>
      </Surface>
    );
  },
);
WorkflowCanvas.displayName = "WorkflowCanvas";
