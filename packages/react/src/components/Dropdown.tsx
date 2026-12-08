import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../lib/utils.ts";
import { Button } from "./ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";
import { IconButton } from "./ui/icon-button.tsx";

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface DropdownProps {
  id?: string;
  className?: string;
  label: string;
  value: string;
  options: readonly DropdownOption[];
  onSelect: (value: string) => void;
  ariaLabel?: string;
  tooltip?: string;
  menuLabel?: string;
  triggerIcon?: React.ReactNode;
  disabled?: boolean;
  placement?: "down" | "up";
  align?: "start" | "center" | "end";
  variant?: "default" | "ghost";
  portalContainer?: HTMLElement | null;
}

/**
 * WCAG 2.2 AA keyboard-navigable dropdown backed by Radix DropdownMenu (P1-03).
 * Uses real roving focus (zero unfocused aria-activedescendant), logical RTL alignment,
 * single Escape propagation guard, and scoped portal mounting.
 */
export const Dropdown = React.forwardRef<HTMLButtonElement, DropdownProps>(
  (
    {
      id,
      className,
      label,
      value,
      options,
      onSelect,
      ariaLabel,
      tooltip,
      menuLabel,
      triggerIcon,
      disabled = false,
      placement = "down",
      align = "end",
      variant = "default",
      portalContainer,
    },
    ref,
  ) => {
    const [open, setOpen] = React.useState(false);

    // Wave N P1-5: Close an open dropdown immediately when `disabled` becomes true
    React.useEffect(() => {
      if (disabled) setOpen(false);
    }, [disabled]);

    const effectiveOpen = disabled ? false : open;

    return (
      <DropdownMenu
        open={effectiveOpen}
        onOpenChange={(next) => {
          if (disabled) {
            setOpen(false);
            return;
          }
          setOpen(next);
        }}
      >
        <DropdownMenuTrigger asChild disabled={disabled}>
          {triggerIcon ? (
            <IconButton
              ref={ref}
              id={id}
              size="sm"
              variant="standard"
              className={cn("[&_svg]:size-4", className)}
              ariaLabel={ariaLabel ?? label}
              tooltip={tooltip ?? label}
              disabled={disabled}
            >
              {triggerIcon}
            </IconButton>
          ) : (
            <Button
              ref={ref}
              id={id}
              size="sm"
              variant={variant}
              aria-label={ariaLabel ?? label}
              disabled={disabled}
              className={className}
            >
              <span>{label}</span>
              {placement === "up" ? (
                <ChevronUp className="size-3.5 text-muted-foreground" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
              )}
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={placement === "up" ? "top" : "bottom"}
          align={align}
          sideOffset={6}
          portalContainer={portalContainer}
          onEscapeKeyDown={(event) => {
            event.stopPropagation();
          }}
          className="w-72 max-w-[calc(100vw-2rem)] p-1.5"
        >
          {menuLabel ? <DropdownMenuLabel>{menuLabel}</DropdownMenuLabel> : null}
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(nextValue) => {
              if (disabled) return;
              onSelect(nextValue);
              setOpen(false);
            }}
          >
            {options.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="py-2"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-start">
                  <span className="truncate text-sm font-medium leading-tight text-popover-foreground">
                    {option.label}
                  </span>
                  {option.description ? (
                    <span className="truncate text-xs leading-snug text-muted-foreground">
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
);
Dropdown.displayName = "Dropdown";
