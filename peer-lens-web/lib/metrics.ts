// Metric registry: direction, units, family grouping, and formatting.
//
// The backend MetricStat carries only key/label/values + percentile — it does NOT
// carry direction or units. Those are defined here, once, and drive every chart's
// coloring and the takeaways' direction-aware reading.
//
// Direction rule (matches the synthesis system prompt): efficiency ratio, cost of
// funds, deposit cost, NIE/assets, charge-offs, NPA, uninsured deposits, and
// CRE/capital concentration are BETTER when LOWER. Percentile != virtue.

export type Direction = "higher" | "lower" | "neutral";
export type Unit = "usd000" | "count" | "pct";
export type Family =
  | "Scale"
  | "Growth"
  | "Profitability"
  | "Revenue mix"
  | "Balance-sheet mix"
  | "Productivity"
  | "Asset quality"
  | "Capital";

export interface MetricMeta {
  key: string;
  label: string;
  short: string;
  family: Family;
  unit: Unit;
  direction: Direction;
  approx?: boolean;
}

export const FAMILIES: Family[] = [
  "Scale",
  "Growth",
  "Profitability",
  "Revenue mix",
  "Balance-sheet mix",
  "Productivity",
  "Asset quality",
  "Capital",
];

const M = (
  key: string,
  short: string,
  family: Family,
  unit: Unit,
  direction: Direction,
  label: string,
  approx = false,
): MetricMeta => ({ key, short, family, unit, direction, label, approx });

// Canonical order mirrors the backend METRICS list.
export const METRICS: MetricMeta[] = [
  // Scale
  M("assets_$000", "Total assets", "Scale", "usd000", "neutral", "Total assets ($000)"),
  M("net_loans_$000", "Net loans", "Scale", "usd000", "neutral", "Net loans ($000)"),
  M("deposits_$000", "Deposits", "Scale", "usd000", "neutral", "Deposits ($000)"),
  M("equity_$000", "Equity", "Scale", "usd000", "neutral", "Equity ($000)"),
  M("branches", "Branches", "Scale", "count", "neutral", "Branches"),
  M("employees", "Headcount", "Scale", "count", "neutral", "Headcount (FTE)"),
  // Growth
  M("asset_growth_yoy_pct", "Asset growth", "Growth", "pct", "higher", "Asset growth YoY %"),
  M("loan_growth_yoy_pct", "Loan growth", "Growth", "pct", "higher", "Loan growth YoY %"),
  M("deposit_growth_yoy_pct", "Deposit growth", "Growth", "pct", "higher", "Deposit growth YoY %"),
  // Profitability
  M("net_income_ytd_$000", "Net income YTD", "Profitability", "usd000", "neutral", "Net income YTD ($000)"),
  M("roa_pct", "ROA", "Profitability", "pct", "higher", "ROA %"),
  M("roa_pretax_pct", "Pre-tax ROA", "Profitability", "pct", "higher", "Pre-tax ROA %"),
  M("roe_pct", "ROE", "Profitability", "pct", "higher", "ROE %"),
  M("nim_pct", "NIM", "Profitability", "pct", "higher", "NIM %"),
  M("earning_asset_yield_pct", "Earning-asset yield", "Profitability", "pct", "higher", "Earning-asset yield %"),
  M("cost_of_funds_pct", "Cost of funds", "Profitability", "pct", "lower", "Cost of funding earning assets %"),
  M("loan_yield_pct_approx", "Loan yield", "Profitability", "pct", "higher", "Loan yield % (approx)", true),
  M("deposit_cost_pct_approx", "Deposit cost", "Profitability", "pct", "lower", "Deposit cost % (approx)", true),
  M("efficiency_pct", "Efficiency ratio", "Profitability", "pct", "lower", "Efficiency ratio %"),
  M("ppnr_to_assets_pct", "PPNR / assets", "Profitability", "pct", "higher", "PPNR / avg assets %"),
  M("nie_to_assets_pct", "NIE / assets", "Profitability", "pct", "lower", "Noninterest expense / avg assets %"),
  // Revenue mix
  M("nir_$000", "Noninterest income", "Revenue mix", "usd000", "neutral", "Noninterest income YTD ($000)"),
  M("nir_to_total_revenue_pct", "NIR / revenue", "Revenue mix", "pct", "higher", "NIR / total revenue %"),
  M("nir_to_assets_pct", "NIR / assets", "Revenue mix", "pct", "higher", "NIR / avg assets %"),
  // Balance-sheet mix
  M("loans_to_deposits_pct", "Loans / deposits", "Balance-sheet mix", "pct", "neutral", "Loans / deposits %"),
  M("loans_to_assets_pct", "Loans / assets", "Balance-sheet mix", "pct", "neutral", "Loans / assets %"),
  M("securities_to_assets_pct", "Securities / assets", "Balance-sheet mix", "pct", "neutral", "Securities / assets %"),
  M("uninsured_deposits_pct", "Uninsured deposits", "Balance-sheet mix", "pct", "lower", "Uninsured deposits / deposits %"),
  M("commercial_loan_pct", "C&I loans", "Balance-sheet mix", "pct", "neutral", "C&I loans % of gross"),
  M("cre_loan_pct", "CRE loans", "Balance-sheet mix", "pct", "neutral", "CRE loans % of gross (supervisory)"),
  M("cre_to_capital_pct", "CRE / capital", "Balance-sheet mix", "pct", "lower", "CRE loans / total RBC capital %"),
  M("mortgage_loan_pct", "1-4 family mortgage", "Balance-sheet mix", "pct", "neutral", "1-4 family mortgage % of gross"),
  // Productivity
  M("deposits_per_branch_$000", "Deposits / branch", "Productivity", "usd000", "higher", "Deposits per branch ($000)"),
  M("assets_per_employee_$000", "Assets / employee", "Productivity", "usd000", "higher", "Assets per employee ($000)"),
  // Asset quality
  M("npa_to_assets_pct", "NPA / assets", "Asset quality", "pct", "lower", "NPA / assets %"),
  M("nco_to_loans_pct", "NCO / loans", "Asset quality", "pct", "lower", "Net charge-offs / loans %"),
  M("allowance_to_loans_pct", "Allowance / loans", "Asset quality", "pct", "neutral", "Allowance / gross loans %"),
  // Capital
  M("cet1_pct", "CET1", "Capital", "pct", "higher", "CET1 %"),
  M("tier1_rbc_pct", "Tier 1 RBC", "Capital", "pct", "higher", "Tier 1 RBC %"),
  M("total_rbc_pct", "Total RBC", "Capital", "pct", "higher", "Total RBC %"),
  M("leverage_pct", "Leverage", "Capital", "pct", "higher", "Leverage %"),
  M("equity_to_assets_pct", "Equity / assets", "Capital", "pct", "higher", "Equity / assets %"),
  M("tce_to_ta_pct", "TCE / TA", "Capital", "pct", "higher", "Tangible common equity / tangible assets %"),
  M("rotce_pct", "ROTCE", "Capital", "pct", "higher", "Return on tangible common equity %"),
];

const META_BY_KEY: Record<string, MetricMeta> = Object.fromEntries(
  METRICS.map((m) => [m.key, m]),
);

export function metaFor(key: string): MetricMeta {
  return (
    META_BY_KEY[key] ?? {
      key,
      label: key,
      short: key,
      family: "Profitability",
      unit: "pct",
      direction: "neutral",
    }
  );
}

export function metricsByFamily(): { family: Family; metrics: MetricMeta[] }[] {
  return FAMILIES.map((family) => ({
    family,
    metrics: METRICS.filter((m) => m.family === family),
  }));
}

// ---- formatting -----------------------------------------------------------

export function formatValue(key: string, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const { unit } = metaFor(key);
  if (unit === "usd000") return formatUsd000(value);
  if (unit === "count") return value.toLocaleString("en-US");
  return `${value.toFixed(2)}%`;
}

export function formatUsd000(value: number): string {
  // value is in thousands of dollars.
  const abs = Math.abs(value);
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}B`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(1)}M`;
  return `$${Math.round(value).toLocaleString("en-US")}K`;
}

export function formatCompact(key: string, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const { unit } = metaFor(key);
  if (unit === "usd000") return formatUsd000(value);
  if (unit === "count") {
    return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`;
  }
  return `${value.toFixed(value < 10 ? 2 : 1)}%`;
}

// ---- direction-aware reading ----------------------------------------------

export type Tone = "good" | "bad" | "neutral";

/** Percentile re-expressed so that higher is always better (0..100). */
export function goodnessPercentile(
  key: string,
  percentile: number | null | undefined,
): number | null {
  if (percentile === null || percentile === undefined) return null;
  const { direction } = metaFor(key);
  if (direction === "lower") return 100 - percentile;
  return percentile;
}

/** Tone for a metric given its raw percentile, respecting direction. */
export function toneForPercentile(
  key: string,
  percentile: number | null | undefined,
): Tone {
  const { direction } = metaFor(key);
  if (direction === "neutral" || percentile === null || percentile === undefined) {
    return "neutral";
  }
  const g = goodnessPercentile(key, percentile);
  if (g === null) return "neutral";
  if (g >= 67) return "good";
  if (g <= 33) return "bad";
  return "neutral";
}

/** Human label for where the target sits, direction-aware. */
export function positionLabel(
  key: string,
  percentile: number | null | undefined,
): string {
  if (percentile === null || percentile === undefined) return "n/a";
  const ord = ordinal(percentile);
  return `${ord} pct of peers`;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
