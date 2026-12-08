import * as React from "react";
import { cn } from "../../lib/utils.ts";

export type SurfaceTone = "card" | "subtle" | "elevated" | "code" | "transparent";
export type SurfaceRadius = "none" | "control" | "surface" | "composer" | "pill";
export type SurfacePadding = "none" | "xs" | "sm" | "md" | "lg";
export type SurfaceElement = "div" | "section" | "article" | "aside" | "p" | "span" | "header" | "footer";

const TONE_CLASSES: Record<SurfaceTone, string> = {
  card: "bg-card text-card-foreground",
  subtle: "bg-surface-subtle text-foreground",
  elevated: "bg-surface-elevated text-foreground shadow-[var(--shadow-card)]",
  code: "bg-surface-code text-foreground",
  transparent: "bg-transparent text-foreground",
};

const RADIUS_CLASSES: Record<SurfaceRadius, string> = {
  none: "rounded-none",
  control: "rounded-[var(--radius-control)]",
  surface: "rounded-[var(--radius-surface)]",
  composer: "rounded-[var(--radius-composer)]",
  pill: "rounded-full",
};

const PADDING_CLASSES: Record<SurfacePadding, string> = {
  none: "",
  xs: "px-2.5 py-1.5",
  sm: "p-3",
  md: "p-4",
  lg: "p-6",
};

export interface SurfaceProps extends React.HTMLAttributes<HTMLElement> {
  as?: SurfaceElement;
  tone?: SurfaceTone;
  radius?: SurfaceRadius;
  padding?: SurfacePadding;
  /** Defaults to true for `card`/`elevated`, false for `subtle`/`code`/`transparent`. */
  bordered?: boolean;
}

export const Surface = React.forwardRef<HTMLElement, SurfaceProps>(
  (
    {
      as = "div",
      tone = "card",
      radius = "surface",
      padding = "none",
      bordered,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = as as React.ElementType;
    const showBorder = bordered ?? (tone === "card" || tone === "elevated");
    return (
      <Comp
        ref={ref}
        data-slot="surface"
        data-tone={tone}
        className={cn(
          "min-w-0",
          TONE_CLASSES[tone],
          RADIUS_CLASSES[radius],
          PADDING_CLASSES[padding],
          showBorder && "border border-border",
          className,
        )}
        {...props}
      >
        {children}
      </Comp>
    );
  },
);
Surface.displayName = "Surface";
