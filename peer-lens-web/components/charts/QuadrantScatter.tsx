"use client";

import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import type { BankRecord, MetricStat } from "@/lib/api";
import { metaFor, formatValue, formatCompact } from "@/lib/metrics";
import { chartColors } from "./colors";

interface Pt {
  x: number;
  y: number;
  z: number;
  name: string;
  isTarget: boolean;
}

export function QuadrantScatter({
  records,
  stats,
  xKey,
  yKey,
  sizeKey = "assets_$000",
  dark,
}: {
  records: BankRecord[];
  stats: MetricStat[];
  xKey: string;
  yKey: string;
  sizeKey?: string;
  dark: boolean;
}) {
  const c = chartColors(dark);
  const xMeta = metaFor(xKey);
  const yMeta = metaFor(yKey);
  const byKey = new Map(stats.map((s) => [s.metric_key, s]));

  const pts: Pt[] = records
    .map((r) => {
      const x = r.values?.[xKey];
      const y = r.values?.[yKey];
      const z = r.values?.[sizeKey];
      if (x == null || y == null) return null;
      return { x, y, z: z ?? 0, name: r.name ?? r.cert, isTarget: !!r.is_target };
    })
    .filter((p): p is Pt => p !== null);

  const peers = pts.filter((p) => !p.isTarget);
  const target = pts.filter((p) => p.isTarget);

  const xMed = byKey.get(xKey)?.peer_median ?? null;
  const yMed = byKey.get(yKey)?.peer_median ?? null;

  return (
    <div className="pl-chart">
      <div className="pl-chart-head">
        <span className="pl-chart-title">
          {xMeta.short} × {yMeta.short}
        </span>
        <span className="pl-chart-note">bubble = {metaFor(sizeKey).short}</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <ScatterChart margin={{ top: 12, right: 18, bottom: 28, left: 8 }}>
          <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="x"
            name={xMeta.short}
            tick={{ fill: c.axis, fontSize: 10, fontFamily: "'JetBrains Mono', monospace" }}
            tickFormatter={(v) => formatCompact(xKey, v)}
            stroke={c.grid}
            label={{
              value: `${xMeta.label}${xMeta.direction === "lower" ? "  (lower is better)" : ""}`,
              position: "bottom",
              offset: 12,
              fill: c.axis,
              fontSize: 11,
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={yMeta.short}
            tick={{ fill: c.axis, fontSize: 10, fontFamily: "'JetBrains Mono', monospace" }}
            tickFormatter={(v) => formatCompact(yKey, v)}
            stroke={c.grid}
            width={52}
            label={{
              value: yMeta.short,
              angle: -90,
              position: "insideLeft",
              fill: c.axis,
              fontSize: 11,
            }}
          />
          <ZAxis type="number" dataKey="z" range={[60, 620]} name={metaFor(sizeKey).short} />
          {xMed != null ? <ReferenceLine x={xMed} stroke={c.median} strokeDasharray="4 4" /> : null}
          {yMed != null ? <ReferenceLine y={yMed} stroke={c.median} strokeDasharray="4 4" /> : null}
          <Tooltip
            cursor={{ strokeDasharray: "3 3", stroke: c.grid }}
            content={({ active, payload }: any) => {
              if (!active || !payload || !payload.length) return null;
              const p: Pt = payload[0].payload;
              return (
                <div className="ace-tooltip" style={{ padding: "9px 11px", fontSize: 12 }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>
                    {p.name} {p.isTarget ? "★" : ""}
                  </div>
                  <div className="pl-mono pl-muted">
                    {xMeta.short}: {formatValue(xKey, p.x)}
                  </div>
                  <div className="pl-mono pl-muted">
                    {yMeta.short}: {formatValue(yKey, p.y)}
                  </div>
                  <div className="pl-mono pl-muted">
                    {metaFor(sizeKey).short}: {formatValue(sizeKey, p.z)}
                  </div>
                </div>
              );
            }}
          />
          <Scatter data={peers} fill={c.peerSoft} stroke={c.peer} shape="circle" />
          <Scatter data={target} fill={c.target} stroke={c.target} shape="circle" />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
