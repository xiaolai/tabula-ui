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

export function Dialog({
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

export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = createScopedPortal(DialogPrimitive.Portal, "DialogPortal");
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    data-slot="dialog-overlay"
    className={cn(
      "fixed inset-0 z-[var(--z-modal)] bg-overlay backdrop-blur-[var(--blur-overlay)]",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const SIZE_CLASSES: Record<"sm" | "md" | "lg" | "xl", string> = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  size?: "sm" | "md" | "lg" | "xl";
  hideClose?: boolean;
  closeLabel?: string;
  portalContainer?: HTMLElement | null;
}

export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, size = "md", hideClose = false, closeLabel, portalContainer, children, ...props }, ref) => {
  const messages = useTabulaMessages();

  return (
    <DialogPortal container={portalContainer}>
      <DialogOverlay />
      <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 pointer-events-none">
        <DialogPrimitive.Content
          ref={ref}
          data-slot="dialog-content"
          className={cn(
            "pointer-events-auto relative grid max-h-[var(--layout-overlay-max-h)] w-full gap-4 overflow-y-auto rounded-[var(--radius-surface)] border border-border bg-card p-6 text-card-foreground shadow-[var(--shadow-modal)]",
            SIZE_CLASSES[size],
            className,
          )}
          {...props}
        >
          {!hideClose ? (
            <DialogPrimitive.Close asChild>
              <IconButton
                ariaLabel={closeLabel ?? messages.close}
                className="absolute end-3.5 top-3.5 z-10"
              >
                <X aria-hidden="true" />
              </IconButton>
            </DialogPrimitive.Close>
          ) : null}
          {children}
        </DialogPrimitive.Content>
      </div>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1.5 pe-8 text-start", className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

export const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    data-slot="dialog-title"
    className={cn("text-lg font-semibold leading-tight tracking-[var(--tb-tracking-display)]", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    data-slot="dialog-description"
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;
