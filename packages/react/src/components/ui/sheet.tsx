import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import {
  createScopedPortal,
  TabulaPortalScope,
  usePortalAnchor,
  useTabulaMessages,
} from "../../provider/TabulaProvider.tsx";
import { IconButton } from "./icon-button.tsx";

export function Sheet({
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const [anchorRef, anchorMarker] = usePortalAnchor();
  return (
    <TabulaPortalScope anchorRef={anchorRef}>
      {anchorMarker}
      <DialogPrimitive.Root {...props}>{children}</DialogPrimitive.Root>
    </TabulaPortalScope>
  );
}

export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetPortal = createScopedPortal(DialogPrimitive.Portal, "SheetPortal");

export const SheetOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    data-slot="sheet-overlay"
    className={cn(
      "fixed inset-0 z-[var(--z-modal)] bg-overlay backdrop-blur-[var(--blur-overlay)]",
      className,
    )}
    {...props}
  />
));
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName;

export interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  side?: "start" | "end" | "left" | "right" | "bottom" | "top";
  hideClose?: boolean;
  closeLabel?: string;
  portalContainer?: HTMLElement | null;
}

export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ side = "end", hideClose = false, closeLabel, portalContainer, className, children, ...props }, ref) => {
  const messages = useTabulaMessages();
  const resolvedSide = side === "right" ? "end" : side === "left" ? "start" : side;

  return (
    <SheetPortal container={portalContainer}>
      <SheetOverlay />
      <DialogPrimitive.Content
        ref={ref}
        data-slot="sheet-content"
        className={cn(
          "fixed z-[var(--z-modal)] flex flex-col gap-4 overflow-y-auto bg-card p-5 text-card-foreground shadow-[var(--shadow-modal)]",
          resolvedSide === "end" && "inset-y-0 end-0 h-full w-80 max-w-[85vw] border-s border-border",
          resolvedSide === "start" && "inset-y-0 start-0 h-full w-72 max-w-[85vw] border-e border-border",
          resolvedSide === "top" &&
            "inset-x-0 top-0 max-h-[var(--layout-sheet-max-h)] rounded-b-[var(--radius-surface)] border-b border-border",
          resolvedSide === "bottom" &&
            "tb-safe-bottom inset-x-0 bottom-0 max-h-[var(--layout-sheet-max-h)] rounded-t-[var(--radius-surface)] border-t border-border",
          className,
        )}
        {...props}
      >
        {resolvedSide === "bottom" ? (
          <div className="mx-auto -mt-1 mb-1 h-1 w-10 shrink-0 rounded-full bg-border-strong" aria-hidden="true" />
        ) : null}
        {children}
        {!hideClose ? (
          <DialogPrimitive.Close asChild>
            <IconButton
              ariaLabel={closeLabel ?? messages.close}
              touchTarget
              className="absolute end-3.5 top-3.5"
            >
              <X aria-hidden="true" />
            </IconButton>
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </SheetPortal>
  );
});
SheetContent.displayName = DialogPrimitive.Content.displayName;

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1 pe-8 text-start", className)}
      {...props}
    />
  );
}

export const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    data-slot="sheet-title"
    className={cn("text-base font-semibold", className)}
    {...props}
  />
));
SheetTitle.displayName = DialogPrimitive.Title.displayName;

export const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    data-slot="sheet-description"
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
SheetDescription.displayName = DialogPrimitive.Description.displayName;
