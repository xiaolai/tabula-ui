import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "../../lib/utils.ts";

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode;
    icon?: React.ComponentType;
    color?: string;
  }
>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

export function useChart(): { config: ChartConfig } {
  const ctx = React.useContext(ChartContext);
  if (!ctx) {
    return { config: {} };
  }
  return ctx;
}

export interface ChartContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  config: ChartConfig;
  children: React.ReactElement;
}

const SAFE_CHART_KEY_RE = /^[A-Za-z0-9_-]+$/;
const SAFE_CHART_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SAFE_CHART_RGB_RE =
  /^rgba?\(\s*\d{1,3}(?:\.\d+)?%?(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%?(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%?(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}(?:\.\d+)?%))?\s*\)$/i;
const SAFE_CHART_HSL_RE =
  /^hsla?\(\s*-?\d+(?:\.\d+)?(?:deg|rad|grad|turn)?(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%(?:\s*,\s*|\s+)\d{1,3}(?:\.\d+)?%(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}(?:\.\d+)?%))?\s*\)$/i;
const SAFE_CHART_OKLCH_RE =
  /^oklch\(\s*(?:0|1|0?\.\d+|\d{1,3}(?:\.\d+)?%)\s+(?:0|0?\.\d+|\d+(?:\.\d+)?)\s+-?\d+(?:\.\d+)?(?:deg|rad|grad|turn)?(?:\s*\/\s*(?:0|1|0?\.\d+|\d{1,3}(?:\.\d+)?%))?\s*\)$/i;
const SAFE_CHART_VAR_RE = /^var\(--[a-zA-Z0-9-]+\)$/;

export function isSafeChartKey(key: string): boolean {
  return SAFE_CHART_KEY_RE.test(key);
}

export function isSafeChartColor(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 96) return false;
  if (/[;{}<>\\"'`\u0000-\u001f\u007f]/.test(trimmed)) return false;
  return (
    SAFE_CHART_HEX_RE.test(trimmed) ||
    SAFE_CHART_RGB_RE.test(trimmed) ||
    SAFE_CHART_HSL_RE.test(trimmed) ||
    SAFE_CHART_OKLCH_RE.test(trimmed) ||
    SAFE_CHART_VAR_RE.test(trimmed)
  );
}

export function sanitizeChartColor(raw: unknown, fallback = "var(--chart-1)"): string {
  return isSafeChartColor(raw) ? raw.trim() : fallback;
}

export const ChartContainer = React.forwardRef<HTMLDivElement, ChartContainerProps>(
  ({ id, className, children, config, style, ...props }, ref) => {
    const uniqueId = React.useId().replace(/:/g, "");
    const safeIdSuffix = id ? id.replace(/[^A-Za-z0-9_-]/g, "") : "";
    const chartId = `chart-${safeIdSuffix || uniqueId}`;

    const cssVars: Record<string, string> = {};
    for (const [key, item] of Object.entries(config)) {
      if (isSafeChartKey(key) && isSafeChartColor(item?.color)) {
        cssVars[`--color-${key}`] = item.color.trim();
      }
    }

    return (
      <ChartContext.Provider value={{ config }}>
        <div
          ref={ref}
          id={id}
          data-slot="chart"
          data-chart={chartId}
          style={{ ...(cssVars as React.CSSProperties), ...style }}
          className={cn(
            "flex aspect-video w-full min-w-0 justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border [&_.recharts-polar-angle-axis-tick_text]:fill-muted-foreground [&_.recharts-polar-grid_[stroke]]:stroke-border [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/50 [&_.recharts-reference-line]:stroke-border [&_.recharts-tooltip-cursor]:stroke-border-strong",
            className,
          )}
          {...props}
        >
          <RechartsPrimitive.ResponsiveContainer width="100%" height="100%">
            {children}
          </RechartsPrimitive.ResponsiveContainer>
        </div>
      </ChartContext.Provider>
    );
  },
);
ChartContainer.displayName = "ChartContainer";

export const ChartTooltip = RechartsPrimitive.Tooltip;

export interface ChartTooltipPayloadItem {
  name?: string | number;
  dataKey?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

export interface ChartTooltipContentProps {
  active?: boolean;
  payload?: readonly ChartTooltipPayloadItem[];
  label?: string | number;
  hideLabel?: boolean;
  indicator?: "dot" | "line";
  valueFormatter?: (value: number | string) => string;
  className?: string;
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  hideLabel = false,
  indicator = "dot",
  valueFormatter,
  className,
}: ChartTooltipContentProps) {
  const { config } = useChart();
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      data-slot="chart-tooltip-content"
      className={cn(
        "grid min-w-36 gap-1.5 rounded-[var(--radius-control)] border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-[var(--shadow-popover)]",
        className,
      )}
    >
      {!hideLabel && label !== undefined ? (
        <div className="font-medium text-foreground">{String(label)}</div>
      ) : null}
      <div className="grid gap-1">
        {payload.map((entry, idx) => {
          const key = String(entry.dataKey ?? entry.name ?? idx);
          const itemConfig = config[key];
          const color = sanitizeChartColor(
            entry.color,
            sanitizeChartColor(itemConfig?.color, "var(--chart-1)"),
          );
          const displayLabel = itemConfig?.label ?? entry.name ?? key;
          const displayValue =
            entry.value !== undefined
              ? valueFormatter
                ? valueFormatter(entry.value)
                : typeof entry.value === "number"
                  ? entry.value.toLocaleString()
                  : String(entry.value)
              : "—";

          return (
            <div key={`${key}-${idx}`} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={cn(
                    "shrink-0",
                    indicator === "dot" ? "size-2 rounded-full" : "h-2.5 w-1 rounded-full",
                  )}
                  style={{ backgroundColor: color }}
                />
                <span>{displayLabel}</span>
              </span>
              <span className="font-mono font-medium text-foreground tb-tabular">{displayValue}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const ChartLegend = RechartsPrimitive.Legend;

export interface ChartLegendPayloadItem {
  value?: string;
  dataKey?: string | number;
  color?: string;
}

export function ChartLegendContent({
  payload,
  className,
}: {
  payload?: readonly ChartLegendPayloadItem[];
  className?: string;
}) {
  const { config } = useChart();
  if (!payload || payload.length === 0) return null;

  return (
    <div data-slot="chart-legend-content" className={cn("flex flex-wrap items-center justify-center gap-4 pt-2 text-xs", className)}>
      {payload.map((entry, idx) => {
        const key = String(entry.dataKey ?? entry.value ?? idx);
        const itemConfig = config[key];
        const color = sanitizeChartColor(
          entry.color,
          sanitizeChartColor(itemConfig?.color, "var(--chart-1)"),
        );
        return (
          <span key={`${key}-${idx}`} className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span>{itemConfig?.label ?? entry.value ?? key}</span>
          </span>
        );
      })}
    </div>
  );
}
