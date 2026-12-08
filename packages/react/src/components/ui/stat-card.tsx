import { useId, type ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { Badge } from "./badge.tsx";

export interface StatCardProps {
  label: string;
  value: string | number;
  locale?: string;
  delta?: string;
  deltaTone?: "ok" | "warn" | "destructive" | "secondary";
  icon?: ReactNode;
  sparkline?: readonly number[];
  sparklineColor?: string;
  className?: string;
}

function formatStatNumber(value: number, locale: string): string {
  try {
    return value.toLocaleString(locale);
  } catch {
    return value.toLocaleString("en-US");
  }
}

function buildSparklineGeometry(values: readonly number[]): { line: string; area: string } {
  const w = 96;
  const h = 40;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const stepX = (w - pad * 2) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => {
    const x = pad + i * stepX;
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = pts.join(" ");
  const lastX = (pad + (values.length - 1) * stepX).toFixed(1);
  const area = `${pad.toFixed(1)},${(h - pad).toFixed(1)} ${line} ${lastX},${(h - pad).toFixed(1)}`;
  return { line, area };
}

export function StatCard({
  label,
  value,
  locale = "en-US",
  delta,
  deltaTone = "ok",
  icon,
  sparkline,
  sparklineColor = "var(--chart-1)",
  className,
}: StatCardProps) {
  const gradId = `tb-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const geom = sparkline && sparkline.length >= 2 ? buildSparklineGeometry(sparkline) : null;

  return (
    <div
      data-slot="stat-card"
      className={cn(
        "flex min-w-0 flex-col justify-between gap-2 rounded-[var(--radius-surface)] border border-border bg-card p-4 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-muted-foreground">{label}</span>
        {icon ? (
          <span className="text-muted-foreground [&_svg]:size-4" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-mono text-2xl font-semibold tracking-[var(--tracking-tight)] text-foreground tb-tabular">
            {typeof value === "number" ? formatStatNumber(value, locale) : value}
          </span>
          {delta ? (
            <div>
              <Badge variant={deltaTone} className="font-mono text-micro tb-tabular">
                {delta}
              </Badge>
            </div>
          ) : null}
        </div>

        {geom ? (
          <div className="h-10 w-24 shrink-0" aria-hidden="true">
            <svg viewBox="0 0 96 40" className="size-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={sparklineColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={sparklineColor} stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <polygon points={geom.area} fill={`url(#${gradId})`} />
              <polyline
                points={geom.line}
                fill="none"
                stroke={sparklineColor}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function KpiRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div data-slot="kpi-row" className={cn("tb-stats-grid", className)}>{children}</div>;
}
