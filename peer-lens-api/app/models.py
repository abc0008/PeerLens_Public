"""Pydantic models — the single contract for three consumers.

1. Anthropic structured outputs: AnalyticalTakeaways is passed to
   client.beta.messages.parse(output_format=...) so the synthesis call returns a
   validated object.
2. FastAPI response models: every endpoint declares these as response_model, so
   responses are validated and the OpenAPI schema is generated for the frontend.
3. Frontend types: generate TypeScript from /openapi.json (openapi-typescript) so
   the React app never drifts from the backend.

Ordering note: structured outputs emit REQUIRED properties first, then optional.
AnalyticalTakeaways marks every field required so the streamed panel arrives in
order (headline -> findings -> watch_items -> caveats -> chart_specs).
"""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


# ----------------------------------------------------------------------------
# Requests
# ----------------------------------------------------------------------------

class ResolveRequest(BaseModel):
    cert: Optional[str] = Field(default=None, description="FDIC certificate number")
    name: Optional[str] = Field(default=None, description="Bank name (fuzzy)")
    auto_pick_largest: bool = Field(
        default=False, description="On ambiguous name, take the largest by assets"
    )


class PeerSetRequest(BaseModel):
    target_cert: str
    count: int = Field(default=11, ge=2, le=20)
    band_low: float = Field(default=0.5, gt=0)
    band_high: float = Field(default=2.0, gt=0)
    include_certs: list[str] = Field(default_factory=list)
    exclude_certs: list[str] = Field(default_factory=list)


class ComparisonRequest(BaseModel):
    target_cert: str
    peer_certs: list[str]
    as_of: Optional[str] = Field(default=None, description="REPDTE YYYYMMDD; default latest")


class SynthesizeRequest(BaseModel):
    """The app passes the computed comparison straight through to synthesis."""
    target: "TargetSummary"
    stats: list["MetricStat"]
    peer_names: list[str]
    as_of: Optional[str] = None


# ----------------------------------------------------------------------------
# Peer set (Stage B output)
# ----------------------------------------------------------------------------

class TargetSummary(BaseModel):
    cert: str
    name: str
    state: Optional[str] = None
    fed_district: Optional[str] = None
    fed_district_name: Optional[str] = None
    assets_000: float = Field(alias="assets_$000")
    specialization: Optional[str] = None
    charter_class: Optional[str] = None
    holdco_rssd: Optional[str] = None
    holdco_name: Optional[str] = None

    model_config = {"populate_by_name": True}


class PeerBank(BaseModel):
    cert: str
    name: str
    state: Optional[str] = None
    fed_district: Optional[str] = None
    assets_000: float = Field(alias="assets_$000")
    deposits_000: float = Field(default=0, alias="deposits_$000")
    branches: int = 0
    specialization: Optional[str] = None
    proximity_score: Optional[float] = None
    forced_by_user: bool = False
    selection_reason: Optional[str] = None

    model_config = {"populate_by_name": True}


class DroppedOutlier(BaseModel):
    cert: str
    name: str
    state: Optional[str] = None
    assets_000: float = Field(default=0, alias="assets_$000")
    specialization: Optional[str] = None
    dropped_reason: Optional[str] = None

    model_config = {"populate_by_name": True}


class PeerSetResponse(BaseModel):
    target: TargetSummary
    requested_count: int
    peers: list[PeerBank]
    dropped_outliers: list[DroppedOutlier]


class AmbiguousTargetResponse(BaseModel):
    detail: Literal["ambiguous_target"] = "ambiguous_target"
    name: str
    candidates: list[TargetSummary]


# ----------------------------------------------------------------------------
# Comparison (Stage C output) — numbers computed in Python, never by the model
# ----------------------------------------------------------------------------

class MetricStat(BaseModel):
    metric_key: str
    metric_label: str
    target_value: Optional[float] = None
    peer_min: Optional[float] = None
    peer_median: Optional[float] = None
    peer_max: Optional[float] = None
    target_percentile: Optional[int] = Field(
        default=None, alias="target_percentile_vs_peers",
        description="0-100; share of peers the target exceeds",
    )

    model_config = {"populate_by_name": True}


class BankRecord(BaseModel):
    """Per-bank metric snapshot for the as-of period.

    Additive to the original contract: lets the dashboard render genuinely
    per-bank views (quadrant scatter, distribution dots, grouped bars) instead of
    only target-vs-aggregate. `values` maps each metric_key -> value (or null).
    """
    cert: str
    name: Optional[str] = None
    is_target: bool = False
    period: Optional[str] = None
    values: dict[str, Optional[float]] = Field(default_factory=dict)


class TrendPoint(BaseModel):
    period: str
    value: float


class ComparisonResponse(BaseModel):
    target_cert: str
    as_of: Optional[str] = None
    n_banks: int
    stats: list[MetricStat]
    warnings: list[str] = Field(default_factory=list)
    # Additive, backward-compatible extras (default empty):
    records: list[BankRecord] = Field(default_factory=list)
    target_trend: dict[str, list[TrendPoint]] = Field(
        default_factory=dict,
        description="Target-only recent history per key metric (chronological)",
    )


# ----------------------------------------------------------------------------
# Synthesis (Stage D output) — Anthropic structured output.
# All fields REQUIRED so property ordering is deterministic for streaming.
# ----------------------------------------------------------------------------

class Finding(BaseModel):
    claim: str = Field(description="The takeaway in one sentence")
    figures: list[str] = Field(
        description="Exact values/percentiles cited; each must exist in the stats payload"
    )
    mechanism: str = Field(description="The causal 'why' behind the claim")


class WatchItem(BaseModel):
    label: str
    figures: list[str]
    rationale: str


class ChartSpec(BaseModel):
    type: Literal[
        "percentile_strip", "quadrant_scatter", "distribution_box",
        "trend_small_multiple", "capital_quality_grouped",
    ]
    x_metric: str
    y_metric: Optional[str] = None
    highlight_target: bool = True


class AnalyticalTakeaways(BaseModel):
    headline: str = Field(description="1-2 sentences: where the bank fundamentally stands")
    findings: list[Finding] = Field(description="3-5 mechanism-level findings")
    watch_items: list[WatchItem] = Field(description="Concentration, capital, funding risks")
    caveats: list[str] = Field(description="As-of, approximate metrics, basis, AOCI note")
    chart_specs: list[ChartSpec] = Field(description="3-5 charts the UI should render")


# Resolve forward references
SynthesizeRequest.model_rebuild()
