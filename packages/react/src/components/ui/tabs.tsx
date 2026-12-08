import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../../lib/utils.ts";

export type TabsVariant = "pill" | "underline";

const TabsVariantContext = React.createContext<TabsVariant>("pill");

export interface TabsProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> {
  variant?: TabsVariant;
}

export const Tabs = React.forwardRef<React.ComponentRef<typeof TabsPrimitive.Root>, TabsProps>(
  ({ variant = "pill", ...props }, ref) => (
    <TabsVariantContext.Provider value={variant}>
      <TabsPrimitive.Root ref={ref} data-slot="tabs" {...props} />
    </TabsVariantContext.Provider>
  ),
);
Tabs.displayName = "Tabs";

export interface TabsListProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  variant?: TabsVariant;
}

export const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  TabsListProps
>(({ className, variant: variantProp, ...props }, ref) => {
  const ctxVariant = React.useContext(TabsVariantContext);
  const variant = variantProp ?? ctxVariant;
  return (
    <TabsPrimitive.List
      ref={ref}
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(
        variant === "underline"
          ? "inline-flex items-center gap-4 border-b border-border text-muted-foreground"
          : "inline-flex h-9 items-center justify-center gap-1 rounded-full bg-muted p-1 text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

export interface TabsTriggerProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> {
  variant?: TabsVariant;
}

export const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  TabsTriggerProps
>(({ className, variant: variantProp, ...props }, ref) => {
  const ctxVariant = React.useContext(TabsVariantContext);
  const variant = variantProp ?? ctxVariant;
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      data-slot="tab"
      className={cn(
        variant === "underline"
          ? "relative -mb-px inline-flex cursor-pointer items-center justify-center whitespace-nowrap border-b-2 border-transparent px-1 pb-2.5 pt-1 text-compact font-medium transition-[color,border-color] duration-150 hover:text-foreground disabled:pointer-events-none disabled:opacity-45 data-[state=active]:border-primary data-[state=active]:text-foreground"
          : "inline-flex h-7 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-transparent px-3 text-compact font-medium transition-colors duration-150 hover:text-foreground disabled:pointer-events-none disabled:opacity-45 data-[state=active]:border-border-control-hover data-[state=active]:bg-background data-[state=active]:text-foreground",
        className,
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content ref={ref} data-slot="tabs-content" className={cn("mt-3", className)} {...props} />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
