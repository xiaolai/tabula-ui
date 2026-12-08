import { CheckCircle2, ChevronDown, FileCode2, Loader2, Search } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../ui/button.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export interface TaskStepItem {
  id: string;
  text: string;
  file?: string;
}

export interface TaskProps {
  title: string;
  status?: "running" | "done" | "pending";
  items: readonly TaskStepItem[];
  defaultOpen?: boolean;
  onSelectFile?: (file: string) => void;
  className?: string;
}

export function Task({
  title,
  status = "done",
  items,
  defaultOpen = true,
  onSelectFile,
  className,
}: TaskProps) {
  return (
    <Surface tone="card" radius="surface" className={cn("overflow-hidden", className)}>
      <Collapsible defaultOpen={defaultOpen} data-testid="ai-task">
        <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-start text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle">
          <span className="flex min-w-0 items-center gap-2">
            {status === "running" ? (
              <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
            ) : status === "done" ? (
              <CheckCircle2 className="size-3.5 shrink-0 text-ok" aria-hidden="true" />
            ) : (
              <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className="truncate">{title}</span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t border-border-subtle px-3.5 py-2.5">
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-xs text-muted-foreground">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-1.5">
                <span>{item.text}</span>
                {item.file ? (
                  <Button
                    variant="chip"
                    size="sm"
                    onClick={() => onSelectFile?.(item.file!)}
                    className="h-auto px-2 py-0.5 font-mono text-micro"
                  >
                    <FileCode2 className="size-3 text-muted-foreground" aria-hidden="true" />
                    <span>{item.file}</span>
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </Surface>
  );
}
