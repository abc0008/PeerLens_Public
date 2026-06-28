"use client";

import type { ComparisonResponse, AnalyticalTakeaways, ChartSpec } from "@/lib/api";
import { metricsByFamily, metaFor, formatValue, toneForPercentile, ordinal } from "@/lib/metrics";
import { Eyebrow } from "./Eyebrow";
import { TakeawaysPanel } from "./TakeawaysPanel";
import { StripList, StripLegend } from "./charts/MetricStrip";
import { QuadrantScatter } from "./charts/QuadrantScatter";
import { CapitalQualityPanel } from "./charts/CapitalQualityPanel";
import { TrendSparklines } from "./charts/TrendSparklines";

const KPI_KEYS = ["assets_$000", "roa_pct", "efficiency_pct", "nim_pct", "cet1_pct", "nir_to_total_revenue_pct"];
const DISTRIBUTION_KEYS = [
  "roa_pct", "roe_pct", "rotce_pct", "nim_pct", "efficiency_pct", "cost_of_funds_pct",
  "nir_to_total_revenue_pct", "nie_to_assets_pct", "uninsured_deposits_pct", "cre_to_capital_pct",
];

function KpiStrip({ comparison }: { comparison: ComparisonResponse }) {
  const byKey = new Map(comparison.stats.map((s) => [s.metric_key, s]));
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        gap: 12,
        marginTop: 14,
      }}
    >
      {KPI_KEYS.map((k) => {
        const s = byKey.get(k);
        if (!s) return null;
        const pct = s.target_percentile_vs_peers ?? null;
        const tone = toneForPercentile(k, pct);
        return (
          <div key={k} className="pl-card" style={{ padding: "14px 16px" }}>
            <div className="pl-mono pl-muted" style={{ fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {metaFor(k).short}
            </div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 22, color: "var(--pl-gold)", marginTop: 6 }}>
              {formatValue(k, s.target_value)}
            </div>
            <div className="pl-mono pl-muted" style={{ fontSize: 11, marginTop: 4 }}>
              {pct !== null ? (
                <span className={`pl-pct ${tone === "neutral" ? "" : tone}`}>{ordinal(pct)} pct</span>
              ) : (
                "—"
              )}{" "}
              · med {formatValue(k, s.peer_median)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SpecChart({
  spec,
  comparison,
  dark,
}: {
  spec: ChartSpec;
  comparison: ComparisonResponse;
  dark: boolean;
}) {
  const records = comparison.records ?? [];
  const trend = comparison.target_trend ?? {};
  switch (spec.type) {
    case "quadrant_scatter":
      return (
        <QuadrantScatter
          records={records}
          stats={comparison.stats}
          xKey={spec.x_metric}
          yKey={spec.y_metric ?? "rotce_pct"}
          dark={dark}
        />
      );
    case "capital_quality_grouped":
      return <CapitalQualityPanel stats={comparison.stats} dark={dark} />;
    case "trend_small_multiple":
      return trend[spec.x_metric] ? (
        <TrendSparklines trend={trend} dark={dark} keys={[spec.x_metric]} />
      ) : (
        <StripList stats={comparison.stats} records={records} metricKeys={[spec.x_metric]} showDots />
      );
    case "percentile_strip":
    case "distribution_box":
    default:
      return (
        <>
          <StripLegend withDots />
          <StripList stats={comparison.stats} records={records} metricKeys={[spec.x_metric]} showDots />
        </>
      );
  }
}

function AnalystFocus({
  specs,
  comparison,
  dark,
}: {
  specs: ChartSpec[];
  comparison: ComparisonResponse;
  dark: boolean;
}) {
  // De-dupe; cap to keep it tight.
  const seen = new Set<string>();
  const unique = specs.filter((s) => {
    const id = `${s.type}:${s.x_metric}:${s.y_metric ?? ""}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (unique.length === 0) return null;
  return (
    <div className="pl-section">
      <div className="pl-section-head">
        <div>
          <Eyebrow op="OP_06">Analyst&apos;s focus</Eyebrow>
          <h2>What the analysis prioritized</h2>
          <div className="sub">The charts the synthesis pass called out, rendered on the metrics it cited.</div>
        </div>
      </div>
      <div className="pl-grid-2">
        {unique.map((s, i) => (
          <div className="pl-card" key={i}>
            <div className="pl-chart-note" style={{ marginBottom: 8 }}>
              {s.type.replace(/_/g, " ")} · {metaFor(s.x_metric).short}
              {s.y_metric ? ` × ${metaFor(s.y_metric).short}` : ""}
            </div>
            <SpecChart spec={s} comparison={comparison} dark={dark} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Dashboard({
  comparison,
  takeaways,
  takeawaysLoading,
  takeawaysError,
  demo,
  dark,
}: {
  comparison: ComparisonResponse;
  takeaways: AnalyticalTakeaways | null;
  takeawaysLoading: boolean;
  takeawaysError: string | null;
  demo?: boolean;
  dark: boolean;
}) {
  const records = comparison.records ?? [];
  const families = metricsByFamily();
  const hasTrend = comparison.target_trend && Object.keys(comparison.target_trend).length > 0;

  return (
    <div>
      <div className="pl-section-head" style={{ marginBottom: 6 }}>
        <div>
          <Eyebrow op="OP_04">Comparison · {comparison.n_banks} banks</Eyebrow>
          <h2>
            Where it stands, <span className="pl-serif">in context</span>
          </h2>
          <div className="sub">
            As of {comparison.as_of ?? "latest"} · 44 metrics · FDIC Call Report-derived, bank-level. The
            target is always the gold marker.
          </div>
        </div>
      </div>

      <KpiStrip comparison={comparison} />

      {comparison.warnings && comparison.warnings.length > 0 ? (
        <div className="pl-banner" style={{ marginTop: 14 }}>
          <span className="tag">Note</span>
          {comparison.warnings.join(" · ")}
        </div>
      ) : null}

      {/* Takeaways — the differentiator, up top */}
      <div className="pl-section">
        <TakeawaysPanel takeaways={takeaways} loading={takeawaysLoading} error={takeawaysError} demo={demo} />
      </div>

      {/* Analyst's focus from chart_specs */}
      {takeaways?.chart_specs ? (
        <AnalystFocus specs={takeaways.chart_specs} comparison={comparison} dark={dark} />
      ) : null}

      {/* Performance frontier */}
      <div className="pl-section">
        <div className="pl-section-head">
          <div>
            <Eyebrow op="OP_07">Performance frontier</Eyebrow>
            <h2>Efficiency vs returns</h2>
            <div className="sub">
              Each bubble is a bank, sized by assets. Dashed lines mark peer medians. Lower efficiency (left)
              and higher ROTCE (up) is the strong corner.
            </div>
          </div>
        </div>
        <div className="pl-card">
          <QuadrantScatter
            records={records}
            stats={comparison.stats}
            xKey="efficiency_pct"
            yKey="rotce_pct"
            dark={dark}
          />
        </div>
      </div>

      {/* Distributions */}
      <div className="pl-section">
        <div className="pl-section-head">
          <div>
            <Eyebrow op="OP_08">Distributions</Eyebrow>
            <h2>Target against the peer spread</h2>
            <div className="sub">Every peer is a dot; the gold marker is the target; the tick is the peer median.</div>
          </div>
        </div>
        <div className="pl-card">
          <StripLegend withDots />
          <div style={{ marginTop: 10 }}>
            <StripList stats={comparison.stats} records={records} metricKeys={DISTRIBUTION_KEYS} showDots />
          </div>
        </div>
      </div>

      {/* Capital & asset quality */}
      <div className="pl-section">
        <div className="pl-section-head">
          <div>
            <Eyebrow op="OP_09">Capital &amp; asset quality</Eyebrow>
            <h2>Cushion and credit</h2>
            <div className="sub">Target (gold) vs peer median (slate). Asset-quality metrics are better when lower.</div>
          </div>
        </div>
        <div className="pl-card">
          <CapitalQualityPanel stats={comparison.stats} dark={dark} />
        </div>
      </div>

      {/* Target trend */}
      {hasTrend ? (
        <div className="pl-section">
          <div className="pl-section-head">
            <div>
              <Eyebrow op="OP_10">Target trend</Eyebrow>
              <h2>Trajectory, last 8 quarters</h2>
              <div className="sub">Direction-aware: green where the target improved, regardless of metric polarity.</div>
            </div>
          </div>
          <div className="pl-card">
            <TrendSparklines trend={comparison.target_trend!} dark={dark} />
          </div>
        </div>
      ) : null}

      {/* Full percentile positioning by family */}
      <div className="pl-section">
        <div className="pl-section-head">
          <div>
            <Eyebrow op="OP_11">Percentile positioning</Eyebrow>
            <h2>All 44 metrics, by family</h2>
            <div className="sub">Target marker vs peer min–median–max. Percentile chips are direction-aware.</div>
          </div>
        </div>
        <div className="pl-card flush" style={{ padding: "8px 18px 4px" }}>
          <StripLegend />
        </div>
        <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
          {families.map((fam, i) => (
            <details className="forecast-accordion" key={fam.family} open={i < 2}>
              <summary>
                {fam.family}
                <span className="pl-muted pl-mono" style={{ fontSize: 11, marginLeft: 8 }}>
                  {fam.metrics.length} metrics
                </span>
              </summary>
              <div className="forecast-accordion-body">
                <StripList
                  stats={comparison.stats}
                  records={records}
                  metricKeys={fam.metrics.map((m) => m.key)}
                />
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
