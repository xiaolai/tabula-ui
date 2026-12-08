import * as React from "react";
import { cn } from "../../lib/utils.ts";

export type StackDirection = "row" | "column";
export type StackGap = "0" | "0.5" | "1" | "1.5" | "2" | "2.5" | "3" | "4" | "5" | "6";
export type StackAlign = "start" | "center" | "end" | "stretch" | "baseline";
export type StackJustify = "start" | "center" | "end" | "between" | "around";
export type StackElement = "div" | "section" | "article" | "header" | "footer" | "aside" | "nav" | "form" | "ul" | "ol";

const GAP_CLASSES: Record<StackGap, string> = {
  "0": "gap-0",
  "0.5": "gap-0.5",
  "1": "gap-1",
  "1.5": "gap-1.5",
  "2": "gap-2",
  "2.5": "gap-2.5",
  "3": "gap-3",
  "4": "gap-4",
  "5": "gap-5",
  "6": "gap-6",
};

const ALIGN_CLASSES: Record<StackAlign, string> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  baseline: "items-baseline",
};

const JUSTIFY_CLASSES: Record<StackJustify, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
  around: "justify-around",
};

export interface StackProps extends React.HTMLAttributes<HTMLElement> {
  as?: StackElement;
  direction?: StackDirection;
  gap?: StackGap;
  align?: StackAlign;
  justify?: StackJustify;
  wrap?: boolean;
}

export const Stack = React.forwardRef<HTMLElement, StackProps>(
  (
    {
      as = "div",
      direction = "column",
      gap = "3",
      align,
      justify,
      wrap = false,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = as as React.ElementType;
    return (
      <Comp
        ref={ref}
        data-slot="stack"
        className={cn(
          "flex min-w-0",
          direction === "row" ? "flex-row" : "flex-col",
          GAP_CLASSES[gap],
          align && ALIGN_CLASSES[align],
          justify && JUSTIFY_CLASSES[justify],
          wrap && "flex-wrap",
          className,
        )}
        {...props}
      >
        {children}
      </Comp>
    );
  },
);
Stack.displayName = "Stack";
