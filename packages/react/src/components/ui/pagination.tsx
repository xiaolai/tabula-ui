import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { Button } from "./button.tsx";
import { IconButton } from "./icon-button.tsx";

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  ariaLabel?: string;
  previousLabel?: string;
  nextLabel?: string;
  className?: string;
}

const MAX_SAFE_TOTAL_PAGES = 1_000_000;

function clampFinitePage(raw: number, max: number): number {
  if (!Number.isFinite(raw)) return 1;
  const truncated = Math.trunc(raw);
  return Math.min(max, Math.max(1, truncated));
}

function buildPageList(page: number, totalPages: number): Array<number | "ellipsis"> {
  const safeTotal = clampFinitePage(totalPages, MAX_SAFE_TOTAL_PAGES);
  const safePage = clampFinitePage(page, safeTotal);
  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  if (safePage > 3) pages.push("ellipsis");
  const start = Math.max(2, safePage - 1);
  const end = Math.min(safeTotal - 1, safePage + 1);
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (safePage < safeTotal - 2) pages.push("ellipsis");
  pages.push(safeTotal);
  return pages;
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
  ariaLabel,
  previousLabel,
  nextLabel,
  className,
}: PaginationProps) {
  const messages = useTabulaMessages();
  const safeTotal = clampFinitePage(totalPages, MAX_SAFE_TOTAL_PAGES);
  const safePage = clampFinitePage(page, safeTotal);
  const items = buildPageList(safePage, safeTotal);

  return (
    <nav
      data-slot="pagination"
      aria-label={ariaLabel ?? messages.paginationNav}
      className={cn(
        "tb-touch-row inline-flex max-w-full flex-wrap items-center justify-center gap-1",
        className,
      )}
    >
      <IconButton
        ariaLabel={previousLabel ?? messages.previousPage}
        size="sm"
        disabled={safePage <= 1}
        onClick={() => onPageChange(safePage - 1)}
      >
        <ChevronLeft className="rtl:rotate-180" aria-hidden="true" />
      </IconButton>

      {items.map((item, idx) =>
        item === "ellipsis" ? (
          <span
            key={`e-${idx}`}
            aria-hidden="true"
            className="inline-flex size-7 items-center justify-center text-xs text-muted-foreground"
          >
            …
          </span>
        ) : (
          <button
            key={item}
            data-slot="pagination-button"
            type="button"
            aria-current={item === safePage ? "page" : undefined}
            aria-label={messages.pageOf(item, safeTotal)}
            onClick={() => onPageChange(item)}
            className={cn(
              "tb-press-sm tb-motion-interactive inline-flex size-7 cursor-pointer items-center justify-center rounded-full font-mono text-xs font-medium tb-tabular",
              item === safePage
                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                : "text-muted-foreground hover:bg-[var(--btn-ghost-hover)] hover:text-foreground",
            )}
          >
            {item}
          </button>
        ),
      )}

      <IconButton
        ariaLabel={nextLabel ?? messages.nextPage}
        size="sm"
        disabled={safePage >= safeTotal}
        onClick={() => onPageChange(safePage + 1)}
      >
        <ChevronRight className="rtl:rotate-180" aria-hidden="true" />
      </IconButton>
    </nav>
  );
}

export function LoadOlderButton({
  loading = false,
  onClick,
  label = "Load older items",
  loadingLabel,
  className,
}: {
  loading?: boolean;
  onClick: () => void;
  label?: string;
  loadingLabel?: string;
  className?: string;
}) {
  const messages = useTabulaMessages();
  return (
    <Button
      data-slot="pagination-load-older"
      size="sm"
      variant="secondary"
      disabled={loading}
      aria-busy={loading}
      onClick={onClick}
      className={className}
    >
      {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
      <span>{loading ? (loadingLabel ?? messages.loading) : label}</span>
    </Button>
  );
}
