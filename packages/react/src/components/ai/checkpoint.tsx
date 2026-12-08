import { Bookmark, RotateCcw } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../ui/button.tsx";

export interface CheckpointProps {
  label: string;
  timestamp?: string;
  restored?: boolean;
  onRestore?: () => void;
  className?: string;
}

export function Checkpoint({
  label,
  timestamp,
  restored = false,
  onRestore,
  className,
}: CheckpointProps) {
  return (
    <div
      className={cn("flex min-w-0 items-center gap-3 py-1", className)}
      data-slot="checkpoint"
      data-testid="ai-checkpoint"
    >
      <div className="h-px flex-1 bg-border" role="separator" aria-hidden="true" />
      <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-subtle py-1 ps-2.5 pe-1.5 text-xs text-muted-foreground">
        <Bookmark className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="font-medium text-foreground">{label}</span>
        {timestamp ? <span className="font-mono text-micro tb-tabular">{timestamp}</span> : null}
        {onRestore ? (
          <Button
            size="sm"
            variant={restored ? "secondary" : "tonal"}
            className="h-7 px-2.5 text-micro"
            leadingIcon={<RotateCcw className="size-3" />}
            onClick={onRestore}
          >
            {restored ? "Restored" : "Restore"}
          </Button>
        ) : null}
      </div>
      <div className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  );
}
