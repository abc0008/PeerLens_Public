"use client";

import { ResponsiveContainer, LineChart, Line, YAxis, Tooltip } from "recharts";
import type { ComparisonResponse } from "@/lib/api";
import { metaFor, formatValue } from "@/lib/metrics";
import { chartColors } from "./colors";

function fmtPeriod(p: string): string {
  // "20260331" -> "1Q26"
  if (p.length !== 8) return p;
  const y = p.slice(2, 4);
  const q = { "0331": "1Q", "0630": "2Q", "0930": "3Q", "1231": "4Q" }[p.slice(4)] ?? p.slice(4);
  return `${q}${y}`;
}

export function TrendSparklines({
  trend,
  dark,
  keys,
}: {
  trend: NonNullable<ComparisonResponse["target_trend"]>;
  dark: boolean;
  keys?: string[];
}) {
  const c = chartColors(dark);
  const entries = Object.entries(trend).filter(([, pts]) => pts && pts.length >= 2);
  const order = keys ?? entries.map(([k]) => k);
  const ordered = order.map((k) => [k, trend[k]] as const).filter(([, v]) => v && v.length >= 2);

  if (ordered.length === 0) return <div className="pl-muted">No trend history available.</div>;

  return (
    <div className="pl-spark-grid">
      {ordered.map(([key, pts]) => {
        const meta = metaFor(key);
        const data = pts.map((p) => ({ period: fmtPeriod(p.period), value: p.value }));
        const first = pts[0].value;
        const last = pts[pts.length - 1].value;
        const delta = last - first;
        // direction-aware up/down coloring
        const improved = meta.direction === "lower" ? delta < 0 : delta > 0;
        const deltaClass = meta.direction === "neutral" ? "" : improved ? "up" : "down";
        const arrow = delta > 0 ? "▲" : delta < 0 ? "▼" : "—";
        return (
          <div className="pl-spark" key={key}>
            <div className="top">
              <span className="nm">{meta.short}</span>
              <span className="now">{formatValue(key, last)}</span>
            </div>
            <ResponsiveContainer width="100%" height={48}>
              <LineChart data={data} margin={{ top: 6, right: 2, bottom: 0, left: 2 }}>
                <YAxis hide domain={["dataMin", "dataMax"]} />
                <Tooltip
                  content={({ active, payload, label }: any) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="ace-tooltip" style={{ padding: "5px 8px", fontSize: 11 }}>
                        <span className="pl-mono">
                          {label} · {formatValue(key, payload[0].value)}
                        </span>
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke={c.target}
                  strokeWidth={1.75}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <div className="top" style={{ marginTop: 2 }}>
              <span className="pl-mono pl-muted" style={{ fontSize: 9 }}>
                {data[0].period}→{data[data.length - 1].period}
              </span>
              <span className={`delta ${deltaClass}`}>
                {arrow} {Math.abs(delta).toFixed(2)}
                {meta.unit === "pct" ? "pp" : ""}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
