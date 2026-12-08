import * as React from "react";
import { cn } from "../../lib/utils.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.tsx";

export interface ComposerOptionItem {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  monoLabel?: boolean;
  disabled?: boolean;
}

export interface ComposerOptionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  items: readonly ComposerOptionItem[];
  /** When provided, rows act as selectable radio options with a checkmark indicator. */
  selectedValue?: string;
  onSelect: (value: string) => void;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
  /** @deprecated Handled automatically via Radix Popper placement (`side="top"`). */
  anchorToComposer?: boolean;
  /** Optional footer slot (e.g., pin toggle) rendered below a divider and reachable via keyboard. */
  footer?: React.ReactNode;
  portalContainer?: HTMLElement | null;
  /** Render prop receiving accessibility attributes for the trigger button. */
  renderTrigger: (props: {
    ref: React.RefObject<HTMLButtonElement | null>;
    "aria-haspopup": "menu";
    "aria-expanded": boolean;
    "aria-controls"?: string;
    onClick: () => void;
    onKeyDown: (ev: React.KeyboardEvent) => void;
  }) => React.ReactNode;
}

/**
 * Canonical Composer option menu backed by Radix DropdownMenu (P1-03):
 * - Real Radix roving focus (zero unfocused aria-activedescendant)
 * - Zero highlight reset during streaming re-renders
 * - Single Escape stopPropagation() so enclosing dialogs stay open
 * - Keyboard-reachable footer slot
 * - Zero legacy CSS ancestor coupling
 */
export function ComposerOptionMenu({
  open,
  onOpenChange,
  title,
  items,
  selectedValue,
  onSelect,
  align = "end",
  side = "top",
  footer,
  portalContainer,
  renderTrigger,
}: ComposerOptionMenuProps) {
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const isRadio = selectedValue !== undefined;

  const triggerNode = renderTrigger({
    ref: triggerRef,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    onClick: () => {},
    onKeyDown: () => {},
  });

  const renderItemContent = (item: ComposerOptionItem) => (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-start">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "truncate text-sm font-medium leading-tight text-popover-foreground",
            item.monoLabel && "font-mono",
          )}
        >
          {item.label}
        </span>
        {item.description ? (
          <span className="truncate text-xs leading-snug text-muted-foreground">
            {item.description}
          </span>
        ) : null}
      </span>
      {item.badge ? (
        <span className="shrink-0 rounded-[var(--radius-xs)] bg-secondary px-1.5 py-0.5 text-micro font-medium text-muted-foreground">
          {item.badge}
        </span>
      ) : null}
    </span>
  );

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>{triggerNode}</DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={align}
        sideOffset={8}
        portalContainer={portalContainer}
        onEscapeKeyDown={(event) => {
          event.stopPropagation();
        }}
        className="w-72 max-w-[calc(100vw-2rem)] p-1.5"
      >
        <DropdownMenuLabel>{title}</DropdownMenuLabel>
        {isRadio ? (
          <DropdownMenuRadioGroup
            value={selectedValue}
            onValueChange={(nextValue) => {
              onSelect(nextValue);
              onOpenChange(false);
            }}
          >
            {items.map((item) => (
              <DropdownMenuRadioItem
                key={item.value}
                value={item.value}
                disabled={item.disabled}
                className="py-2"
              >
                {renderItemContent(item)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          items.map((item) => (
            <DropdownMenuItem
              key={item.value}
              disabled={item.disabled}
              onSelect={() => {
                onSelect(item.value);
                onOpenChange(false);
              }}
              className="py-2"
            >
              {renderItemContent(item)}
            </DropdownMenuItem>
          ))
        )}
        {footer ? (
          <>
            <DropdownMenuSeparator />
            <div
              data-slot="composer-menu-footer"
              className="px-1 py-0.5"
              onKeyDown={(event) => {
                // Allow Tab/Space/Enter to activate interactive footer controls cleanly.
                if (event.key === "Escape") {
                  event.stopPropagation();
                }
              }}
            >
              {footer}
            </div>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
