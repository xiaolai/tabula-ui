import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ShadcnCard,
  type ShadcnCardProps,
} from "./ui/card.tsx";

export interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  variant?: ShadcnCardProps["variant"];
  className?: string;
  children: ReactNode;
}

export function Card({
  title,
  subtitle,
  actions,
  variant = "default",
  className = "",
  children,
}: CardProps) {
  return (
    <ShadcnCard variant={variant} className={cn("tb-card", className)}>
      {title || subtitle || actions ? (
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            {title ? <CardTitle>{title}</CardTitle> : null}
            {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </CardHeader>
      ) : null}
      <CardContent className={title || subtitle || actions ? "pt-0" : "pt-5"}>
        {children}
      </CardContent>
    </ShadcnCard>
  );
}
