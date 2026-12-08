import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "../../lib/utils.ts";
import {
  TabulaPortalScope,
  usePortalAnchor,
  usePortalContainer,
} from "../../provider/TabulaProvider.tsx";

const TooltipProviderPresenceContext = React.createContext(false);

export function useHasTooltipProvider(): boolean {
  return React.useContext(TooltipProviderPresenceContext);
}

export function TooltipProvider({
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipProviderPresenceContext.Provider value={true}>
      <TooltipPrimitive.Provider {...props}>{children}</TooltipPrimitive.Provider>
    </TooltipProviderPresenceContext.Provider>
  );
}

export function Tooltip({
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Root>) {
  const [anchorRef, anchorMarker] = usePortalAnchor();
  return (
    <TabulaPortalScope anchorRef={anchorRef}>
      {anchorMarker}
      <TooltipPrimitive.Root {...props}>{children}</TooltipPrimitive.Root>
    </TabulaPortalScope>
  );
}

export const TooltipTrigger = TooltipPrimitive.Trigger;

export interface TooltipContentProps
  extends React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content> {
  portalContainer?: HTMLElement | null;
}

export const TooltipContent = React.forwardRef<
  React.ComponentRef<typeof TooltipPrimitive.Content>,
  TooltipContentProps
>(({ className, sideOffset = 6, portalContainer, ...props }, ref) => {
  const container = usePortalContainer(portalContainer);
  return (
    <TooltipPrimitive.Portal container={container}>
      <TooltipPrimitive.Content
        ref={ref}
        data-slot="tooltip"
        sideOffset={sideOffset}
        className={cn(
          "z-[var(--z-tooltip)] overflow-hidden rounded-[var(--radius-control)] bg-tooltip-bg px-2.5 py-1 text-xs font-medium text-tooltip-fg shadow-[var(--shadow-popover)]",
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
});
TooltipContent.displayName = TooltipPrimitive.Content.displayName;
