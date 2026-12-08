import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.tsx";
import { Surface } from "../ui/surface.tsx";

export type ReasoningTone = "default" | "flat";

const ReasoningToneContext = React.createContext<ReasoningTone>("default");

export interface ReasoningProps {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  tone?: ReasoningTone;
  className?: string;
  children: React.ReactNode;
}

export function Reasoning({
  defaultOpen = false,
  open,
  onOpenChange,
  tone = "default",
  className,
  children,
}: ReasoningProps) {
  const isFlat = tone === "flat";
  return (
    <ReasoningToneContext.Provider value={tone}>
      {isFlat ? (
        <Collapsible
          defaultOpen={defaultOpen}
          {...(open !== undefined ? { open } : {})}
          {...(onOpenChange !== undefined ? { onOpenChange } : {})}
          data-tone={tone}
          className={cn("w-full border-t border-border-subtle text-sm first:border-t-0", className)}
        >
          {children}
        </Collapsible>
      ) : (
        <Surface tone="subtle" data-tone={tone} className={cn("w-full text-sm", className)}>
          <Collapsible
            defaultOpen={defaultOpen}
            {...(open !== undefined ? { open } : {})}
            {...(onOpenChange !== undefined ? { onOpenChange } : {})}
          >
            {children}
          </Collapsible>
        </Surface>
      )}
    </ReasoningToneContext.Provider>
  );
}

export function ReasoningTrigger({
  title = "Reasoning",
  className,
}: {
  title?: string;
  className?: string;
}) {
  const isFlat = React.useContext(ReasoningToneContext) === "flat";
  return (
    <CollapsibleTrigger
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 text-start text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
        isFlat ? "h-8" : "px-3 py-2",
        className,
      )}
    >
      <span>{title}</span>
      <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
    </CollapsibleTrigger>
  );
}

export function ReasoningContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const isFlat = React.useContext(ReasoningToneContext) === "flat";
  return (
    <CollapsibleContent
      className={cn(
        "font-sans text-compact leading-relaxed text-muted-foreground",
        isFlat
          ? "ms-2 border-s border-border py-1.5 ps-3.5"
          : "border-t border-border px-3 py-2",
        className,
      )}
    >
      <div className="whitespace-pre-wrap break-words">{children}</div>
    </CollapsibleContent>
  );
}
