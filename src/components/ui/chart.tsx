import * as React from "react";
import { cn } from "@/lib/utils";

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode;
    color?: string;
  }
>;

interface ChartContextValue {
  config: ChartConfig;
}

const ChartContext = React.createContext<ChartContextValue>({ config: {} });

export interface ChartContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  config: ChartConfig;
}

export const ChartContainer = React.forwardRef<HTMLDivElement, ChartContainerProps>(
  ({ id, className, children, config, style, ...props }, ref) => {
    const uniqueId = React.useId().replace(/:/g, "");
    const chartId = id || `chart-${uniqueId}`;

    const cssVars = React.useMemo(() => {
      const vars: Record<string, string> = {};
      Object.entries(config).forEach(([key, item]) => {
        if (item.color) {
          vars[`--color-${key}`] = item.color;
        }
      });
      return vars as React.CSSProperties;
    }, [config]);

    return (
      <ChartContext.Provider value={{ config }}>
        <div
          ref={ref}
          data-chart={chartId}
          style={{ ...cssVars, ...style }}
          className={cn("relative w-full text-xs select-none", className)}
          {...props}
        >
          {children}
        </div>
      </ChartContext.Provider>
    );
  }
);
ChartContainer.displayName = "ChartContainer";

export interface ChartTooltipItem {
  key: string;
  label: React.ReactNode;
  value: React.ReactNode;
  color: string;
}

export interface ChartTooltipContentProps {
  title?: React.ReactNode;
  items: ChartTooltipItem[];
  className?: string;
}

export const ChartTooltipContent: React.FC<ChartTooltipContentProps> = ({
  title,
  items,
  className,
}) => {
  if (items.length === 0) return null;

  return (
    <div
      className={cn(
        "pointer-events-none rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-xs px-3 py-2 text-xs shadow-xl min-w-[140px]",
        className
      )}
    >
      {title && (
        <div className="mb-1.5 font-semibold text-slate-900 border-b border-slate-100 pb-1">
          {title}
        </div>
      )}
      <div className="space-y-1">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export interface ChartLegendItem {
  key: string;
  label: React.ReactNode;
  color: string;
  value?: React.ReactNode;
}

export interface ChartLegendContentProps {
  items: ChartLegendItem[];
  className?: string;
}

export const ChartLegendContent: React.FC<ChartLegendContentProps> = ({
  items,
  className,
}) => {
  if (items.length === 0) return null;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 text-xs",
        className
      )}
    >
      {items.map((item) => (
        <div key={item.key} className="inline-flex items-center gap-1.5 text-slate-600">
          <span
            className="h-2.5 w-2.5 rounded-[3px] shrink-0"
            style={{ backgroundColor: item.color }}
          />
          <span className="font-medium text-slate-700">{item.label}</span>
          {item.value !== undefined && (
            <span className="font-mono text-[11px] font-semibold text-slate-900 tabular-nums">
              {item.value}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Interactive SVG Donut Chart (shadcn/ui styled)
// ---------------------------------------------------------------------------

export interface DonutChartDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

export interface ShadcnDonutChartProps {
  data: DonutChartDatum[];
  centerValue?: React.ReactNode;
  centerLabel?: React.ReactNode;
  size?: number;
  thickness?: number;
  emptyMessage?: string;
  className?: string;
}

export const ShadcnDonutChart: React.FC<ShadcnDonutChartProps> = ({
  data,
  centerValue,
  centerLabel,
  size = 220,
  thickness = 32,
  emptyMessage = "No data available",
  className,
}) => {
  const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);

  const nonZero = React.useMemo(
    () => data.filter((d) => d.value > 0),
    [data]
  );
  const total = React.useMemo(
    () => nonZero.reduce((sum, d) => sum + d.value, 0),
    [nonZero]
  );

  const radius = (size - thickness) / 2 - 8;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = React.useMemo(() => {
    if (total <= 0) return [];
    let cumulative = 0;
    return nonZero.map((item) => {
      const fraction = item.value / total;
      const arcLen = fraction * circumference;
      const gap = nonZero.length > 1 ? 3 : 0;
      const dashLength = Math.max(0, arcLen - gap);
      const offset = -cumulative * circumference;
      cumulative += fraction;
      return {
        ...item,
        fraction,
        pct: (fraction * 100).toFixed(1),
        dashArray: `${dashLength} ${circumference}`,
        dashOffset: offset,
      };
    });
  }, [nonZero, total, circumference]);

  const hoveredItem = segments.find((s) => s.key === hoveredKey) ?? null;

  if (total <= 0) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-xs text-slate-400",
          className
        )}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={cn("relative flex items-center justify-center", className)}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
        role="img"
        aria-label="Donut chart"
      >
        {/* Subtle track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={thickness}
        />

        {/* Slices */}
        <g transform={`rotate(-90 ${cx} ${cy})`}>
          {segments.map((seg) => {
            const isHovered = hoveredKey === seg.key;
            const dimmed = hoveredKey !== null && !isHovered;
            return (
              <circle
                key={seg.key}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? thickness + 5 : thickness}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
                className="transition-all duration-200 cursor-pointer"
                style={{ opacity: dimmed ? 0.45 : 1 }}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
              />
            );
          })}
        </g>

        {/* Center Metric */}
        {(centerValue !== undefined || centerLabel !== undefined) && (
          <g className="pointer-events-none">
            {centerValue !== undefined && (
              <text
                x={cx}
                y={centerLabel ? cy - 2 : cy + 6}
                textAnchor="middle"
                className="fill-slate-900 font-bold text-2xl tabular-nums"
              >
                {centerValue}
              </text>
            )}
            {centerLabel !== undefined && (
              <text
                x={cx}
                y={cy + 18}
                textAnchor="middle"
                className="fill-slate-500 font-medium text-[11px]"
              >
                {centerLabel}
              </text>
            )}
          </g>
        )}
      </svg>

      {hoveredItem && (
        <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20">
          <ChartTooltipContent
            items={[
              {
                key: hoveredItem.key,
                label: hoveredItem.label,
                value: `${hoveredItem.value} (${hoveredItem.pct}%)`,
                color: hoveredItem.color,
              },
            ]}
          />
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Interactive SVG Bar Chart (Grouped / Stacked / Diverging, shadcn/ui styled)
// ---------------------------------------------------------------------------

export interface BarChartSeries {
  key: string;
  label: string;
  color: string;
}

export interface BarChartDatum {
  category: string;
  values: Record<string, number>;
}

export interface ShadcnBarChartProps {
  data: BarChartDatum[];
  series: BarChartSeries[];
  mode?: "grouped" | "stacked" | "diverging";
  height?: number;
  svgWidth?: number;
  yDomain?: [number, number];
  valueFormatter?: (value: number) => string;
  colorBySign?: boolean;
  positiveColor?: string;
  negativeColor?: string;
  emptyMessage?: string;
  rotateLabels?: boolean;
  className?: string;
}

const buildNiceTicks = (minVal: number, maxVal: number, stepCount = 4): number[] => {
  if (minVal === maxVal) return [0, maxVal || 10];
  const range = maxVal - minVal;
  const rawStep = range / stepCount;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
  const norm = rawStep / mag;
  const niceStep =
    norm <= 1 ? mag : norm <= 2 ? 2 * mag : norm <= 5 ? 5 * mag : 10 * mag;

  const start = Math.floor(minVal / niceStep) * niceStep;
  const end = Math.ceil(maxVal / niceStep) * niceStep;
  const ticks: number[] = [];
  for (let v = start; v <= end + niceStep * 0.001; v += niceStep) {
    ticks.push(Math.round(v * 100) / 100);
  }
  return ticks;
};

export const ShadcnBarChart: React.FC<ShadcnBarChartProps> = ({
  data,
  series,
  mode = "grouped",
  height = 260,
  svgWidth = 680,
  yDomain,
  valueFormatter = (v) => String(v),
  colorBySign = false,
  positiveColor = "#08805e",
  negativeColor = "#ef4444",
  emptyMessage = "No chart data available",
  rotateLabels = false,
  className,
}) => {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const margin = {
    top: 16,
    right: 16,
    bottom: rotateLabels ? 64 : 38,
    left: 44,
  };
  const plotW = svgWidth - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const { minY, maxY, ticks } = React.useMemo(() => {
    if (yDomain) {
      return {
        minY: yDomain[0],
        maxY: yDomain[1],
        ticks: buildNiceTicks(yDomain[0], yDomain[1], 5),
      };
    }

    let min = 0;
    let max = 0;
    data.forEach((d) => {
      if (mode === "stacked") {
        const sum = series.reduce((acc, s) => acc + (d.values[s.key] ?? 0), 0);
        if (sum > max) max = sum;
      } else {
        series.forEach((s) => {
          const val = d.values[s.key] ?? 0;
          if (val > max) max = val;
          if (val < min) min = val;
        });
      }
    });

    if (min === 0 && max === 0) max = 10;
    const computedTicks = buildNiceTicks(min, max, 4);
    return {
      minY: computedTicks[0] ?? 0,
      maxY: computedTicks[computedTicks.length - 1] ?? 10,
      ticks: computedTicks,
    };
  }, [data, series, mode, yDomain]);

  if (data.length === 0 || series.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-xs text-slate-400",
          className
        )}
      >
        {emptyMessage}
      </div>
    );
  }

  const yRange = maxY - minY || 1;
  const yToPx = (val: number) => plotH - ((val - minY) / yRange) * plotH;
  const zeroY = yToPx(Math.max(minY, Math.min(maxY, 0)));

  const groupW = plotW / data.length;
  const innerGroupW = Math.min(groupW * 0.72, mode === "grouped" ? 90 : 44);
  const hoveredDatum = hoveredIdx !== null ? data[hoveredIdx] : null;
  const hoveredLeftPct =
    hoveredIdx !== null
      ? ((margin.left + groupW * (hoveredIdx + 0.5)) / svgWidth) * 100
      : 50;

  return (
    <div className={cn("relative w-full", className)}>
      <svg
        viewBox={`0 0 ${svgWidth} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Bar chart"
      >
        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {/* Gridlines & Y-axis labels */}
          {ticks.map((tick) => {
            const y = yToPx(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={0}
                  x2={plotW}
                  y1={y}
                  y2={y}
                  stroke={isZero ? "#94a3b8" : "#e2e8f0"}
                  strokeWidth={isZero ? 1.2 : 1}
                  strokeDasharray={isZero ? undefined : "3 3"}
                />
                <text
                  x={-8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Category Groups */}
          {data.map((datum, idx) => {
            const gx = idx * groupW;
            const centerX = gx + groupW / 2;
            const isHovered = hoveredIdx === idx;

            const renderBars = () => {
              if (mode === "stacked") {
                const barW = Math.max(12, Math.min(36, innerGroupW));
                const barX = centerX - barW / 2;
                let runningTotal = 0;

                return series.map((s, sIdx) => {
                  const val = Math.max(0, datum.values[s.key] ?? 0);
                  if (val === 0) return null;
                  const topPx = yToPx(runningTotal + val);
                  const bottomPx = yToPx(runningTotal);
                  runningTotal += val;
                  const h = Math.max(2, bottomPx - topPx);
                  const isTopSegment = series
                    .slice(sIdx + 1)
                    .every((later) => (datum.values[later.key] ?? 0) <= 0);

                  return (
                    <rect
                      key={s.key}
                      x={barX}
                      y={topPx}
                      width={barW}
                      height={h}
                      rx={isTopSegment ? 4 : 0}
                      fill={s.color}
                      className="transition-opacity duration-150"
                      style={{
                        opacity: hoveredIdx !== null && !isHovered ? 0.55 : 1,
                      }}
                    />
                  );
                });
              }

              // Grouped or Diverging
              const barGap = 4;
              const rawBarW =
                (innerGroupW - barGap * (series.length - 1)) / series.length;
              const barW = Math.max(8, Math.min(34, rawBarW));
              const totalBarsW =
                barW * series.length + barGap * (series.length - 1);
              const startX = centerX - totalBarsW / 2;

              return series.map((s, sIdx) => {
                const val = datum.values[s.key] ?? 0;
                const valY = yToPx(val);
                const y = val >= 0 ? valY : zeroY;
                const h = Math.max(val === 0 ? 0 : 2, Math.abs(zeroY - valY));
                const x = startX + sIdx * (barW + barGap);
                const fillColor = colorBySign
                  ? val >= 0
                    ? positiveColor
                    : negativeColor
                  : s.color;

                return (
                  <rect
                    key={s.key}
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={fillColor}
                    className="transition-opacity duration-150"
                    style={{
                      opacity: hoveredIdx !== null && !isHovered ? 0.55 : 1,
                    }}
                  />
                );
              });
            };

            const truncatedLabel =
              datum.category.length > (rotateLabels ? 16 : 14)
                ? `${datum.category.slice(0, rotateLabels ? 14 : 12)}…`
                : datum.category;

            return (
              <g
                key={datum.category}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* Hover highlight backdrop */}
                <rect
                  x={gx + 2}
                  y={0}
                  width={Math.max(4, groupW - 4)}
                  height={plotH}
                  rx={6}
                  fill={isHovered ? "rgba(15, 23, 42, 0.045)" : "transparent"}
                />

                {renderBars()}

                {/* X-axis label */}
                <text
                  x={centerX}
                  y={plotH + 16}
                  textAnchor={rotateLabels ? "end" : "middle"}
                  transform={
                    rotateLabels
                      ? `rotate(-28 ${centerX} ${plotH + 16})`
                      : undefined
                  }
                  className="fill-slate-600 text-[10.5px] font-medium"
                >
                  {truncatedLabel}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Floating shadcn tooltip */}
      {hoveredDatum && (
        <div
          className="absolute top-1 z-20 -translate-x-1/2 pointer-events-none transition-all duration-100"
          style={{ left: `${Math.min(84, Math.max(16, hoveredLeftPct))}%` }}
        >
          <ChartTooltipContent
            title={hoveredDatum.category}
            items={series.map((s) => {
              const val = hoveredDatum.values[s.key] ?? 0;
              return {
                key: s.key,
                label: s.label,
                value: valueFormatter(val),
                color: colorBySign
                  ? val >= 0
                    ? positiveColor
                    : negativeColor
                  : s.color,
              };
            })}
          />
        </div>
      )}
    </div>
  );
};
