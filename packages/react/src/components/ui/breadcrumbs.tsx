import { ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { isSafeNavigationHref } from "../../lib/sanitize.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbItem[];
  ariaLabel?: string;
  className?: string;
}

export type BreadcrumbProps = BreadcrumbsProps;

export function Breadcrumb({ items, ariaLabel, className }: BreadcrumbsProps) {
  const messages = useTabulaMessages();
  return (
    <nav
      data-slot="breadcrumbs"
      aria-label={ariaLabel ?? messages.breadcrumbNav}
      className={cn("flex min-w-0 items-center", className)}
    >
      <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-xs">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const safeHref = !isLast && !item.onClick && item.href ? isSafeNavigationHref(item.href) : null;
          return (
            <li key={`${idx}-${item.label}`} className="inline-flex min-w-0 items-center gap-1">
              {idx > 0 ? (
                <ChevronRight
                  className="size-3.5 shrink-0 text-muted-foreground rtl:rotate-180"
                  aria-hidden="true"
                />
              ) : null}
              {isLast ? (
                <span aria-current="page" className="truncate font-medium text-foreground">
                  {item.label}
                </span>
              ) : item.onClick ? (
                <button
                  type="button"
                  data-slot="breadcrumb-button"
                  onClick={item.onClick}
                  className="cursor-pointer truncate rounded-full px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-[var(--btn-ghost-hover)] hover:text-foreground"
                >
                  {item.label}
                </button>
              ) : safeHref ? (
                <a
                  href={safeHref}
                  data-slot="breadcrumb-button"
                  className="truncate rounded-full px-1.5 py-0.5 text-muted-foreground no-underline transition-colors hover:bg-[var(--btn-ghost-hover)] hover:text-foreground"
                >
                  {item.label}
                </a>
              ) : (
                <span className="truncate text-muted-foreground">{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export const Breadcrumbs = Breadcrumb;
