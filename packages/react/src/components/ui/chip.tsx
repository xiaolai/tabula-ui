import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Check, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { IconButton } from "./icon-button.tsx";

export type ChipSize = "sm" | "md";

const CHIP_SIZE_CLASSES: Record<ChipSize, string> = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-8 px-3.5 text-compact",
};

export interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  size?: ChipSize;
  count?: number;
  leadingIcon?: ReactNode;
  showCheck?: boolean;
}

export function FilterChip({
  selected = false,
  onSelectedChange,
  size = "md",
  count,
  leadingIcon,
  showCheck = true,
  className,
  children,
  onClick,
  ...props
}: FilterChipProps) {
  return (
    <button
      type="button"
      data-slot="chip"
      aria-pressed={selected}
      data-selected={selected ? "true" : "false"}
      onClick={(ev) => {
        onSelectedChange?.(!selected);
        onClick?.(ev);
      }}
      className={cn(
        "tb-motion-interactive tb-press inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border font-medium disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-3.5 [&_svg]:shrink-0",
        CHIP_SIZE_CLASSES[size],
        selected
          ? "border-[var(--chip-selected-border)] bg-[var(--chip-selected-bg)] text-[var(--chip-selected-fg)]"
          : "border-[var(--btn-chip-border)] bg-[var(--btn-chip-bg)] text-foreground hover:border-[var(--btn-chip-hover-border)] hover:bg-[var(--btn-chip-hover-bg)] hover:text-[var(--btn-chip-hover-fg)]",
        className,
      )}
      {...props}
    >
      {selected && showCheck ? <Check className="size-3.5" aria-hidden="true" /> : leadingIcon}
      <span>{children}</span>
      {count !== undefined ? (
        <span className="font-mono text-micro tb-tabular">{count}</span>
      ) : null}
    </button>
  );
}

export interface SuggestionChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: ChipSize;
  leadingIcon?: ReactNode;
}

export function SuggestionChip({
  size = "md",
  leadingIcon,
  className,
  children,
  ...props
}: SuggestionChipProps) {
  return (
    <button
      type="button"
      data-slot="chip"
      className={cn(
        "tb-motion-interactive tb-press inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--btn-chip-border)] bg-[var(--btn-chip-bg)] font-medium text-foreground hover:border-[var(--btn-chip-hover-border)] hover:bg-[var(--btn-chip-hover-bg)] hover:text-[var(--btn-chip-hover-fg)] disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-3.5 [&_svg]:shrink-0",
        CHIP_SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {leadingIcon}
      <span className="truncate">{children}</span>
    </button>
  );
}

export interface InputChipProps {
  label: string;
  leadingIcon?: ReactNode;
  onRemove?: () => void;
  removeAriaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function InputChip({
  label,
  leadingIcon,
  onRemove,
  removeAriaLabel,
  disabled = false,
  className,
}: InputChipProps) {
  return (
    <span
      data-slot="chip"
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface-subtle ps-3 text-xs font-medium text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0",
        onRemove ? "pe-1" : "pe-3",
        disabled && "opacity-45",
        className,
      )}
    >
      {leadingIcon}
      <span className="max-w-44 truncate">{label}</span>
      {onRemove ? (
        <IconButton
          size="xs"
          disabled={disabled}
          onClick={onRemove}
          ariaLabel={removeAriaLabel ?? `Remove ${label}`}
        >
          <X aria-hidden="true" />
        </IconButton>
      ) : null}
    </span>
  );
}
