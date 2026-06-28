"use client";

import type { MetricStat, BankRecord } from "@/lib/api";
import {
  metaFor,
  formatValue,
  formatCompact,
  toneForPercentile,
  ordinal,
} from "@/lib/metrics";

function pos(v: number, lo: number, hi: number): number {
  if (hi === lo) return 50;
  return Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
}

export function MetricStrip({
  stat,
  records,
  showDots,
}: {
  stat: MetricStat;
  records?: BankRecord[];
  showDots?: boolean;
}) {
  const meta = metaFor(stat.metric_key);
  const t = stat.target_value;
  const lo0 = stat.peer_min;
  const hi0 = stat.peer_max;
  const med = stat.peer_median;
  const pct = stat.target_percentile_vs_peers ?? null;
  const tone = toneForPercentile(stat.metric_key, pct);

  const hasRange = lo0 !== null && hi0 !== null && lo0 !== undefined && hi0 !== undefined;
  // domain includes the target so an out-of-range target still renders.
  const candidates = [lo0, hi0, t].filter((x): x is number => x !== null && x !== undefined);
  let lo = candidates.length ? Math.min(...candidates) : 0;
  let hi = candidates.length ? Math.max(...candidates) : 1;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const padding = (hi - lo) * 0.04;
  lo -= padding;
  hi += padding;

  const peerDots =
    showDots && records
      ? records
          .filter((r) => !r.is_target)
          .map((r) => r.values?.[stat.metric_key])
          .filter((v): v is number => v !== null && v !== undefined)
      : [];

  return (
    <div className="pl-strip">
      <div className="pl-strip-label">
        <div className="nm">{meta.short}</div>
        <div className="meta">
          {meta.direction !== "neutral" ? (
            <span className="dir">{meta.direction === "lower" ? "lower better" : "higher better"}</span>
          ) : null}
          {meta.approx ? <span className="dir">approx</span> : null}
        </div>
      </div>

      <div className="pl-track">
        <div className="pl-track-line" />
        {hasRange ? (
          <div
            className="pl-track-range"
            style={{ left: `${pos(lo0!, lo, hi)}%`, width: `${pos(hi0!, lo, hi) - pos(lo0!, lo, hi)}%` }}
          />
        ) : null}
        {peerDots.map((v, i) => (
          <span key={i} className="pl-dot" style={{ left: `${pos(v, lo, hi)}%` }} />
        ))}
        {med !== null && med !== undefined ? (
          <span className="pl-median" style={{ left: `${pos(med, lo, hi)}%` }} title={`peer median ${formatValue(stat.metric_key, med)}`} />
        ) : null}
        {t !== null && t !== undefined ? (
          <span className="pl-target" style={{ left: `${pos(t, lo, hi)}%` }} title={`target ${formatValue(stat.metric_key, t)}`} />
        ) : null}
        {/* min / median / max axis read-out */}
        <div
          style={{
            position: "absolute",
            bottom: -4,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "space-between",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 9,
            color: "var(--pl-peer-strong)",
          }}
        >
          <span>{formatCompact(stat.metric_key, lo0)}</span>
          <span>med {formatCompact(stat.metric_key, med)}</span>
          <span>{formatCompact(stat.metric_key, hi0)}</span>
        </div>
      </div>

      <div className="pl-strip-read">
        <span className="v target">{formatValue(stat.metric_key, t)}</span>
        {pct !== null ? (
          <span className={`pl-pct ${tone === "neutral" ? "" : tone}`}>{ordinal(pct)} pct</span>
        ) : (
          <span className="pl-pct">n/a</span>
        )}
      </div>
    </div>
  );
}

export function StripList({
  stats,
  records,
  metricKeys,
  showDots,
}: {
  stats: MetricStat[];
  records?: BankRecord[];
  metricKeys: string[];
  showDots?: boolean;
}) {
  const byKey = new Map(stats.map((s) => [s.metric_key, s]));
  const rows = metricKeys.map((k) => byKey.get(k)).filter((s): s is MetricStat => !!s);
  if (rows.length === 0) return <div className="pl-muted">No data for these metrics.</div>;
  return (
    <div>
      {rows.map((s) => (
        <MetricStrip key={s.metric_key} stat={s} records={records} showDots={showDots} />
      ))}
    </div>
  );
}

export function StripLegend({ withDots }: { withDots?: boolean }) {
  return (
    <div className="pl-legend">
      <span className="k-target">Target</span>
      {withDots ? <span className="k-peer">Peer bank</span> : null}
      <span className="k-median">Peer median</span>
      <span style={{ opacity: 0.7 }}>min — max range under each bar</span>
    </div>
  );
}
