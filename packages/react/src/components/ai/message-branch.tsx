import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { IconButton } from "../ui/icon-button.tsx";
import { Surface } from "../ui/surface.tsx";

export interface MessageBranchItem {
  id: string;
  label?: string;
  content: React.ReactNode;
}

export interface MessageBranchProps {
  branches: readonly MessageBranchItem[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  className?: string;
}

export function MessageBranch({
  branches,
  index,
  defaultIndex = 0,
  onIndexChange,
  className,
}: MessageBranchProps) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultIndex);
  const total = branches.length;
  const current = Math.min(Math.max(index ?? uncontrolled, 0), Math.max(0, total - 1));
  const active = branches[current];

  const select = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), Math.max(0, total - 1));
    if (index === undefined) setUncontrolled(clamped);
    onIndexChange?.(clamped);
  };

  if (total === 0) return null;

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)} data-testid="message-branch">
      <Surface tone="card" className="min-w-0 p-3.5 text-sm text-card-foreground">
        {active?.content}
      </Surface>
      {total > 1 ? (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <IconButton
            size="sm"
            ariaLabel="Previous response version"
            tooltip="Previous version"
            disabled={current <= 0}
            onClick={() => select(current - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <span className="font-mono text-micro font-medium text-foreground tb-tabular">
            {current + 1} / {total}
          </span>
          <IconButton
            size="sm"
            ariaLabel="Next response version"
            tooltip="Next version"
            disabled={current >= total - 1}
            onClick={() => select(current + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </IconButton>
          {active?.label ? <span className="ms-1 text-micro text-muted-foreground">{active.label}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
