import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn } from "../../lib/utils.ts";
import type { StatusTone } from "./status-dot.tsx";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const AVATAR_SIZE_CLASS: Record<AvatarSize, string> = {
  xs: "size-5 text-micro",
  sm: "size-7 text-micro",
  md: "size-8 text-xs",
  lg: "size-10 text-sm",
  xl: "size-14 text-base",
};

const STATUS_DOT_COLOR: Record<StatusTone, string> = {
  ready: "bg-status-ready",
  starting: "bg-status-starting",
  stopped: "bg-status-stopped",
  error: "bg-status-error",
};

export interface AvatarProps
  extends React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root> {
  size?: AvatarSize;
  status?: StatusTone;
}

export const Avatar = React.forwardRef<
  React.ComponentRef<typeof AvatarPrimitive.Root>,
  AvatarProps
>(({ className, size = "md", status, children, ...props }, ref) => {
  const root = (
    <AvatarPrimitive.Root
      ref={ref}
      data-slot="avatar"
      className={cn(
        "relative flex shrink-0 overflow-hidden rounded-full",
        AVATAR_SIZE_CLASS[size],
        className,
      )}
      {...props}
    >
      {children}
    </AvatarPrimitive.Root>
  );

  if (!status) return root;

  return (
    <span className="relative inline-flex shrink-0">
      {root}
      <span
        role="img"
        aria-label={`Status: ${status}`}
        className={cn(
          "absolute bottom-0 end-0 size-2.5 rounded-full ring-2 ring-background",
          STATUS_DOT_COLOR[status],
        )}
      />
    </span>
  );
});
Avatar.displayName = "Avatar";

export const AvatarImage = React.forwardRef<
  React.ComponentRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    data-slot="avatar-image"
    className={cn("aspect-square size-full object-cover", className)}
    {...props}
  />
));
AvatarImage.displayName = "AvatarImage";

export const AvatarFallback = React.forwardRef<
  React.ComponentRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    data-slot="avatar-fallback"
    className={cn(
      "flex size-full items-center justify-center rounded-full bg-muted font-medium text-foreground",
      className,
    )}
    {...props}
  />
));
AvatarFallback.displayName = "AvatarFallback";

export interface AvatarGroupItem {
  id: string;
  name: string;
  src?: string;
  fallback: string;
}

export function AvatarGroup({
  items,
  max = 4,
  size = "md",
  className,
}: {
  items: readonly AvatarGroupItem[];
  max?: number;
  size?: AvatarSize;
  className?: string;
}) {
  const visible = items.slice(0, max);
  const overflow = Math.max(0, items.length - visible.length);

  return (
    <div className={cn("flex items-center -space-x-2", className)}>
      {visible.map((item) => (
        <Avatar
          key={item.id}
          size={size}
          className="ring-2 ring-background"
          title={item.name}
        >
          {item.src ? <AvatarImage src={item.src} alt={item.name} /> : null}
          <AvatarFallback>{item.fallback}</AvatarFallback>
        </Avatar>
      ))}
      {overflow > 0 ? (
        <span
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full bg-secondary font-mono font-medium text-muted-foreground ring-2 ring-background tb-tabular",
            AVATAR_SIZE_CLASS[size],
          )}
          aria-label={`${overflow} more`}
        >
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}
