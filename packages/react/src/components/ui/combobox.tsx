import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { shouldIgnoreEnterForIme } from "../../lib/composer.ts";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { Badge } from "./badge.tsx";
import { useFormField } from "./form-field.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx";

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  badge?: string;
  meta?: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  ariaLabel?: string;
  leadingIcon?: ReactNode;
  triggerShape?: "control" | "pill";
  testId?: string;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}

function findNextEnabledIndex(
  list: readonly ComboboxOption[],
  start: number,
  step: 1 | -1,
): number {
  if (list.length === 0) return -1;
  for (let i = 1; i <= list.length; i += 1) {
    const idx = (start + step * i + list.length) % list.length;
    if (!list[idx]?.disabled) return idx;
  }
  return -1;
}

function findFirstEnabledIndex(list: readonly ComboboxOption[]): number {
  return list.findIndex((o) => !o.disabled);
}

export function Combobox({
  value,
  onValueChange,
  options,
  placeholder = "Select option...",
  searchPlaceholder,
  emptyText,
  ariaLabel,
  leadingIcon,
  triggerShape = "control",
  testId,
  id,
  invalid,
  disabled = false,
  className,
}: ComboboxProps) {
  const messages = useTabulaMessages();
  const field = useFormField();
  const resolvedSearchPlaceholder = searchPlaceholder ?? messages.searchPlaceholder;
  const resolvedEmptyText = emptyText ?? messages.noResults;
  const resolvedInvalid = invalid ?? field?.invalid ?? false;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const dialogId = `${listId}-dialog`;
  const optionRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const composingRef = useRef(false);
  const compositionEndAtRef = useRef(0);

  // P1-15: Close popup whenever disabled toggles true
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.description?.toLowerCase().includes(q) ?? false) ||
        (o.group?.toLowerCase().includes(q) ?? false) ||
        o.value.toLowerCase().includes(q),
    );
  }, [options, query]);

  const { grouped, flatList } = useMemo(() => {
    const hasGroups = filtered.some((o) => Boolean(o.group));
    const groups: Array<{ group: string | null; items: Array<{ opt: ComboboxOption; flatIdx: number }> }> = [];
    const flat: ComboboxOption[] = [];
    if (!hasGroups) {
      const items = filtered.map((opt) => {
        const flatIdx = flat.length;
        flat.push(opt);
        return { opt, flatIdx };
      });
      groups.push({ group: null, items });
    } else {
      const map = new Map<string, ComboboxOption[]>();
      for (const item of filtered) {
        const key = item.group ?? "Other";
        const list = map.get(key) ?? [];
        list.push(item);
        map.set(key, list);
      }
      for (const [group, list] of map.entries()) {
        const items = list.map((opt) => {
          const flatIdx = flat.length;
          flat.push(opt);
          return { opt, flatIdx };
        });
        groups.push({ group, items });
      }
    }
    return { grouped: groups, flatList: flat };
  }, [filtered]);

  const safeActiveIndex = useMemo(() => {
    if (flatList.length === 0) return -1;
    if (activeIndex >= 0 && activeIndex < flatList.length && !flatList[activeIndex]?.disabled) {
      return activeIndex;
    }
    return findFirstEnabledIndex(flatList);
  }, [flatList, activeIndex]);

  const activeOption = safeActiveIndex >= 0 ? flatList[safeActiveIndex] : undefined;
  const activeOptionId = activeOption ? `${listId}-opt-${safeActiveIndex}` : undefined;

  useEffect(() => {
    if (!open || !activeOption) return;
    const node = optionRefs.current.get(activeOption.value);
    node?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeOption]);

  const commitOption = (nextVal: string) => {
    if (disabled) return;
    onValueChange(nextVal);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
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
      const next = findNextEnabledIndex(flatList, safeActiveIndex, 1);
      if (next >= 0) setActiveIndex(next);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      const prev = findNextEnabledIndex(flatList, safeActiveIndex < 0 ? 0 : safeActiveIndex, -1);
      if (prev >= 0) setActiveIndex(prev);
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      if (activeOption && !activeOption.disabled) {
        commitOption(activeOption.value);
      }
    }
  };

  const effectiveOpen = disabled ? false : open;
  const visibleTriggerLabel = selectedOption ? selectedOption.label : placeholder;
  const computedTriggerAriaLabel = ariaLabel
    ? visibleTriggerLabel && !ariaLabel.toLowerCase().includes(visibleTriggerLabel.toLowerCase())
      ? `${ariaLabel}: ${visibleTriggerLabel}`
      : ariaLabel
    : undefined;

  return (
    <Popover
      open={effectiveOpen}
      onOpenChange={(next) => {
        if (disabled) {
          setOpen(false);
          return;
        }
        setOpen(next);
        if (!next) {
          setQuery("");
        } else {
          const selectedIdx = flatList.findIndex((o) => o.value === value && !o.disabled);
          setActiveIndex(selectedIdx >= 0 ? selectedIdx : Math.max(0, findFirstEnabledIndex(flatList)));
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id ?? field?.id}
          type="button"
          data-slot="combobox-trigger"
          aria-haspopup="dialog"
          aria-expanded={effectiveOpen}
          aria-controls={effectiveOpen ? dialogId : undefined}
          aria-label={computedTriggerAriaLabel}
          aria-invalid={resolvedInvalid || undefined}
          aria-describedby={field?.describedBy}
          aria-required={field?.required || undefined}
          {...(testId ? { "data-testid": testId } : {})}
          disabled={disabled}
          className={cn(
            "flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 border border-border-field bg-field-bg px-3 text-start text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus:border-border-field-focus aria-[invalid=true]:focus:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
            triggerShape === "pill"
              ? "h-8 w-auto rounded-full border-border bg-[var(--btn-secondary-bg)] px-3.5 text-compact font-medium hover:border-border-strong hover:bg-[var(--btn-secondary-hover)]"
              : "h-9 rounded-[var(--radius-control)]",
            resolvedInvalid && "border-destructive",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {leadingIcon ? (
              <span className="inline-flex shrink-0 text-muted-foreground" aria-hidden="true">
                {leadingIcon}
              </span>
            ) : null}
            <span className={cn("truncate", !selectedOption && "text-muted-foreground")}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={dialogId}
        aria-label={ariaLabel ?? field?.label ?? placeholder}
        align="start"
        className="w-72 p-1.5"
      >
        <div
          data-slot="field-shell"
          className="tb-pill-input-shell flex items-center gap-2 border-b border-border px-2 pb-1.5"
        >
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            data-slot="combobox-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={activeOptionId}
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
            placeholder={resolvedSearchPlaceholder}
            aria-label={resolvedSearchPlaceholder}
            className="h-7 min-w-0 flex-1 border-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground"
          />
        </div>
        {flatList.length === 0 ? (
          <p role="status" className="m-0 px-2.5 py-4 text-center text-xs text-muted-foreground">
            {resolvedEmptyText}
          </p>
        ) : null}
        <div
          id={listId}
          role="listbox"
          className={cn(
            "tb-scroll-thin mt-1 flex max-h-60 flex-col gap-1 overflow-y-auto",
            flatList.length === 0 && "hidden",
          )}
        >
          {grouped.map(({ group, items }) => (
            <div key={group ?? "_ungrouped"} className="flex flex-col gap-0.5">
              {group ? <div className="tb-group-label px-2 py-1">{group}</div> : null}
              {items.map(({ opt, flatIdx }) => {
                const isSelected = opt.value === value;
                const isHighlighted = flatIdx === safeActiveIndex;
                return (
                  <button
                    key={opt.value}
                    ref={(el) => {
                      optionRefs.current.set(opt.value, el);
                    }}
                    id={`${listId}-opt-${flatIdx}`}
                    data-slot="menu-item"
                    data-highlighted={isHighlighted ? "" : undefined}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={isSelected}
                    aria-disabled={opt.disabled || undefined}
                    disabled={opt.disabled}
                    onMouseEnter={() => {
                      if (!opt.disabled) setActiveIndex(flatIdx);
                    }}
                    onClick={() => {
                      if (disabled || opt.disabled) return;
                      commitOption(opt.value);
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-start text-xs transition-colors disabled:pointer-events-none disabled:opacity-45",
                      isHighlighted ? "bg-accent text-accent-foreground" : "text-popover-foreground",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Check
                        className={cn(
                          "size-3.5 shrink-0",
                          isSelected
                            ? isHighlighted
                              ? "text-accent-foreground opacity-100"
                              : "text-foreground opacity-100"
                            : "opacity-0",
                        )}
                        aria-hidden="true"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{opt.label}</span>
                        {opt.description ? (
                          <span className="truncate text-micro text-muted-foreground">{opt.description}</span>
                        ) : null}
                      </span>
                    </span>
                    {opt.badge || opt.meta ? (
                      <span className="flex shrink-0 items-center gap-1">
                        {opt.badge ? <Badge variant="tonal">{opt.badge}</Badge> : null}
                        {opt.meta ? (
                          <span className="font-mono text-micro text-muted-foreground tb-tabular">
                            {opt.meta}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
