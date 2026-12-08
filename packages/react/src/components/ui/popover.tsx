import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "../../lib/utils.ts";
import {
  TabulaPortalScope,
  usePortalAnchor,
  usePortalContainer,
} from "../../provider/TabulaProvider.tsx";

export function Popover({
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Root>) {
  const [anchorRef, anchorMarker] = usePortalAnchor();
  return (
    <TabulaPortalScope anchorRef={anchorRef}>
      {anchorMarker}
      <PopoverPrimitive.Root {...props}>{children}</PopoverPrimitive.Root>
    </TabulaPortalScope>
  );
}

export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export interface PopoverContentProps
  extends React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> {
  portalContainer?: HTMLElement | null;
}

export const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  PopoverContentProps
>(({ className, align = "center", sideOffset = 6, portalContainer, ...props }, ref) => {
  const container = usePortalContainer(portalContainer);
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Content
        ref={ref}
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-[var(--z-popover)] w-72 rounded-[var(--radius-surface)] border border-border bg-popover p-4 text-popover-foreground shadow-[var(--shadow-popover)]",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
});
PopoverContent.displayName = PopoverPrimitive.Content.displayName;
