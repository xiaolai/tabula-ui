import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { CopyButton } from "../CopyButton.tsx";

export interface KeyValueItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
  copyValue?: string;
}

export interface KeyValueListProps {
  items: readonly KeyValueItem[];
  columns?: 1 | 2;
  className?: string;
}

export function KeyValueList({ items, columns = 1, className }: KeyValueListProps) {
  return (
    <dl
      data-slot="key-value-list"
      className={cn(
        "m-0 divide-y divide-border-subtle border-y border-border-subtle",
        columns === 2 && "sm:grid sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0",
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "flex items-center justify-between gap-3 py-2.5 text-sm",
            columns === 2 && "border-b border-border-subtle",
          )}
        >
          <dt className="shrink-0 text-xs font-medium text-muted-foreground">{item.label}</dt>
          <dd className="m-0 flex min-w-0 items-center justify-end gap-1.5 text-end text-foreground">
            <span className={cn("truncate", item.mono && "font-mono text-xs tb-tabular")}>
              {item.value}
            </span>
            {item.copyValue ? (
              <CopyButton value={item.copyValue} iconOnly ariaLabel={`Copy ${item.label}`} />
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
