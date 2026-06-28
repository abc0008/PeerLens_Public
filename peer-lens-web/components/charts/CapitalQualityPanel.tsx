"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { MetricStat } from "@/lib/api";
import { metaFor, formatValue, formatCompact } from "@/lib/metrics";
import { chartColors } from "./colors";

function GroupedBars({
  title,
  note,
  keys,
  stats,
  dark,
}: {
  title: string;
  note?: string;
  keys: string[];
  stats: MetricStat[];
  dark: boolean;
}) {
  const c = chartColors(dark);
  const byKey = new Map(stats.map((s) => [s.metric_key, s]));
  const data = keys
    .map((k) => byKey.get(k))
    .filter((s): s is MetricStat => !!s)
    .map((s) => ({
      key: s.metric_key,
      name: metaFor(s.metric_key).short,
      Target: s.target_value,
      "Peer median": s.peer_median,
    }));

  return (
    <div className="pl-chart">
      <div className="pl-chart-head">
        <span className="pl-chart-title">{title}</span>
        {note ? <span className="pl-chart-note">{note}</span> : null}
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }} barCategoryGap="28%">
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: c.axis, fontSize: 10, fontFamily: "'JetBrains Mono', monospace" }}
            stroke={c.grid}
            interval={0}
          />
          <YAxis
            tick={{ fill: c.axis, fontSize: 10, fontFamily: "'JetBrains Mono', monospace" }}
            stroke={c.grid}
            width={38}
            tickFormatter={(v) => `${v}`}
          />
          <Tooltip
            cursor={{ fill: c.peerSoft, opacity: 0.18 }}
            content={({ active, payload, label }: any) => {
              if (!active || !payload || !payload.length) return null;
              const k = payload[0]?.payload?.key as string;
              return (
                <div className="ace-tooltip" style={{ padding: "9px 11px", fontSize: 12 }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
                  {payload.map((pl: any) => (
                    <div key={pl.dataKey} className="pl-mono" style={{ color: pl.color }}>
                      {pl.dataKey}: {formatValue(k, pl.value)}
                    </div>
                  ))}
                </div>
              );
            }}
          />
          <Bar dataKey="Peer median" fill={c.peerSoft} stroke={c.peer} radius={[3, 3, 0, 0]} />
          <Bar dataKey="Target" fill={c.target} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CapitalQualityPanel({ stats, dark }: { stats: MetricStat[]; dark: boolean }) {
  return (
    <div className="pl-grid-2">
      <GroupedBars
        title="Capital adequacy"
        note="target vs peer median"
        keys={["cet1_pct", "tier1_rbc_pct", "total_rbc_pct", "leverage_pct", "tce_to_ta_pct"]}
        stats={stats}
        dark={dark}
      />
      <GroupedBars
        title="Asset quality"
        note="lower is better"
        keys={["npa_to_assets_pct", "nco_to_loans_pct", "allowance_to_loans_pct"]}
        stats={stats}
        dark={dark}
      />
    </div>
  );
}
