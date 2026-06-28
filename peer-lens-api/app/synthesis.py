"""Synthesis service — analytical takeaways (the only LLM call).

Design (per API_INTEGRATION.md): pair a Sonnet 4.6 executor with an Opus 4.8
advisor (advisor tool, beta header) and constrain the final answer to the
AnalyticalTakeaways Pydantic schema via structured outputs.

Reality of this environment: the advisor-tool beta (`advisor-tool-2026-03-01`,
tool type `advisor_20260301`, `output_config`/adaptive thinking) is an emerging
capability that is slow/uncertain on the installed SDK. To keep `/synthesize`
reliable for the frontend, this module:

  * Primary path  — a standard structured tool-use call against
    `claude-sonnet-4-6` that returns a validated `AnalyticalTakeaways`. Fast,
    deterministic shape, honors the full correctness contract.
  * Advisor path  — the spec's advisor-backed `beta.messages.parse` wiring,
    used when `PEERLENS_USE_ADVISOR=1`, with graceful fallback to the primary
    path on any error.

Correctness contract (both paths): numbers are computed in Python upstream; the
model receives the validated stats and writes prose + chart specs only, and
every claim must cite a value present in the payload.
"""

from __future__ import annotations

import json
import os

import anthropic

from .models import AnalyticalTakeaways, MetricStat, TargetSummary

EXECUTOR_MODEL = "claude-sonnet-4-6"
ADVISOR_MODEL = "claude-opus-4-8"
ADVISOR_BETA = "advisor-tool-2026-03-01"

ADVISOR_NUDGE = (
    "(Advisor: keep guidance under 120 words — I need the sharp insight, "
    "not a full plan.)"
)

SYNTHESIS_SYSTEM_PROMPT = """\
You are a bank financial analyst writing peer-comparison takeaways for a CFO. You
receive pre-computed regulatory figures (FDIC Call Report-derived, bank-level) for a
target bank and its peer set. Your job is interpretation, not calculation.

Hard rules:
- Every claim must cite a specific value present in the stats payload. If a number is
  not in the payload, you may not assert it. Never fabricate or estimate a figure.
- Percentile describes position, not virtue. Efficiency ratio, cost of funds,
  NIE/assets, deposit cost, and charge-off ratios are BETTER when lower. Read each
  metric in its correct direction.
- Explain mechanisms, don't restate metrics. "ROA is 0th percentile" is a fact;
  "ROA lags because NIE/assets is 100th percentile despite cheaper funding" is a
  takeaway. Always reach for the second.

Produce the structured schema:
- headline: 1-2 sentences on where the bank fundamentally stands.
- findings: 3-5 items, each { claim, figures[], mechanism }. figures are the exact
  values/percentiles you cite; mechanism is the causal "why."
- watch_items: risks worth flagging — CRE/capital concentration, capital thinness
  (TCE/TA), uninsured-deposit share — each with the figures and a one-line rationale.
- caveats: as-of period, approximate metrics (loan yield, deposit cost), bank-level
  basis, and the AOCI note if CET1 dispersion across the set is wide.
- chart_specs: 3-5 chart requests the UI should render (type must be one of
  percentile_strip, quadrant_scatter, distribution_box, trend_small_multiple,
  capital_quality_grouped; reference metric keys from the payload; highlight the
  target).

Write tight, direct, opinionated prose. No hedging, no filler, no metric dumps.
"""

_TAKEAWAYS_TOOL_NAME = "emit_takeaways"


def _client() -> anthropic.Anthropic:
    # Reads ANTHROPIC_API_KEY from the environment. Never expose it to the browser.
    # Bounded timeout + limited retries so /synthesize can never hang the frontend.
    return anthropic.Anthropic(
        api_key=os.environ["ANTHROPIC_API_KEY"],
        timeout=float(os.environ.get("PEERLENS_SYNTH_TIMEOUT", "120")),
        max_retries=1,
    )


def _build_user_content(target: TargetSummary, stats: list[MetricStat],
                        peer_names: list[str], as_of: str | None,
                        advisor: bool = False) -> str:
    # Serialize the computed stats compactly; the model reads, never recomputes.
    stats_payload = [
        {
            "metric": s.metric_label,
            "key": s.metric_key,
            "target": s.target_value,
            "peer_min": s.peer_min,
            "peer_median": s.peer_median,
            "peer_max": s.peer_max,
            "target_percentile": s.target_percentile,
        }
        for s in stats
    ]
    spec = target.specialization or "n/a"
    head = f"{ADVISOR_NUDGE}\n\n" if advisor else ""
    tail = (
        "Produce the analytical takeaways as the structured schema. Consult the "
        "advisor once on the peer set's defensibility and once on the non-obvious "
        "takeaways before writing the final findings."
        if advisor
        else "Produce the analytical takeaways using the emit_takeaways tool."
    )
    return (
        f"{head}"
        f"<target>{target.name} (CERT {target.cert}, "
        f"${target.assets_000 / 1e6:.1f}B, {spec})</target>\n"
        f"<as_of>{as_of}</as_of>\n"
        f"<peer_set>{', '.join(peer_names)}</peer_set>\n"
        f"<stats>{json.dumps(stats_payload)}</stats>\n\n"
        f"{tail}"
    )


def _synthesize_standard(client: anthropic.Anthropic, target: TargetSummary,
                         stats: list[MetricStat], peer_names: list[str],
                         as_of: str | None) -> AnalyticalTakeaways:
    """Reliable structured-output path via forced tool use."""
    tool = {
        "name": _TAKEAWAYS_TOOL_NAME,
        "description": "Emit the structured CFO-grade peer-analysis takeaways.",
        "input_schema": AnalyticalTakeaways.model_json_schema(),
    }
    resp = client.messages.create(
        model=EXECUTOR_MODEL,
        max_tokens=4096,
        system=SYNTHESIS_SYSTEM_PROMPT,
        tools=[tool],
        tool_choice={"type": "tool", "name": _TAKEAWAYS_TOOL_NAME},
        messages=[{
            "role": "user",
            "content": _build_user_content(target, stats, peer_names, as_of),
        }],
    )
    for block in resp.content:
        if getattr(block, "type", None) == "tool_use" and block.name == _TAKEAWAYS_TOOL_NAME:
            return AnalyticalTakeaways.model_validate(block.input)
    raise RuntimeError("model did not return the emit_takeaways tool call")


def _synthesize_advisor(client: anthropic.Anthropic, target: TargetSummary,
                        stats: list[MetricStat], peer_names: list[str],
                        as_of: str | None) -> AnalyticalTakeaways:
    """Spec's advisor-backed path (Sonnet executor + Opus advisor)."""
    response = client.beta.messages.parse(
        model=EXECUTOR_MODEL,
        max_tokens=4096,
        betas=[ADVISOR_BETA],
        output_config={"effort": "high"},
        thinking={"type": "adaptive"},
        tools=[{
            "type": "advisor_20260301",
            "name": "advisor",
            "model": ADVISOR_MODEL,
            "max_tokens": 2048,
        }],
        system=SYNTHESIS_SYSTEM_PROMPT,
        messages=[{
            "role": "user",
            "content": _build_user_content(target, stats, peer_names, as_of, advisor=True),
        }],
        output_format=AnalyticalTakeaways,
    )
    return response.parsed_output


def synthesize(target: TargetSummary, stats: list[MetricStat],
               peer_names: list[str], as_of: str | None) -> AnalyticalTakeaways:
    """Run synthesis and return validated takeaways.

    Defaults to the reliable structured path. Set PEERLENS_USE_ADVISOR=1 to use
    the advisor-tool wiring (with automatic fallback if the beta is unavailable).
    """
    client = _client()
    if os.environ.get("PEERLENS_USE_ADVISOR", "").lower() in ("1", "true", "yes"):
        try:
            return _synthesize_advisor(client, target, stats, peer_names, as_of)
        except Exception:  # noqa: BLE001 — advisor beta may be unavailable; degrade gracefully
            pass
    return _synthesize_standard(client, target, stats, peer_names, as_of)


def synthesize_dict(target: dict, stats: list[dict], peer_names: list[str],
                    as_of: str | None) -> AnalyticalTakeaways:
    """Convenience wrapper for plain dicts (e.g. straight from library output)."""
    return synthesize(
        TargetSummary.model_validate(target),
        [MetricStat.model_validate(s) for s in stats],
        peer_names,
        as_of,
    )
