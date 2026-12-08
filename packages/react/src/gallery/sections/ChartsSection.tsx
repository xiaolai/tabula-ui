import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  XAxis,
  YAxis,
} from "recharts";
import { MermaidDiagram } from "../../components/MermaidDiagram.tsx";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "../../components/ui/chart.tsx";
import { ComponentSpec } from "../Specimen.tsx";

const DAILY_TOKEN_DATA = [
  { day: "Mon", tokens: 185, cached: 72 },
  { day: "Tue", tokens: 242, cached: 110 },
  { day: "Wed", tokens: 218, cached: 95 },
  { day: "Thu", tokens: 310, cached: 148 },
  { day: "Fri", tokens: 294, cached: 132 },
  { day: "Sat", tokens: 356, cached: 184 },
  { day: "Sun", tokens: 412, cached: 220 },
];

const LATENCY_DATA = [
  { hour: "00h", userApp: 142, operator: 118 },
  { hour: "04h", userApp: 128, operator: 109 },
  { hour: "08h", userApp: 196, operator: 154 },
  { hour: "12h", userApp: 224, operator: 171 },
  { hour: "16h", userApp: 205, operator: 162 },
  { hour: "20h", userApp: 174, operator: 138 },
];

const AGENT_TASKS_DATA = [
  { agent: "Maya", completed: 48, steered: 11 },
  { agent: "Devon", completed: 34, steered: 7 },
  { agent: "Sora", completed: 62, steered: 9 },
  { agent: "Elena", completed: 29, steered: 4 },
];

const MODEL_MIX_DATA = [
  { name: "Pro", value: 54, color: "var(--chart-1)" },
  { name: "Flash", value: 26, color: "var(--chart-2)" },
  { name: "Reasoning", value: 14, color: "var(--chart-3)" },
  { name: "Local", value: 6, color: "var(--chart-4)" },
];

const CAPABILITY_RADAR_DATA = [
  { metric: "Code", current: 94, baseline: 72 },
  { metric: "Speed", current: 88, baseline: 80 },
  { metric: "Recall", current: 91, baseline: 68 },
  { metric: "Tools", current: 96, baseline: 75 },
  { metric: "Safety", current: 98, baseline: 86 },
  { metric: "UX", current: 93, baseline: 70 },
];

const SLA_RADIAL_DATA = [
  { name: "Uptime SLA", value: 94, fill: "var(--chart-1)" },
  { name: "Cache Hit", value: 78, fill: "var(--chart-2)" },
  { name: "Quota Used", value: 62, fill: "var(--chart-3)" },
];

const AREA_CONFIG: ChartConfig = {
  tokens: { label: "Total (k)", color: "var(--chart-1)" },
  cached: { label: "Cached (k)", color: "var(--chart-2)" },
};

const LINE_CONFIG: ChartConfig = {
  userApp: { label: "User App (ms)", color: "var(--chart-1)" },
  operator: { label: "Operator API (ms)", color: "var(--chart-3)" },
};

const BAR_CONFIG: ChartConfig = {
  completed: { label: "Completed", color: "var(--chart-1)" },
  steered: { label: "Steered", color: "var(--chart-5)" },
};

const DONUT_CONFIG: ChartConfig = {
  Pro: { label: "Pro", color: "var(--chart-1)" },
  Flash: { label: "Flash", color: "var(--chart-2)" },
  Reasoning: { label: "Reasoning", color: "var(--chart-3)" },
  Local: { label: "Local", color: "var(--chart-4)" },
};

const RADAR_CONFIG: ChartConfig = {
  current: { label: "v0.1.39", color: "var(--chart-1)" },
  baseline: { label: "Baseline", color: "var(--chart-4)" },
};

const RADIAL_CONFIG: ChartConfig = {
  "Uptime SLA": { label: "Uptime SLA", color: "var(--chart-1)" },
  "Cache Hit": { label: "Cache Hit", color: "var(--chart-2)" },
  "Quota Used": { label: "Quota Used", color: "var(--chart-3)" },
};

const ARCHITECTURE_FLOWCHART = `flowchart TD
  Client[Browser App] -->|POST /v1/agent/tasks| API[Gateway API]
  API -->|Queue & Wake| Agent[Agent Runtime]
  Agent -->|Tool Approval| Gate{Human Review}
  Gate -->|Allow / Deny| Agent
  Agent -->|WS StreamFrame| Client`;

const SKETCH_WORKFLOW = `flowchart TD
  Prompt[User Prompt] --> Orchestrator[Planner Agent]
  Orchestrator --> Plan[Plan & Tools]
  Plan --> Review{Needs Input?}
  Review -->|Yes| Card[Question / Approval Card]
  Review -->|No| Stream[Streamed Reply]
  Card --> Stream`;

export interface ChartsSectionProps {
  showItem?: (name: string, keywords: string) => boolean;
}

const SHOW_ALL = () => true;

export function ChartsSection({ showItem = SHOW_ALL }: ChartsSectionProps = {}) {
  const showCharts = showItem(
    "Charts & Visualization (Recharts)",
    "charts recharts area line bar donut pie radar radial ring sparkline visualization telemetry",
  );
  const showMermaid = showItem(
    "MermaidDiagram Clean & Pencil Sketch",
    "mermaid handdrawn pencil sketch rough patrick hand flowchart diagram",
  );
  if (!showCharts && !showMermaid) return null;

  return (
    <div id="cat-charts" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Charts &amp; Diagrams
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          Recharts visualizations powered by --chart-1..--chart-5 CSS tokens alongside Clean &amp; Graphite Pencil-Sketch Mermaid diagrams.
        </p>
      </div>

      {showMermaid ? (
        <ComponentSpec
          id="spec-mermaid"
          title="MermaidDiagram — Clean vs Graphite Pencil Sketch"
          status="Upgraded"
          description="Toggle between crisp Geist technical diagrams and authentic matte graphite pencil-scratch sketches (self-hosted Patrick Hand font, diagonal pencil-hatch fills, SVG turbulence displacement filter on strokes only)."
          importSnippet='import { MermaidDiagram } from "@tabula-ui/react/mermaid";'
        >
          <div className="grid gap-4 xl:grid-cols-2">
            <MermaidDiagram source={ARCHITECTURE_FLOWCHART} look="classic" title="Architecture Flow" />
            <MermaidDiagram source={SKETCH_WORKFLOW} look="handDrawn" title="Agent Sketch" />
          </div>
        </ComponentSpec>
      ) : null}

      {showCharts ? (
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Area Chart */}
        <ComponentSpec
          id="spec-chart-area"
          title="Area Chart — Daily Token Volume"
          status="New"
          description="Smooth gradient area fill comparing total vs cached token throughput."
          importSnippet='import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@tabula-ui/react/charts";'
        >
          <ChartContainer config={AREA_CONFIG} className="h-60 aspect-auto">
            <AreaChart data={DAILY_TOKEN_DATA} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="lgAreaTokens" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="lgAreaCached" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.24} />
                  <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)" }} />
              <ChartTooltip content={<ChartTooltipContent valueFormatter={(v) => `${v}k`} />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area
                type="monotone"
                dataKey="tokens"
                stroke="var(--chart-1)"
                strokeWidth={2}
                fill="url(#lgAreaTokens)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="cached"
                stroke="var(--chart-2)"
                strokeWidth={2}
                fill="url(#lgAreaCached)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        </ComponentSpec>

        {/* 2. Multi-Line Chart */}
        <ComponentSpec
          id="spec-chart-line"
          title="Multi-Line Chart — Stream Latency"
          status="New"
          description="Clean comparison series with hairline grid and interactive hover tooltip."
          importSnippet='import { ChartContainer, ChartTooltip, ChartLegend } from "@tabula-ui/react/charts";'
        >
          <ChartContainer config={LINE_CONFIG} className="h-60 aspect-auto">
            <LineChart data={LATENCY_DATA} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="hour" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)" }} />
              <ChartTooltip content={<ChartTooltipContent indicator="line" valueFormatter={(v) => `${v}ms`} />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Line
                type="monotone"
                dataKey="userApp"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={{ r: 3, fill: "var(--chart-1)" }}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="operator"
                stroke="var(--chart-3)"
                strokeWidth={2}
                dot={{ r: 3, fill: "var(--chart-3)" }}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        </ComponentSpec>

        {/* 3. Bar Chart */}
        <ComponentSpec
          id="spec-chart-bar"
          title="Bar Chart — Tasks by Agent"
          status="New"
          description="Grouped capsule-capped bars comparing completed and steered tasks per agent."
          importSnippet='import { ChartContainer, ChartTooltip } from "@tabula-ui/react/charts";'
        >
          <ChartContainer config={BAR_CONFIG} className="h-60 aspect-auto">
            <BarChart data={AGENT_TASKS_DATA} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="agent" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)" }} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="completed" fill="var(--chart-1)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="steered" fill="var(--chart-5)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </ComponentSpec>

        {/* 4. Donut Chart */}
        <ComponentSpec
          id="spec-chart-donut"
          title="Donut Chart — Model & Quota Mix"
          status="New"
          description="Hollow donut visualization with centered tabular KPI readout."
          importSnippet='import { ChartContainer, ChartTooltip } from "@tabula-ui/react/charts";'
        >
          <div className="relative h-60 w-full">
            <ChartContainer config={DONUT_CONFIG} className="h-full aspect-auto">
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent hideLabel valueFormatter={(v) => `${v}%`} />} />
                <Pie
                  data={MODEL_MIX_DATA}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={86}
                  paddingAngle={3}
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {MODEL_MIX_DATA.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <ChartLegend content={<ChartLegendContent />} />
              </PieChart>
            </ChartContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-6">
              <span className="font-mono text-2xl font-semibold text-foreground tb-tabular">1.42M</span>
              <span className="text-micro text-muted-foreground">tokens</span>
            </div>
          </div>
        </ComponentSpec>

        {/* 5. Radar Chart */}
        <ComponentSpec
          id="spec-chart-radar"
          title="Radar Chart — Agent Capability Profile"
          status="New"
          description="Multi-axis benchmark comparison between v0.1.39 and baseline."
          importSnippet='import { ChartContainer, ChartTooltip } from "@tabula-ui/react/charts";'
        >
          <ChartContainer config={RADAR_CONFIG} className="h-64 aspect-auto">
            <RadarChart data={CAPABILITY_RADAR_DATA}>
              <PolarGrid />
              <PolarAngleAxis dataKey="metric" tick={{ fill: "var(--muted-foreground)" }} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Radar
                name="v0.1.39"
                dataKey="current"
                stroke="var(--chart-1)"
                fill="var(--chart-1)"
                fillOpacity={0.22}
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Radar
                name="Baseline"
                dataKey="baseline"
                stroke="var(--chart-4)"
                fill="var(--chart-4)"
                fillOpacity={0.12}
                strokeWidth={1.5}
                isAnimationActive={false}
              />
            </RadarChart>
          </ChartContainer>
        </ComponentSpec>

        {/* 6. Radial Bar / Progress Ring */}
        <ComponentSpec
          id="spec-chart-radial"
          title="Radial Bar — Quota & SLA Gauges"
          status="New"
          description="Concentric progress rings for uptime SLA, cache hit ratio, and workspace quota."
          importSnippet='import { ChartContainer, ChartTooltip } from "@tabula-ui/react/charts";'
        >
          <div className="relative h-64 w-full">
            <ChartContainer config={RADIAL_CONFIG} className="h-full aspect-auto">
              <RadialBarChart
                data={SLA_RADIAL_DATA}
                innerRadius="36%"
                outerRadius="92%"
                startAngle={90}
                endAngle={-270}
              >
                <ChartTooltip content={<ChartTooltipContent hideLabel valueFormatter={(v) => `${v}%`} />} />
                <RadialBar dataKey="value" cornerRadius={8} background={{ fill: "var(--muted)" }} isAnimationActive={false} />
                <ChartLegend content={<ChartLegendContent />} />
              </RadialBarChart>
            </ChartContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-6">
              <span className="font-mono text-xl font-semibold text-foreground tb-tabular">94%</span>
              <span className="text-micro text-muted-foreground">SLA</span>
            </div>
          </div>
        </ComponentSpec>
      </div>
      ) : null}
    </div>
  );
}

export default ChartsSection;
