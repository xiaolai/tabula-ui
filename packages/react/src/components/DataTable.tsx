import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "../lib/utils.ts";
import { useTabulaMessages } from "../provider/TabulaProvider.tsx";
import { Button } from "./ui/button.tsx";
import { Checkbox } from "./ui/checkbox.tsx";
import { SkeletonTableRow } from "./ui/skeleton.tsx";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table.tsx";

export type SortDirection = "asc" | "desc" | "none";

export interface DataColumn<T> {
  key: string;
  header: string;
  numeric?: boolean;
  className?: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  caption?: string;
  scrollLabel?: string;
  columns: readonly DataColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  rowLabel?: (row: T) => string;
  emptyMessage?: string;
  emptySlot?: ReactNode;
  loading?: boolean;
  loadingRows?: number;
  selectable?: boolean;
  selectedKeys?: ReadonlySet<string>;
  onSelectedKeysChange?: (next: Set<string>) => void;
  renderMobileCard?: (row: T) => ReactNode;
}

/** Semantic WCAG 2.2 AA data table with keyboard-scrollable region, logical RTL, i18n, and off-page selection preservation. */
export function DataTable<T>({
  caption,
  scrollLabel,
  columns,
  rows,
  rowKey,
  rowLabel,
  emptyMessage,
  emptySlot,
  loading = false,
  loadingRows = 4,
  selectable = false,
  selectedKeys,
  onSelectedKeysChange,
  renderMobileCard,
}: DataTableProps<T>) {
  const messages = useTabulaMessages();
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>("none");

  const toggleSort = (col: DataColumn<T>) => {
    if (!col.sortable || !col.sortValue) return;
    if (sortKey !== col.key) {
      setSortKey(col.key);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortKey(null);
      setSortDir("none");
    }
  };

  const sortedRows = useMemo(() => {
    if (!sortKey || sortDir === "none") return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, columns, sortKey, sortDir]);

  const allRowKeys = useMemo(() => sortedRows.map(rowKey), [sortedRows, rowKey]);
  const selectedCount = useMemo(
    () => (selectedKeys ? allRowKeys.filter((k) => selectedKeys.has(k)).length : 0),
    [allRowKeys, selectedKeys],
  );
  const allSelected = allRowKeys.length > 0 && selectedCount === allRowKeys.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const toggleAll = () => {
    if (!onSelectedKeysChange) return;
    const next = new Set(selectedKeys ?? []);
    if (allSelected) {
      for (const k of allRowKeys) next.delete(k);
    } else {
      for (const k of allRowKeys) next.add(k);
    }
    onSelectedKeysChange(next);
  };

  const toggleRow = (key: string) => {
    if (!onSelectedKeysChange) return;
    const next = new Set(selectedKeys ?? []);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectedKeysChange(next);
  };

  if (!loading && rows.length === 0) {
    if (emptySlot) return <>{emptySlot}</>;
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        {emptyMessage ?? messages.noResults}
      </p>
    );
  }

  const totalCols = columns.length + (selectable ? 1 : 0);

  const tableView = (
    <Table
      className="tb-table"
      scrollLabel={scrollLabel ?? caption}
      aria-busy={loading || undefined}
    >
      {caption ? <TableCaption>{caption}</TableCaption> : null}
      <TableHeader>
        <TableRow>
          {selectable ? (
            <TableHead scope="col" className="w-10">
              <Checkbox
                checked={allSelected ? true : someSelected ? "indeterminate" : false}
                onCheckedChange={toggleAll}
                aria-label={messages.selectAllRows}
              />
            </TableHead>
          ) : null}
          {columns.map((col) => {
            const activeDir = sortKey === col.key ? sortDir : "none";
            const canSort = Boolean(col.sortable && col.sortValue);
            return (
              <TableHead
                key={col.key}
                scope="col"
                aria-sort={
                  canSort
                    ? activeDir === "asc"
                      ? "ascending"
                      : activeDir === "desc"
                        ? "descending"
                        : "none"
                    : undefined
                }
                className={cn(col.numeric && "text-end", col.className)}
              >
                {canSort ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleSort(col)}
                    className={cn(
                      "h-auto rounded-[var(--radius-control)] px-1 py-0.5 text-xs font-medium text-muted-foreground hover:text-foreground",
                      col.numeric && "ms-auto",
                    )}
                  >
                    <span>{col.header}</span>
                    {activeDir === "asc" ? (
                      <ArrowUp className="size-3 text-foreground" aria-hidden="true" />
                    ) : activeDir === "desc" ? (
                      <ArrowDown className="size-3 text-foreground" aria-hidden="true" />
                    ) : (
                      <ArrowUpDown className="size-3 opacity-50" aria-hidden="true" />
                    )}
                  </Button>
                ) : (
                  col.header
                )}
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading
          ? Array.from({ length: loadingRows }).map((_, idx) => (
              <SkeletonTableRow key={`sk-${idx}`} columns={totalCols} />
            ))
          : sortedRows.map((row, rowIdx) => {
              const key = rowKey(row);
              const isSelected = Boolean(selectedKeys?.has(key));
              const accessibleRowName = rowLabel ? rowLabel(row) : `row ${rowIdx + 1}`;
              return (
                <TableRow
                  key={key}
                  data-state={isSelected ? "selected" : undefined}
                  className={cn(isSelected && "bg-[var(--btn-tonal-bg)]/50")}
                >
                  {selectable ? (
                    <TableCell className="w-10">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleRow(key)}
                        aria-label={messages.selectRow(accessibleRowName)}
                      />
                    </TableCell>
                  ) : null}
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      className={cn(col.numeric && "text-end tb-tabular", col.className)}
                    >
                      {col.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
      </TableBody>
    </Table>
  );

  if (!renderMobileCard) return tableView;

  return (
    <>
      <div
        className="divide-y divide-border border-y border-border sm:hidden"
        aria-busy={loading || undefined}
      >
        {loading
          ? Array.from({ length: loadingRows }).map((_, idx) => (
              <div key={`msk-${idx}`} className="py-3">
                <div className="h-10 animate-pulse rounded-[var(--radius-control)] bg-skeleton-base" />
              </div>
            ))
          : sortedRows.map((row, rowIdx) => {
              const key = rowKey(row);
              const isSelected = Boolean(selectedKeys?.has(key));
              const accessibleRowName = rowLabel ? rowLabel(row) : `row ${rowIdx + 1}`;
              return (
                <div
                  key={key}
                  data-state={isSelected ? "selected" : undefined}
                  className={cn(
                    "flex items-start gap-3 py-3",
                    isSelected && "bg-[var(--btn-tonal-bg)]/35",
                  )}
                >
                  {selectable ? (
                    <div className="pt-0.5">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleRow(key)}
                        aria-label={messages.selectRow(accessibleRowName)}
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">{renderMobileCard(row)}</div>
                </div>
              );
            })}
      </div>
      <div className="hidden sm:block">{tableView}</div>
    </>
  );
}
