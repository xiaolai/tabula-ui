import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { SuggestionChip } from "../ui/chip.tsx";

export interface SuggestionProps {
  suggestion: string;
  icon?: ReactNode;
  onClick?: (suggestion: string) => void;
  disabled?: boolean;
  className?: string;
}

export function Suggestion({
  suggestion,
  icon,
  onClick,
  disabled = false,
  className,
}: SuggestionProps) {
  return (
    <SuggestionChip
      disabled={disabled}
      onClick={() => onClick?.(suggestion)}
      leadingIcon={
        <span className="inline-flex shrink-0 text-muted-foreground" aria-hidden="true">
          {icon ?? <Sparkles className="size-3.5" />}
        </span>
      }
      className={className}
    >
      {suggestion}
    </SuggestionChip>
  );
}

export interface SuggestionsProps {
  items: readonly string[];
  onSelect?: (suggestion: string) => void;
  className?: string;
}

export function Suggestions({ items, onSelect, className }: SuggestionsProps) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2", className)}
      role="group"
      aria-label="Suggested prompts"
      data-testid="ai-suggestions"
    >
      {items.map((item) => (
        <Suggestion key={item} suggestion={item} {...(onSelect ? { onClick: onSelect } : {})} />
      ))}
    </div>
  );
}
