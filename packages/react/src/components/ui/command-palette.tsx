import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Search, X } from "lucide-react";
import { shouldIgnoreEnterForIme } from "../../lib/composer.ts";
import { cn } from "../../lib/utils.ts";
import {
  usePortalAnchor,
  usePortalContainer,
  useTabulaMessages,
} from "../../provider/TabulaProvider.tsx";
import { IconButton } from "./icon-button.tsx";

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  keywords?: readonly string[];
  icon?: ReactNode;
  shortcut?: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly CommandPaletteItem[];
  placeholder?: string;
  emptyText?: string;
  title?: string;
  portalContainer?: HTMLElement | null;
}

function scoreField(field: string, q: string): number {
  const hay = field.toLowerCase();
  if (!hay) return 0;
  if (hay === q) return 100;
  if (hay.startsWith(q)) return 80;
  const idx = hay.indexOf(q);
  if (idx >= 0) {
    const prev = idx > 0 ? hay[idx - 1] : " ";
    return prev === " " || prev === "-" || prev === "_" || prev === "/" ? 65 : 45;
  }
  const words = hay.split(/[\s\-_/]+/).filter(Boolean);
  if (words.length >= q.length) {
    let wi = 0;
    let qi = 0;
    while (wi < words.length && qi < q.length) {
      if (words[wi]!.startsWith(q[qi]!)) qi += 1;
      wi += 1;
    }
    if (qi === q.length) return 30;
  }
  return 0;
}

function scoreCommandMatch(item: CommandPaletteItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const fields = [item.label, item.group, ...(item.keywords ?? [])];
  let best = 0;
  for (let i = 0; i < fields.length; i += 1) {
    const base = scoreField(fields[i] ?? "", q);
    if (base > 0) {
      const boost = i === 0 ? 10 : i === 1 ? 4 : 0;
      if (base + boost > best) best = base + boost;
    }
  }
  return best;
}

/**
 * Spotlight Command Palette with scoped Portal mounting, field-isolated search,
 * focused combobox aria-activedescendant, and keyboard scroll sync.
 */
export function CommandPalette({
  open,
  onOpenChange,
  items,
  placeholder,
  emptyText,
  title = "Command Palette",
  portalContainer,
}: CommandPaletteProps) {
  const messages = useTabulaMessages();
  const [anchorRef, anchorMarker] = usePortalAnchor();
  const container = usePortalContainer(portalContainer, anchorRef.current);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const composingRef = useRef(false);
  const compositionEndAtRef = useRef(0);
  const listId = useId();

  // P1-16: Capture triggering element synchronously on the render where `open` transitions false -> true
  // (before Radix Dialog's layout-effect onOpenAutoFocus moves focus into the search input).
  if (open && !wasOpenRef.current && typeof document !== "undefined") {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      openerRef.current = active;
    }
  }

  useEffect(() => {
    if (!open && wasOpenRef.current) {
      setQuery("");
      setActiveIndex(0);
      const opener = openerRef.current;
      if (opener && opener.isConnected && typeof document !== "undefined") {
        opener.focus();
      }
    }
    wasOpenRef.current = open;
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return [...items];
    return items
      .map((item) => ({ item, score: scoreCommandMatch(item, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
  }, [items, query]);

  const { grouped, flatList } = useMemo(() => {
    const map = new Map<string, Array<{ item: CommandPaletteItem; flatIdx: number }>>();
    const flat: CommandPaletteItem[] = [];
    for (const item of filtered) {
      const bucket = map.get(item.group) ?? [];
      bucket.push({ item, flatIdx: 0 });
      map.set(item.group, bucket);
    }
    const entries = Array.from(map.entries());
    for (const [, bucket] of entries) {
      for (const entry of bucket) {
        entry.flatIdx = flat.length;
        flat.push(entry.item);
      }
    }
    return { grouped: entries, flatList: flat };
  }, [filtered]);

  const safeIndex = flatList.length > 0 ? Math.min(activeIndex, flatList.length - 1) : -1;
  const activeItem = safeIndex >= 0 ? flatList[safeIndex] : undefined;

  useEffect(() => {
    if (!open || !activeItem) return;
    const node = optionRefs.current.get(activeItem.id);
    node?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeItem]);

  const runItem = (item: CommandPaletteItem) => {
    onOpenChange(false);
    item.onSelect();
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (
      shouldIgnoreEnterForIme({
        isComposing: Boolean(ev.nativeEvent.isComposing),
        composing: composingRef.current,
        keyCode: ev.keyCode,
        now: Date.now(),
        compositionEndAt: compositionEndAtRef.current,
      })
    ) {
      return;
    }
    if (flatList.length === 0) return;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setActiveIndex((idx) => (idx + 1) % flatList.length);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActiveIndex((idx) => (idx - 1 + flatList.length) % flatList.length);
    } else if (ev.key === "Enter" && activeItem) {
      ev.preventDefault();
      runItem(activeItem);
    }
  };

  return (
    <>
      {anchorMarker}
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal container={container}>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[var(--z-modal)] bg-overlay" />
          <div className="pointer-events-none fixed inset-x-0 top-[var(--layout-palette-top)] z-[var(--z-modal)] flex justify-center px-4">
            <DialogPrimitive.Content
              data-slot="command-palette"
              aria-label={title}
              data-testid="command-palette"
              onOpenAutoFocus={(ev) => {
                ev.preventDefault();
                inputRef.current?.focus();
              }}
              onCloseAutoFocus={(ev) => {
                const opener = openerRef.current;
                if (opener && opener.isConnected) {
                  ev.preventDefault();
                  opener.focus();
                }
              }}
              className="pointer-events-auto flex w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-surface)] border border-border bg-popover text-popover-foreground shadow-[var(--shadow-modal)]"
            >
              <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
              <div
                data-slot="field-shell"
                className="tb-pill-input-shell flex items-center gap-2.5 border-b border-border px-4 py-3"
              >
                <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                  ref={inputRef}
                  data-slot="command-input"
                  type="text"
                  role="combobox"
                  aria-expanded="true"
                  aria-autocomplete="list"
                  aria-controls={listId}
                  aria-activedescendant={activeItem ? `${listId}-${activeItem.id}` : undefined}
                  value={query}
                  onCompositionStart={() => {
                    composingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    composingRef.current = false;
                    compositionEndAtRef.current = Date.now();
                  }}
                  onChange={(ev) => {
                    setQuery(ev.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={placeholder ?? messages.searchPlaceholder}
                  aria-label={placeholder || title || messages.searchPlaceholder}
                  className="min-w-0 flex-1 border-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground"
                />
                {query ? (
                  <IconButton size="xs" ariaLabel={messages.clearSearch} onClick={() => setQuery("")}>
                    <X aria-hidden="true" />
                  </IconButton>
                ) : (
                  <kbd className="rounded-[var(--radius-kbd)] border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-micro text-muted-foreground">
                    ESC
                  </kbd>
                )}
              </div>

              {grouped.length === 0 ? (
                <p role="status" className="m-0 py-8 text-center text-sm text-muted-foreground">
                  {emptyText ?? messages.noResults}
                </p>
              ) : null}

              <div
                id={listId}
                role="listbox"
                className={cn(
                  "tb-scroll-thin flex max-h-80 flex-col gap-2 overflow-y-auto p-2",
                  grouped.length === 0 && "hidden",
                )}
              >
                {grouped.map(([groupName, groupItems]) => (
                  <div key={groupName} className="flex flex-col gap-0.5">
                    <div className="tb-group-label px-2.5 py-1">{groupName}</div>
                    {groupItems.map(({ item, flatIdx }) => {
                      const isActive = flatIdx === safeIndex;
                      return (
                        <button
                          key={item.id}
                          ref={(el) => {
                            optionRefs.current.set(item.id, el);
                          }}
                          id={`${listId}-${item.id}`}
                          data-slot="menu-item"
                          type="button"
                          role="option"
                          tabIndex={-1}
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => runItem(item)}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-start text-compact [&_svg]:size-4 [&_svg]:shrink-0",
                            isActive
                              ? "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]"
                              : "text-foreground hover:bg-accent",
                          )}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2.5">
                            {item.icon}
                            <span className="truncate font-medium">{item.label}</span>
                          </span>
                          {item.shortcut ? (
                            <kbd className="shrink-0 rounded-[var(--radius-kbd)] border border-border bg-card px-1.5 py-0.5 font-mono text-micro text-muted-foreground">
                              {item.shortcut}
                            </kbd>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </DialogPrimitive.Content>
          </div>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
