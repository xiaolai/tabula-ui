import * as React from "react";
import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";

export const Collapsible = CollapsiblePrimitive.Root;
export const CollapsibleTrigger = React.forwardRef<
  React.ComponentRef<typeof CollapsiblePrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Trigger>
>((props, ref) => <CollapsiblePrimitive.Trigger ref={ref} data-slot="collapsible-trigger" {...props} />);
CollapsibleTrigger.displayName = CollapsiblePrimitive.Trigger.displayName;
export const CollapsibleContent = CollapsiblePrimitive.Content;
