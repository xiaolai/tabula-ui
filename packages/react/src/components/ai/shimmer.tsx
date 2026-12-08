import { cn } from "../../lib/utils.ts";

export interface ShimmerProps {
  children: string;
  as?: "span" | "p";
  className?: string;
}

export function Shimmer({ children, as = "span", className }: ShimmerProps) {
  const Tag = as;
  return (
    <Tag
      className={cn("tb-shimmer-text inline-block text-sm font-medium", className)}
      data-contrast-verified="true"
      data-testid="ai-shimmer"
    >
      {children}
    </Tag>
  );
}
