import { ListOrdered, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Badge } from "../ui/badge.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { StatusDot } from "../ui/status-dot.tsx";
import { Surface } from "../ui/surface.tsx";

export interface QueueItem {
  id: string;
  title: string;
  subtitle?: string;
  status: "active" | "queued" | "done";
}

export interface QueueProps {
  title?: string;
  items: readonly QueueItem[];
  onRemove?: (id: string) => void;
  className?: string;
}

export function Queue({ title = "Prompt & Task Queue", items, onRemove, className }: QueueProps) {
  return (
    <Surface
      tone="card"
      className={cn("overflow-hidden text-card-foreground", className)}
      data-testid="ai-queue"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3.5 py-2">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
          <ListOrdered className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{title}</span>
        </span>
        <Badge variant="secondary" className="font-mono tb-tabular">
          {items.length}
        </Badge>
      </div>
      {items.length === 0 ? (
        <p className="m-0 px-3.5 py-4 text-center text-xs text-muted-foreground">Queue is clear.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
          {items.map((item) => {
            const dotTone =
              item.status === "done" ? "ready" : item.status === "active" ? "starting" : "stopped";
            const statusLabel =
              item.status === "done" ? "Done" : item.status === "active" ? "Active" : "Queued";
            return (
              <li
                key={item.id}
                data-status={item.status}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <StatusDot tone={dotTone} />
                  <div className="flex min-w-0 flex-col">
                    <span
                      className={cn(
                        "truncate font-medium text-foreground",
                        item.status === "done" && "text-muted-foreground line-through",
                      )}
                    >
                      {item.title}
                    </span>
                    {item.subtitle ? (
                      <span className="truncate text-micro text-muted-foreground">{item.subtitle}</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    data-queue-status={item.status}
                    className={cn(
                      "font-mono text-micro",
                      item.status === "active" ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {statusLabel}
                  </span>
                  {onRemove ? (
                    <IconButton
                      size="sm"
                      ariaLabel={`Remove ${item.title}`}
                      tooltip="Remove from queue"
                      onClick={() => onRemove(item.id)}
                    >
                      <Trash2 aria-hidden="true" />
                    </IconButton>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Surface>
  );
}
