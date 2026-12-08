import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";

export interface SplitButtonAction {
  id: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface SplitButtonProps {
  label: string;
  leadingIcon?: ReactNode;
  onClick: () => void;
  actions: readonly SplitButtonAction[];
  variant?: "filled" | "tonal" | "outlined";
  size?: "sm" | "md";
  disabled?: boolean;
  menuAriaLabel?: string;
  className?: string;
}

const WRAPPER_VARIANT: Record<"filled" | "tonal" | "outlined", string> = {
  filled:
    "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]",
  tonal: "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]",
  outlined: "border border-border bg-card text-foreground",
};

const HOVER_VARIANT: Record<"filled" | "tonal" | "outlined", string> = {
  filled: "hover:bg-[var(--btn-primary-hover)]",
  tonal: "hover:bg-[var(--btn-tonal-hover)]",
  outlined: "hover:bg-[var(--btn-secondary-bg)]",
};

const DIVIDER_VARIANT: Record<"filled" | "tonal" | "outlined", string> = {
  filled: "bg-primary-foreground/25",
  tonal: "bg-current opacity-20",
  outlined: "bg-border",
};

export function SplitButton({
  label,
  leadingIcon,
  onClick,
  actions,
  variant = "filled",
  size = "md",
  disabled = false,
  menuAriaLabel = "More actions",
  className,
}: SplitButtonProps) {
  const heightClass = size === "sm" ? "h-8" : "h-9";
  const buttonDataVariant =
    variant === "filled" ? "default" : variant === "tonal" ? "tonal" : "outline";
  return (
    <div
      data-slot="split-button"
      data-variant={variant}
      className={cn(
        "inline-flex items-stretch rounded-full text-compact font-medium",
        heightClass,
        disabled && "opacity-40",
        className,
      )}
    >
      <button
        type="button"
        data-slot="button"
        data-variant={buttonDataVariant}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-s-full transition-[background-color,transform] duration-150 tb-press disabled:pointer-events-none [&_svg]:size-3.5",
          size === "sm" ? "ps-3.5 pe-2.5" : "ps-4 pe-3",
          WRAPPER_VARIANT[variant],
          HOVER_VARIANT[variant],
        )}
      >
        {leadingIcon}
        <span>{label}</span>
      </button>
      <span className={cn("w-px shrink-0", DIVIDER_VARIANT[variant])} aria-hidden="true" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-slot="button"
            data-variant={buttonDataVariant}
            disabled={disabled}
            aria-label={menuAriaLabel}
            title={menuAriaLabel}
            className={cn(
              "inline-flex cursor-pointer items-center justify-center rounded-e-full transition-[background-color,transform] duration-150 tb-press-sm disabled:pointer-events-none",
              size === "sm" ? "w-8" : "w-9",
              WRAPPER_VARIANT[variant],
              HOVER_VARIANT[variant],
            )}
          >
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((action) => (
            <DropdownMenuItem
              key={action.id}
              destructive={Boolean(action.destructive)}
              disabled={Boolean(action.disabled)}
              onSelect={action.onSelect}
            >
              {action.icon}
              <span>{action.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
