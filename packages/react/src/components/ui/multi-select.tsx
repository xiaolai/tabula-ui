import * as React from "react";
import { Check, Plus, X } from "lucide-react";
import { shouldIgnoreEnterForIme } from "../../lib/composer.ts";
import { composeRefs } from "../../lib/compose-refs.ts";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { useFormField } from "./form-field.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "./popover.tsx";

export interface MultiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface MultiSelectProps {
  id?: string;
  options: readonly MultiSelectOption[];
  value?: readonly string[];
  defaultValue?: readonly string[];
  onValueChange?: (values: string[]) => void;
  /** Allow creating ad-hoc tags from typed queries not in `options`. */
  creatable?: boolean;
  onCreateOption?: (newValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  emptyText?: string;
  disabled?: boolean;
  invalid?: boolean;
  maxSelected?: number;
  portalContainer?: HTMLElement | null;
  className?: string;
}

export const MultiSelect = React.forwardRef<HTMLInputElement, MultiSelectProps>(
  (
    {
      id,
      options,
      value,
      defaultValue = [],
      onValueChange,
      creatable = false,
      onCreateOption,
      placeholder,
      ariaLabel,
      emptyText,
      disabled = false,
      invalid,
      maxSelected,
      portalContainer,
      className,
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
    const field = useFormField();
    const listId = React.useId();
    const anchorRef = React.useRef<HTMLDivElement | null>(null);
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const tagRemoveRefs = React.useRef<Map<string, HTMLButtonElement | null>>(new Map());
    const composingRef = React.useRef(false);
    const compositionEndAtRef = React.useRef(0);
    const setRefs = React.useMemo(() => composeRefs(inputRef, ref), [ref]);

    const isControlled = value !== undefined;
    const [uncontrolled, setUncontrolled] = React.useState<string[]>(() => [...defaultValue]);
    const selectedValues = isControlled ? value : uncontrolled;

    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState("");
    const [activeIndex, setActiveIndex] = React.useState(0);
    const optionRefs = React.useRef<Map<number, HTMLButtonElement | null>>(new Map());

    // P1-15: Close popup whenever disabled toggles true
    React.useEffect(() => {
      if (disabled) setOpen(false);
    }, [disabled]);

    const resolvedInvalid = invalid ?? field?.invalid ?? false;

    const optionMap = React.useMemo(() => {
      const m = new Map<string, MultiSelectOption>();
      for (const opt of options) m.set(opt.value, opt);
      return m;
    }, [options]);

    const commit = (next: string[]) => {
      if (!isControlled) setUncontrolled(next);
      onValueChange?.(next);
    };

    const toggleValue = (val: string) => {
      if (disabled) return;
      if (selectedValues.includes(val)) {
        commit(selectedValues.filter((v) => v !== val));
        return;
      }
      if (maxSelected !== undefined && selectedValues.length >= maxSelected) return;
      commit([...selectedValues, val]);
    };

    const removeValue = (val: string, restoreFocus = false) => {
      if (disabled) return;
      const idx = selectedValues.indexOf(val);
      const nextValues = selectedValues.filter((v) => v !== val);
      commit(nextValues);
      // P1-16: Restore focus cleanly to a surviving sibling tag remove button or the combobox input
      if (restoreFocus) {
        const nextFocusVal = nextValues[idx] ?? nextValues[idx - 1];
        if (nextFocusVal) {
          const targetBtn = tagRemoveRefs.current.get(nextFocusVal);
          if (targetBtn) {
            targetBtn.focus();
            return;
          }
        }
        inputRef.current?.focus();
      }
    };

    const trimmedQuery = query.trim();
    const filteredOptions = React.useMemo(() => {
      const q = trimmedQuery.toLowerCase();
      if (!q) return options;
      return options.filter(
        (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
      );
    }, [options, trimmedQuery]);

    const canCreate =
      creatable &&
      trimmedQuery.length > 0 &&
      !options.some((o) => o.value.toLowerCase() === trimmedQuery.toLowerCase()) &&
      !selectedValues.some((v) => v.toLowerCase() === trimmedQuery.toLowerCase()) &&
      (maxSelected === undefined || selectedValues.length < maxSelected);

    const handleCreate = () => {
      if (disabled || !canCreate) return;
      onCreateOption?.(trimmedQuery);
      commit([...selectedValues, trimmedQuery]);
      setQuery("");
      setActiveIndex(0);
    };

    const totalItems = filteredOptions.length + (canCreate ? 1 : 0);

    const isItemDisabled = React.useCallback(
      (idx: number) => idx < filteredOptions.length && Boolean(filteredOptions[idx]?.disabled),
      [filteredOptions],
    );

    const findNextEnabledIndex = React.useCallback(
      (start: number, step: 1 | -1): number => {
        if (totalItems === 0) return -1;
        for (let offset = 1; offset <= totalItems; offset += 1) {
          const candidate = (start + step * offset + totalItems * 2) % totalItems;
          if (!isItemDisabled(candidate)) return candidate;
        }
        return -1;
      },
      [totalItems, isItemDisabled],
    );

    const firstEnabledIndex = React.useMemo(() => {
      for (let idx = 0; idx < totalItems; idx += 1) {
        if (!isItemDisabled(idx)) return idx;
      }
      return -1;
    }, [totalItems, isItemDisabled]);

    const resolvedActiveIndex =
      activeIndex >= 0 && activeIndex < totalItems && !isItemDisabled(activeIndex)
        ? activeIndex
        : firstEnabledIndex;

    const getOptionId = (idx: number) =>
      idx === filteredOptions.length ? `${listId}-create` : `${listId}-opt-${idx}`;

    const activeDescendantId =
      open && resolvedActiveIndex >= 0 ? getOptionId(resolvedActiveIndex) : undefined;

    React.useEffect(() => {
      if (!open || resolvedActiveIndex < 0) return;
      const el = optionRefs.current.get(resolvedActiveIndex);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "nearest" });
      }
    }, [open, resolvedActiveIndex]);

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      // P1-8: Guard Enter/selection against active IME composition & Safari post-compositionend grace window
      if (
        shouldIgnoreEnterForIme({
          isComposing: Boolean(event.nativeEvent.isComposing),
          composing: composingRef.current,
          keyCode: event.keyCode,
          now: Date.now(),
          compositionEndAt: compositionEndAtRef.current,
        })
      ) {
        return;
      }
      if (event.key === "Backspace" && query === "" && selectedValues.length > 0) {
        event.preventDefault();
        removeValue(selectedValues[selectedValues.length - 1]!);
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
        const next = findNextEnabledIndex(resolvedActiveIndex < 0 ? -1 : resolvedActiveIndex, 1);
        if (next >= 0) setActiveIndex(next);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setOpen(true);
        const next = findNextEnabledIndex(
          resolvedActiveIndex < 0 ? totalItems : resolvedActiveIndex,
          -1,
        );
        if (next >= 0) setActiveIndex(next);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (!open) {
          setOpen(true);
          return;
        }
        if (resolvedActiveIndex >= 0 && resolvedActiveIndex < filteredOptions.length) {
          const opt = filteredOptions[resolvedActiveIndex];
          if (opt && !opt.disabled) {
            toggleValue(opt.value);
            setQuery("");
          }
        } else if (canCreate && resolvedActiveIndex === filteredOptions.length) {
          handleCreate();
        }
        return;
      }
      if (event.key === "Escape" && open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };

    const effectiveOpen = disabled ? false : open;

    return (
      <Popover
        open={effectiveOpen}
        onOpenChange={(next) => {
          if (disabled) {
            setOpen(false);
            return;
          }
          setOpen(next);
        }}
      >
        <PopoverAnchor asChild>
          <div
            ref={anchorRef}
            data-slot="multiselect"
            aria-invalid={resolvedInvalid || undefined}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !disabled) {
                event.preventDefault();
                inputRef.current?.focus();
                setOpen(true);
              }
            }}
            className={cn(
              "flex min-h-9 w-full min-w-0 flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-border-field bg-field-bg px-2.5 py-1 text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus-within:border-border-field-focus",
              resolvedInvalid && "border-destructive focus-within:border-destructive",
              disabled && "cursor-not-allowed opacity-50",
              className,
            )}
          >
            {selectedValues.map((val) => {
              const label = optionMap.get(val)?.label ?? val;
              return (
                <span
                  key={val}
                  data-slot="multiselect-tag"
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-[var(--btn-tonal-bg)] ps-2.5 pe-1 py-0.5 text-xs font-medium text-[var(--btn-tonal-fg)]"
                >
                  <span className="truncate">{label}</span>
                  <button
                    ref={(el) => {
                      if (el) tagRemoveRefs.current.set(val, el);
                      else tagRemoveRefs.current.delete(val);
                    }}
                    type="button"
                    data-slot="multiselect-tag-remove"
                    disabled={disabled}
                    aria-label={messages.removeItem(label)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      removeValue(val, true);
                    }}
                    className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-current hover:bg-background/40 disabled:cursor-not-allowed"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </span>
              );
            })}
            {(() => {
              const explicitAriaLabel =
                ariaLabel && ariaLabel.trim().length > 0 ? ariaLabel : undefined;
              const nonEmptyPlaceholder =
                placeholder && placeholder.trim().length > 0 ? placeholder : undefined;
              const resolvedAriaLabelledBy =
                !explicitAriaLabel && field ? field.labelId : undefined;
              const resolvedAriaLabel =
                explicitAriaLabel ?? (!field ? (nonEmptyPlaceholder ?? messages.searchPlaceholder) : undefined);

              return (
                <input
                  ref={setRefs}
                  id={id ?? field?.id}
                  data-slot="input-inner"
                  type="text"
                  role="combobox"
                  aria-expanded={effectiveOpen}
                  aria-autocomplete="list"
                  aria-controls={effectiveOpen ? listId : undefined}
                  aria-activedescendant={effectiveOpen ? activeDescendantId : undefined}
                  aria-label={resolvedAriaLabel}
                  aria-labelledby={resolvedAriaLabelledBy}
                  aria-invalid={resolvedInvalid || undefined}
                  aria-describedby={field?.describedBy}
                  aria-required={field?.required || undefined}
                  disabled={disabled}
                  value={query}
                  placeholder={
                    selectedValues.length === 0 ? (placeholder ?? messages.searchPlaceholder) : ""
                  }
                  onFocus={() => {
                    if (!disabled) setOpen(true);
                  }}
                  onClick={() => {
                    if (!disabled) setOpen(true);
                  }}
                  onCompositionStart={() => {
                    composingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    composingRef.current = false;
                    compositionEndAtRef.current = Date.now();
                  }}
                  onChange={(ev) => {
                    if (disabled) return;
                    setQuery(ev.target.value);
                    setOpen(true);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                  className="h-7 min-w-20 flex-1 border-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                />
              );
            })()}
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          portalContainer={portalContainer}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            // P1-25: Keep popover open when interacting inside the PopoverAnchor input container
            if (anchorRef.current?.contains(event.target as Node)) {
              event.preventDefault();
            }
          }}
          className="w-[max(16rem,var(--radix-popover-trigger-width))] p-1.5"
        >
          <div
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            className="tb-scroll-thin flex max-h-60 flex-col gap-0.5 overflow-y-auto"
          >
            {filteredOptions.map((opt, idx) => {
              const isSelected = selectedValues.includes(opt.value);
              const isHighlighted = idx === resolvedActiveIndex;
              return (
                <button
                  key={opt.value}
                  ref={(el) => {
                    optionRefs.current.set(idx, el);
                  }}
                  id={getOptionId(idx)}
                  type="button"
                  tabIndex={-1}
                  role="option"
                  data-slot="menu-item"
                  data-highlighted={isHighlighted ? "" : undefined}
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  disabled={opt.disabled}
                  onMouseEnter={() => {
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => {
                    if (opt.disabled) return;
                    toggleValue(opt.value);
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-start text-sm transition-colors disabled:pointer-events-none disabled:opacity-45",
                    isHighlighted ? "bg-accent text-accent-foreground" : "text-popover-foreground",
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  <Check
                    className={cn(
                      "size-4 shrink-0",
                      isHighlighted ? "text-accent-foreground" : "text-foreground",
                      isSelected ? "opacity-100" : "opacity-0",
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
            {canCreate ? (
              <button
                ref={(el) => {
                  optionRefs.current.set(filteredOptions.length, el);
                }}
                id={getOptionId(filteredOptions.length)}
                type="button"
                tabIndex={-1}
                role="option"
                data-slot="menu-item"
                data-highlighted={resolvedActiveIndex === filteredOptions.length ? "" : undefined}
                aria-selected={false}
                onMouseEnter={() => setActiveIndex(filteredOptions.length)}
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={handleCreate}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-start text-sm font-medium transition-colors",
                  resolvedActiveIndex === filteredOptions.length
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{messages.createOption(trimmedQuery)}</span>
              </button>
            ) : null}
            {filteredOptions.length === 0 && !canCreate ? (
              <p role="status" className="m-0 px-2.5 py-3 text-center text-xs text-muted-foreground">
                {emptyText ?? messages.noResults}
              </p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    );
  },
);
MultiSelect.displayName = "MultiSelect";
