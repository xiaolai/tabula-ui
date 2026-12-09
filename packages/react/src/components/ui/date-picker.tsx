import * as React from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { useFormField } from "./form-field.tsx";
import { IconButton } from "./icon-button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx";

const FALLBACK_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Fixed UTC Sunday..Saturday reference dates (2024-01-07 is Sunday). */
const REFERENCE_WEEK_DATES = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 7 + i)));

function resolveLocaleWeekStartsOn(locale: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  try {
    const intlLocale = new Intl.Locale(locale) as Intl.Locale & {
      weekInfo?: { firstDay?: number };
      getWeekInfo?: () => { firstDay?: number };
    };
    const info =
      typeof intlLocale.getWeekInfo === "function" ? intlLocale.getWeekInfo() : intlLocale.weekInfo;
    if (info && typeof info.firstDay === "number" && info.firstDay >= 1 && info.firstDay <= 7) {
      return (info.firstDay % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
    }
  } catch {
    // Fall back to language-based heuristic when Intl.Locale weekInfo is unavailable
  }
  const lower = locale.toLowerCase();
  if (/^(en-us|en-ca|ja|ko|he|zh-tw|zh-hk)\b/.test(lower)) return 0;
  if (/^ar\b/.test(lower)) return 6;
  return 1;
}

function getLocalizedWeekdayHeaders(
  locale: string,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6,
): Array<{ key: number; label: string }> {
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat(locale, {
      weekday: "short",
      timeZone: "UTC",
      calendar: "gregory",
    });
  } catch {
    formatter = null;
  }
  const headers: Array<{ key: number; label: string }> = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const dow = (weekStartsOn + offset) % 7;
    const label = formatter ? formatter.format(REFERENCE_WEEK_DATES[dow]!) : FALLBACK_WEEKDAYS[dow]!;
    headers.push({ key: dow, label });
  }
  return headers;
}

function toIsoDate(d: Date): string {
  const y = String(d.getFullYear()).padStart(4, "0");
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const date = new Date(0);
  date.setFullYear(y, m, d);
  date.setHours(0, 0, 0, 0);
  if (date.getFullYear() !== y || date.getMonth() !== m || date.getDate() !== d) return null;
  return date;
}

function clampDateToBounds(candidate: Date, minDate: Date | null, maxDate: Date | null): Date {
  if (minDate && maxDate && isBeforeDay(maxDate, minDate)) return minDate;
  if (minDate && isBeforeDay(candidate, minDate)) return minDate;
  if (maxDate && isAfterDay(candidate, maxDate)) return maxDate;
  return candidate;
}

function isSameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isBeforeDay(a: Date, b: Date): boolean {
  return toIsoDate(a) < toIsoDate(b);
}

function isAfterDay(a: Date, b: Date): boolean {
  return toIsoDate(a) > toIsoDate(b);
}

function buildMonthGrid(
  year: number,
  month: number,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 0,
): Array<Date | null> {
  const firstOfMonth = new Date(year, month, 1);
  const startDow = (firstOfMonth.getDay() - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < startDow; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(new Date(year, month, d));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const SSR_SAFE_FALLBACK_LOCALE = "en-US";

/**
 * Deterministic SSR locale hook (Wave E P1-15):
 * - When explicit `locale` is passed, uses it identically on SSR and client.
 * - When omitted, starts at `"en-US"` on SSR and initial hydration, then upgrades to
 *   `navigator.language` inside `useEffect` after mount to guarantee zero hydration mismatch.
 */
function useResolvedLocale(explicitLocale?: string): string {
  const [clientLocale, setClientLocale] = React.useState<string>(
    explicitLocale ?? SSR_SAFE_FALLBACK_LOCALE,
  );
  React.useEffect(() => {
    if (explicitLocale) {
      setClientLocale(explicitLocale);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.language) {
      setClientLocale(navigator.language);
    }
  }, [explicitLocale]);
  return explicitLocale ?? clientLocale;
}

function formatDisplayDate(date: Date, locale: string = SSR_SAFE_FALLBACK_LOCALE): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      calendar: "gregory",
    }).format(date);
  } catch {
    return toIsoDate(date);
  }
}

function formatFullDateAriaLabel(date: Date, locale: string = SSR_SAFE_FALLBACK_LOCALE): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      calendar: "gregory",
    }).format(date);
  } catch {
    return toIsoDate(date);
  }
}

function formatMonthTitle(year: number, month: number, locale: string = SSR_SAFE_FALLBACK_LOCALE): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "long",
      calendar: "gregory",
    }).format(new Date(year, month, 1));
  } catch {
    return `${year}-${String(month + 1).padStart(2, "0")}`;
  }
}

interface CalendarGridProps {
  viewYear: number;
  viewMonth: number;
  onChangeMonth: (year: number, month: number) => void;
  selectedStart: Date | null;
  selectedEnd?: Date | null;
  minDate?: Date | null;
  maxDate?: Date | null;
  locale?: string;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  onSelectDay: (day: Date) => void;
}

function CalendarGrid({
  viewYear,
  viewMonth,
  onChangeMonth,
  selectedStart,
  selectedEnd = null,
  minDate = null,
  maxDate = null,
  locale = SSR_SAFE_FALLBACK_LOCALE,
  weekStartsOn,
  onSelectDay,
}: CalendarGridProps) {
  const messages = useTabulaMessages();
  const resolvedWeekStartsOn = React.useMemo(
    () => weekStartsOn ?? resolveLocaleWeekStartsOn(locale),
    [weekStartsOn, locale],
  );
  const weekdayHeaders = React.useMemo(
    () => getLocalizedWeekdayHeaders(locale, resolvedWeekStartsOn),
    [locale, resolvedWeekStartsOn],
  );
  const cells = React.useMemo(
    () => buildMonthGrid(viewYear, viewMonth, resolvedWeekStartsOn),
    [viewYear, viewMonth, resolvedWeekStartsOn],
  );
  const weeks = React.useMemo(() => {
    const rows: Array<Array<Date | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [cells]);
  const today = React.useMemo(() => new Date(), []);
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  const dayRefs = React.useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const pendingFocusIsoRef = React.useRef<string | null>(null);

  const isDayDisabled = React.useCallback(
    (day: Date) =>
      Boolean(minDate && isBeforeDay(day, minDate)) ||
      Boolean(maxDate && isAfterDay(day, maxDate)),
    [minDate, maxDate],
  );

  const defaultFocusedIso = React.useMemo(() => {
    if (
      selectedStart &&
      selectedStart.getFullYear() === viewYear &&
      selectedStart.getMonth() === viewMonth &&
      !isDayDisabled(selectedStart)
    ) {
      return toIsoDate(selectedStart);
    }
    if (
      today.getFullYear() === viewYear &&
      today.getMonth() === viewMonth &&
      !isDayDisabled(today)
    ) {
      return toIsoDate(today);
    }
    const firstEnabled = cells.find((d) => d !== null && !isDayDisabled(d));
    return firstEnabled ? toIsoDate(firstEnabled) : `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-01`;
  }, [selectedStart, today, viewYear, viewMonth, cells, isDayDisabled]);

  const [focusedIso, setFocusedIso] = React.useState<string>(defaultFocusedIso);

  React.useEffect(() => {
    if (pendingFocusIsoRef.current) {
      const targetIso = pendingFocusIsoRef.current;
      pendingFocusIsoRef.current = null;
      setFocusedIso(targetIso);
      dayRefs.current.get(targetIso)?.focus();
      return;
    }
    // Keep focusedIso inside the currently displayed month
    const inCurrentMonth = cells.some((d) => d && toIsoDate(d) === focusedIso && !isDayDisabled(d));
    if (!inCurrentMonth) {
      setFocusedIso(defaultFocusedIso);
    }
  }, [viewYear, viewMonth, cells, defaultFocusedIso, focusedIso, isDayDisabled]);

  const canStepPrev =
    !minDate ||
    viewYear > minDate.getFullYear() ||
    (viewYear === minDate.getFullYear() && viewMonth > minDate.getMonth());
  const canStepNext =
    !maxDate ||
    viewYear < maxDate.getFullYear() ||
    (viewYear === maxDate.getFullYear() && viewMonth < maxDate.getMonth());

  const stepMonth = (delta: number) => {
    if (delta < 0 && !canStepPrev) return;
    if (delta > 0 && !canStepNext) return;
    const next = new Date(viewYear, viewMonth + delta, 1);
    onChangeMonth(next.getFullYear(), next.getMonth());
  };

  const focusDate = (target: Date) => {
    let clamped = target;
    if (minDate && isBeforeDay(clamped, minDate)) clamped = minDate;
    if (maxDate && isAfterDay(clamped, maxDate)) clamped = maxDate;
    const iso = toIsoDate(clamped);
    if (clamped.getFullYear() !== viewYear || clamped.getMonth() !== viewMonth) {
      pendingFocusIsoRef.current = iso;
      onChangeMonth(clamped.getFullYear(), clamped.getMonth());
    } else {
      setFocusedIso(iso);
      dayRefs.current.get(iso)?.focus();
    }
  };

  const handleDayKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, day: Date) => {
    const isRtl =
      gridRef.current !== null &&
      typeof getComputedStyle === "function" &&
      getComputedStyle(gridRef.current).direction === "rtl";
    const hDelta = isRtl ? -1 : 1;

    switch (event.key) {
      case "ArrowRight":
        event.preventDefault();
        focusDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() + hDelta));
        break;
      case "ArrowLeft":
        event.preventDefault();
        focusDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() - hDelta));
        break;
      case "ArrowDown":
        event.preventDefault();
        focusDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7));
        break;
      case "ArrowUp":
        event.preventDefault();
        focusDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 7));
        break;
      case "Home": {
        event.preventDefault();
        const offsetFromWeekStart = (day.getDay() - resolvedWeekStartsOn + 7) % 7;
        focusDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() - offsetFromWeekStart));
        break;
      }
      case "End": {
        event.preventDefault();
        const offsetToWeekEnd = 6 - ((day.getDay() - resolvedWeekStartsOn + 7) % 7);
        focusDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() + offsetToWeekEnd));
        break;
      }
      case "PageDown": {
        event.preventDefault();
        const deltaMonths = event.shiftKey ? 12 : 1;
        const targetMonthLastDay = new Date(
          day.getFullYear(),
          day.getMonth() + deltaMonths + 1,
          0,
        ).getDate();
        focusDate(
          new Date(
            day.getFullYear(),
            day.getMonth() + deltaMonths,
            Math.min(day.getDate(), targetMonthLastDay),
          ),
        );
        break;
      }
      case "PageUp": {
        event.preventDefault();
        const deltaMonths = event.shiftKey ? -12 : -1;
        const targetMonthLastDay = new Date(
          day.getFullYear(),
          day.getMonth() + deltaMonths + 1,
          0,
        ).getDate();
        focusDate(
          new Date(
            day.getFullYear(),
            day.getMonth() + deltaMonths,
            Math.min(day.getDate(), targetMonthLastDay),
          ),
        );
        break;
      }
      default:
        break;
    }
  };

  return (
    <div data-slot="calendar" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <IconButton
          size="sm"
          ariaLabel={messages.previousMonth}
          disabled={!canStepPrev}
          onClick={() => stepMonth(-1)}
        >
          <ChevronLeft className="rtl:rotate-180" aria-hidden="true" />
        </IconButton>
        <span className="text-sm font-medium text-foreground tb-tabular">
          {formatMonthTitle(viewYear, viewMonth, locale)}
        </span>
        <IconButton
          size="sm"
          ariaLabel={messages.nextMonth}
          disabled={!canStepNext}
          onClick={() => stepMonth(1)}
        >
          <ChevronRight className="rtl:rotate-180" aria-hidden="true" />
        </IconButton>
      </div>

      <div
        ref={gridRef}
        role="grid"
        aria-label={formatMonthTitle(viewYear, viewMonth, locale)}
        className="flex flex-col gap-1"
      >
        <div role="row" className="tb-calendar-grid-row grid grid-cols-7 gap-1">
          {weekdayHeaders.map((day) => (
            <div
              key={day.key}
              role="columnheader"
              className="flex h-7 items-center justify-center text-micro font-medium text-muted-foreground"
            >
              {day.label}
            </div>
          ))}
        </div>
        {weeks.map((week, wIdx) => (
          <div key={`week-${wIdx}`} role="row" className="tb-calendar-grid-row grid grid-cols-7 gap-1">
            {week.map((day, dIdx) => {
              if (!day) {
                return (
                  <div
                    key={`empty-${wIdx}-${dIdx}`}
                    role="gridcell"
                    aria-disabled="true"
                  />
                );
              }
              const iso = toIsoDate(day);
              const isDisabled = isDayDisabled(day);
              const isStart = isSameDay(day, selectedStart);
              const isEnd = isSameDay(day, selectedEnd);
              const isSelected = isStart || isEnd;
              const isInRange =
                Boolean(selectedStart && selectedEnd) &&
                isAfterDay(day, selectedStart!) &&
                isBeforeDay(day, selectedEnd!);
              const isToday = isSameDay(day, today);
              const isTabStop = !isDisabled && iso === focusedIso;
              const baseAriaLabel = formatFullDateAriaLabel(day, locale);
              const dayAriaLabel =
                isStart && selectedEnd
                  ? `${baseAriaLabel}, range start`
                  : isEnd && selectedStart
                    ? `${baseAriaLabel}, range end`
                    : isInRange
                      ? `${baseAriaLabel}, in selected range`
                      : baseAriaLabel;

              return (
                <div
                  key={iso}
                  role="gridcell"
                  aria-selected={isSelected || isInRange}
                  data-in-range={isInRange ? "true" : undefined}
                  className="flex items-center justify-center"
                >
                  <button
                    ref={(el) => {
                      dayRefs.current.set(iso, el);
                    }}
                    type="button"
                    data-slot="calendar-day"
                    data-date={iso}
                    data-selected={isSelected ? "true" : undefined}
                    data-in-range={isInRange ? "true" : undefined}
                    disabled={isDisabled}
                    tabIndex={isTabStop ? 0 : -1}
                    aria-label={dayAriaLabel}
                    aria-current={isToday ? "date" : undefined}
                    onFocus={() => setFocusedIso(iso)}
                    onKeyDown={(ev) => handleDayKeyDown(ev, day)}
                    onClick={() => onSelectDay(day)}
                    className={cn(
                      "tb-motion-interactive flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs font-medium tb-tabular disabled:cursor-not-allowed disabled:opacity-35",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : isInRange
                          ? "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)]"
                          : "text-foreground hover:bg-accent",
                      isToday && !isSelected && "border border-primary/50",
                    )}
                  >
                    {day.getDate()}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface DatePickerProps {
  id?: string;
  /** ISO date string (`YYYY-MM-DD`) or null. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  locale?: string;
  /** First day of week (`0` = Sunday .. `6` = Saturday). Defaults to locale convention. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  portalContainer?: HTMLElement | null;
  className?: string;
}

export const DatePicker = React.forwardRef<HTMLButtonElement, DatePickerProps>(
  (
    {
      id,
      value,
      defaultValue = null,
      onValueChange,
      min,
      max,
      placeholder,
      locale,
      weekStartsOn,
      clearable = true,
      disabled = false,
      invalid,
      portalContainer,
      className,
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
    const field = useFormField();
    const resolvedLocale = useResolvedLocale(locale);
    const isControlled = value !== undefined;
    const [uncontrolled, setUncontrolled] = React.useState<string | null>(defaultValue);
    const activeIso = isControlled ? value : uncontrolled;
    const selectedDate = React.useMemo(() => parseIsoDate(activeIso), [activeIso]);
    const minDate = React.useMemo(() => parseIsoDate(min), [min]);
    const maxDate = React.useMemo(() => parseIsoDate(max), [max]);

    const initialFocus = clampDateToBounds(selectedDate ?? new Date(), minDate, maxDate);
    const [open, setOpen] = React.useState(false);
    const [viewYear, setViewYear] = React.useState(initialFocus.getFullYear());
    const [viewMonth, setViewMonth] = React.useState(initialFocus.getMonth());
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    const setTriggerRefs = React.useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof ref === "function") {
          const cleanup: unknown = ref(node);
          if (typeof cleanup === "function") {
            return () => {
              triggerRef.current = null;
              (cleanup as () => void)();
            };
          }
          return;
        }
        if (ref) ref.current = node;
      },
      [ref],
    );

    // P1-15: Close popup whenever disabled toggles true
    React.useEffect(() => {
      if (disabled) setOpen(false);
    }, [disabled]);

    const resolvedInvalid = invalid ?? field?.invalid ?? false;

    const updateValue = (next: string | null) => {
      if (disabled) return;
      if (!isControlled) setUncontrolled(next);
      onValueChange?.(next);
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
          if (next) {
            const anchor = clampDateToBounds(selectedDate ?? new Date(), minDate, maxDate);
            setViewYear(anchor.getFullYear());
            setViewMonth(anchor.getMonth());
          }
        }}
      >
        <div className={cn("flex w-full min-w-0 items-center gap-1.5", className)}>
          <PopoverTrigger asChild>
            <button
              ref={setTriggerRefs}
              id={id ?? field?.id}
              type="button"
              data-slot="date-trigger"
              disabled={disabled}
              aria-expanded={effectiveOpen}
              aria-invalid={resolvedInvalid || undefined}
              aria-describedby={field?.describedBy}
              aria-required={field?.required || undefined}
              className={cn(
                "flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-field bg-field-bg px-3 text-start text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus:border-border-field-focus aria-[invalid=true]:focus:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
                resolvedInvalid && "border-destructive",
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className={cn("truncate", !selectedDate && "text-muted-foreground")}>
                  {selectedDate
                    ? formatDisplayDate(selectedDate, resolvedLocale)
                    : (placeholder ?? messages.selectDate)}
                </span>
              </span>
            </button>
          </PopoverTrigger>
          {clearable && selectedDate && !disabled ? (
            <IconButton
              size="sm"
              ariaLabel={messages.clearDate}
              className="shrink-0"
              onClick={(ev) => {
                ev.stopPropagation();
                updateValue(null);
                // P1-16: Restore focus to trigger when clear button unmounts
                triggerRef.current?.focus();
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
        <PopoverContent
          align="start"
          portalContainer={portalContainer}
          aria-label={placeholder ?? messages.selectDate}
          className="tb-calendar-popover w-fit min-w-[18rem] max-w-[100vw] p-3"
        >
          <CalendarGrid
            viewYear={viewYear}
            viewMonth={viewMonth}
            onChangeMonth={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
            selectedStart={selectedDate}
            minDate={minDate}
            maxDate={maxDate}
            locale={resolvedLocale}
            weekStartsOn={weekStartsOn}
            onSelectDay={(day) => {
              updateValue(toIsoDate(day));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    );
  },
);
DatePicker.displayName = "DatePicker";

export interface DateRangeValue {
  start: string | null;
  end: string | null;
}

export interface DateRangePickerProps {
  id?: string;
  value?: DateRangeValue;
  defaultValue?: DateRangeValue;
  onValueChange?: (range: DateRangeValue) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  locale?: string;
  /** First day of week (`0` = Sunday .. `6` = Saturday). Defaults to locale convention. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  portalContainer?: HTMLElement | null;
  className?: string;
}

export const DateRangePicker = React.forwardRef<HTMLButtonElement, DateRangePickerProps>(
  (
    {
      id,
      value,
      defaultValue = { start: null, end: null },
      onValueChange,
      min,
      max,
      placeholder,
      locale,
      weekStartsOn,
      clearable = true,
      disabled = false,
      invalid,
      portalContainer,
      className,
    },
    ref,
  ) => {
    const messages = useTabulaMessages();
    const field = useFormField();
    const resolvedLocale = useResolvedLocale(locale);
    const isControlled = value !== undefined;
    const [uncontrolled, setUncontrolled] = React.useState<DateRangeValue>(defaultValue);
    const active = isControlled ? value : uncontrolled;

    const startDate = React.useMemo(() => parseIsoDate(active.start), [active.start]);
    const endDate = React.useMemo(() => parseIsoDate(active.end), [active.end]);
    const minDate = React.useMemo(() => parseIsoDate(min), [min]);
    const maxDate = React.useMemo(() => parseIsoDate(max), [max]);

    const initialFocus = clampDateToBounds(startDate ?? new Date(), minDate, maxDate);
    const [open, setOpen] = React.useState(false);
    const [viewYear, setViewYear] = React.useState(initialFocus.getFullYear());
    const [viewMonth, setViewMonth] = React.useState(initialFocus.getMonth());
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    const setTriggerRefs = React.useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof ref === "function") {
          const cleanup: unknown = ref(node);
          if (typeof cleanup === "function") {
            return () => {
              triggerRef.current = null;
              (cleanup as () => void)();
            };
          }
          return;
        }
        if (ref) ref.current = node;
      },
      [ref],
    );
    const resolvedInvalid = invalid ?? field?.invalid ?? false;

    // P1-15: Close popup whenever disabled toggles true
    React.useEffect(() => {
      if (disabled) setOpen(false);
    }, [disabled]);

    const updateRange = (next: DateRangeValue) => {
      if (disabled) return;
      if (!isControlled) setUncontrolled(next);
      onValueChange?.(next);
    };

    const isDateOutOfBounds = (d: Date): boolean =>
      Boolean((minDate && isBeforeDay(d, minDate)) || (maxDate && isAfterDay(d, maxDate)));

    const handleSelectDay = (day: Date) => {
      if (disabled || isDateOutOfBounds(day)) return;
      const iso = toIsoDate(day);
      // Wave F: Revalidate pending start against updated min/max so out-of-bounds start dates are never emitted
      if (!startDate || (startDate && endDate) || isDateOutOfBounds(startDate)) {
        updateRange({ start: iso, end: null });
        return;
      }
      if (isBeforeDay(day, startDate)) {
        updateRange({ start: iso, end: toIsoDate(startDate) });
      } else {
        updateRange({ start: toIsoDate(startDate), end: iso });
      }
      setOpen(false);
    };

    const labelText =
      startDate && endDate
        ? `${formatDisplayDate(startDate, resolvedLocale)} – ${formatDisplayDate(endDate, resolvedLocale)}`
        : startDate
          ? `${formatDisplayDate(startDate, resolvedLocale)} – …`
          : (placeholder ?? messages.selectDateRange);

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
          if (next) {
            const anchor = clampDateToBounds(startDate ?? new Date(), minDate, maxDate);
            setViewYear(anchor.getFullYear());
            setViewMonth(anchor.getMonth());
          }
        }}
      >
        <div className={cn("flex w-full min-w-0 items-center gap-1.5", className)}>
          <PopoverTrigger asChild>
            <button
              ref={setTriggerRefs}
              id={id ?? field?.id}
              type="button"
              data-slot="date-trigger"
              disabled={disabled}
              aria-expanded={effectiveOpen}
              aria-invalid={resolvedInvalid || undefined}
              aria-describedby={field?.describedBy}
              aria-required={field?.required || undefined}
              className={cn(
                "flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-field bg-field-bg px-3 text-start text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-field-hover focus:border-border-field-focus aria-[invalid=true]:focus:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
                resolvedInvalid && "border-destructive",
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className={cn("truncate", !startDate && "text-muted-foreground")}>
                  {labelText}
                </span>
              </span>
            </button>
          </PopoverTrigger>
          {clearable && (startDate || endDate) && !disabled ? (
            <IconButton
              size="sm"
              ariaLabel={messages.clearDate}
              className="shrink-0"
              onClick={(ev) => {
                ev.stopPropagation();
                updateRange({ start: null, end: null });
                // P1-16: Restore focus to trigger when clear button unmounts
                triggerRef.current?.focus();
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
        <PopoverContent
          align="start"
          portalContainer={portalContainer}
          aria-label={placeholder ?? messages.selectDateRange}
          className="tb-calendar-popover w-fit min-w-[18rem] max-w-[100vw] p-3"
        >
          <CalendarGrid
            viewYear={viewYear}
            viewMonth={viewMonth}
            onChangeMonth={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
            selectedStart={startDate}
            selectedEnd={endDate}
            minDate={minDate}
            maxDate={maxDate}
            locale={resolvedLocale}
            weekStartsOn={weekStartsOn}
            onSelectDay={handleSelectDay}
          />
        </PopoverContent>
      </Popover>
    );
  },
);
DateRangePicker.displayName = "DateRangePicker";
