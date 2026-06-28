"""Peer Lens API — FastAPI backend.

Wires together:
- the bank-peer-comparison skill (imported as a library, run server-side where
  FDIC is reachable),
- the async FDIC data layer (concurrent pre-warm + cache, injected into the
  skill's fetcher seam),
- the advisor-backed synthesis call.

Pipeline (mirrors the skill's stages):
  POST /resolve-target  -> Stage A
  POST /peer-set        -> Stage B
  POST /comparison      -> Stage C  (pre-warms FDIC concurrently, then computes)
  POST /synthesize      -> Stage D  (the one LLM call; advisor tool)

Run: uvicorn app.main:app --reload
"""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

# The skill, imported as a library. (Install it on the path; see README.)
from bank_peer_comparison import fdic_fetch, library
from bank_peer_comparison.build_comparison import (
    FIN_FIELDS,
    METRICS,
    compute_metrics,
    pick_period,
    pull_history,
)

from .fdic_client import AsyncFDICClient, financials_history_url
from .models import (
    AmbiguousTargetResponse,
    AnalyticalTakeaways,
    BankRecord,
    ComparisonRequest,
    ComparisonResponse,
    DroppedOutlier,
    MetricStat,
    PeerBank,
    PeerSetRequest,
    PeerSetResponse,
    ResolveRequest,
    SynthesizeRequest,
    TargetSummary,
    TrendPoint,
)
from .synthesis import synthesize

app = FastAPI(title="Peer Lens API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # the Next.js dev server
    allow_methods=["*"],
    allow_headers=["*"],
)

# One shared async client / cache for the process; inject its sync bridge into
# the skill so every FDIC call the skill makes is cached.
fdic = AsyncFDICClient()
fdic_fetch.set_fetcher(fdic.sync_fetcher)


@app.post("/resolve-target", response_model=TargetSummary)
def resolve_target(req: ResolveRequest):
    """Stage A: resolve a target bank. Returns 409 with candidates on ambiguity."""
    try:
        rec = library.resolve(cert=req.cert, name=req.name,
                              auto_pick_largest=req.auto_pick_largest)
    except library.TargetNotFound as e:
        raise HTTPException(status_code=404, detail=str(e))
    except library.AmbiguousTarget as e:
        candidates = [library._target_summary(m) for m in e.matches[:6]]
        payload = AmbiguousTargetResponse(
            name=e.name,
            candidates=[TargetSummary.model_validate(c) for c in candidates],
        )
        # Serialize by alias so candidates carry assets_$000 (consistent with the
        # 200 TargetSummary path and the generated TS types).
        raise HTTPException(status_code=409, detail=payload.model_dump(by_alias=True))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return TargetSummary.model_validate(library._target_summary(rec))


@app.post("/peer-set", response_model=PeerSetResponse)
def peer_set(req: PeerSetRequest):
    """Stage B: build the defensible peer set with the sweep/trust outlier screen."""
    try:
        target = library.resolve(cert=req.target_cert)
    except library.TargetNotFound as e:
        raise HTTPException(status_code=404, detail=str(e))
    peers = library.build_peers(
        target, count=req.count, band_low=req.band_low, band_high=req.band_high,
        include_certs=req.include_certs, exclude_certs=req.exclude_certs,
    )
    return PeerSetResponse(
        target=TargetSummary.model_validate(peers["target"]),
        requested_count=peers["requested_count"],
        peers=[PeerBank.model_validate(p) for p in peers["peers"]],
        dropped_outliers=[DroppedOutlier.model_validate(o)
                          for o in peers["dropped_outliers"]],
    )


@app.post("/comparison", response_model=ComparisonResponse)
async def comparison(req: ComparisonRequest):
    """Stage C: pull financials for target + peers CONCURRENTLY, then compute.

    The concurrency lives here, at the HTTP layer: we pre-warm the cache with all
    bank-history URLs in parallel, then run the skill's (synchronous) compute over
    the now-cached data.
    """
    all_certs = [req.target_cert, *req.peer_certs]
    urls = [financials_history_url(c, FIN_FIELDS) for c in all_certs]
    await fdic.prewarm(urls)  # concurrent fan-out + cache

    try:
        target = library.resolve(cert=req.target_cert)
    except library.TargetNotFound as e:
        raise HTTPException(status_code=404, detail=str(e))

    peers = [{"cert": c, "name": c} for c in req.peer_certs]  # names filled by compute
    result = library.build_comparison(target, peers, as_of=req.as_of)

    # Additive: per-bank records (for scatter / distribution / grouped views).
    records = [
        BankRecord(
            cert=str(r.get("cert")),
            name=r.get("name"),
            is_target=bool(r.get("is_target")),
            period=r.get("period"),
            values={key: r.get(key) for key, _ in METRICS},
        )
        for r in result["records"]
    ]

    # Additive: target-only recent trend, from history already pulled/cached above.
    target_trend = _build_target_trend(req.target_cert, result["as_of"])

    return ComparisonResponse(
        target_cert=req.target_cert,
        as_of=result["as_of"],
        n_banks=len(result["records"]),
        stats=[MetricStat.model_validate(s) for s in result["stats"]],
        warnings=result["warnings"],
        records=records,
        target_trend=target_trend,
    )


# Curated key metrics for the small-multiple trend sparklines.
_TREND_KEYS = [
    "roa_pct", "roe_pct", "rotce_pct", "nim_pct", "efficiency_pct",
    "cost_of_funds_pct", "nir_to_total_revenue_pct", "cet1_pct",
    "tce_to_ta_pct", "npa_to_assets_pct", "nco_to_loans_pct", "loan_growth_yoy_pct",
]


def _build_target_trend(target_cert: str, as_of: str | None, periods_back: int = 8):
    """Target-only history per key metric (chronological). Uses cached FDIC pulls."""
    try:
        rows = pull_history(target_cert)
    except Exception:  # noqa: BLE001
        return {}
    if not rows:
        return {}
    period_ids = sorted({r["REPDTE"] for r in rows})
    if as_of:
        period_ids = [p for p in period_ids if p <= as_of]
    recent = period_ids[-periods_back:]
    series: dict[str, list[TrendPoint]] = {k: [] for k in _TREND_KEYS}
    for pid in recent:
        prow = pick_period(rows, pid)
        if prow is None:
            continue
        rec = compute_metrics(rows, prow)
        for k in _TREND_KEYS:
            v = rec.get(k)
            if v is not None:
                series[k].append(TrendPoint(period=pid, value=float(v)))
    return {k: v for k, v in series.items() if len(v) >= 2}


@app.post("/synthesize", response_model=AnalyticalTakeaways)
def synthesize_endpoint(req: SynthesizeRequest):
    """Stage D: advisor-backed analytical takeaways (the only LLM call)."""
    try:
        return synthesize(req.target, req.stats, req.peer_names, req.as_of)
    except KeyError:
        raise HTTPException(status_code=500, detail="ANTHROPIC_API_KEY not configured")


@app.get("/health")
def health():
    return {"status": "ok"}
