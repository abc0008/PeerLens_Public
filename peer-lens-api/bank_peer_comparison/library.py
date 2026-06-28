#!/usr/bin/env python3
"""Library API for the bank-peer-comparison skill.

This is the entry point an application (e.g. a FastAPI backend) imports. It wraps
the skill's validated logic in clean, file-free functions that return plain
Python data structures and raise exceptions (never SystemExit, never print) so a
server can handle errors normally.

The metric math is unchanged: this module orchestrates the same `resolve_target`,
`build_peer_set`, `pull_history`, `pick_period`, `compute_metrics`, and the same
percentile/stats logic used by the CLI. The only difference is plumbing.

Data layer: every network call routes through `fdic_fetch.get_json`. Install your
own cached/async-backed fetcher once with `fdic_fetch.set_fetcher(fn)` before
calling anything here, and the whole skill uses it.

Typical app usage:

    from bank_peer_comparison import fdic_fetch, library

    fdic_fetch.set_fetcher(my_cached_sync_fetcher)   # once, at startup

    target = library.resolve(cert="8728")            # or name="Arvest Bank"
    peers  = library.build_peers(target, count=11)
    result = library.build_comparison(target, peers["peers"], as_of=None)
    # result -> {"records": [...], "stats": [...], "long": [...], "as_of": ...}
"""

from __future__ import annotations

from typing import Any

try:
    from . import build_peer_set as _bps
    from . import build_comparison as _bc
except ImportError:  # pragma: no cover - direct script context
    import build_peer_set as _bps
    import build_comparison as _bc


class TargetNotFound(Exception):
    """Raised when no active institution matches the given cert/name."""


class AmbiguousTarget(Exception):
    """Raised when a name matches several institutions; carries the candidates."""

    def __init__(self, name: str, matches: list[dict[str, Any]]):
        self.name = name
        self.matches = matches
        super().__init__(
            f'"{name}" matched {len(matches)} institutions; specify a CERT.'
        )


def resolve(cert: str | None = None, name: str | None = None,
            *, auto_pick_largest: bool = False) -> dict[str, Any]:
    """Resolve a target bank to its FDIC institution record.

    Unlike the CLI's resolve_target (which SystemExits / auto-picks the largest
    and prints a note), this raises typed exceptions so the app can drive
    disambiguation UX:
      - TargetNotFound if nothing matches.
      - AmbiguousTarget (with .matches) if a name hits multiple institutions and
        auto_pick_largest is False.
    """
    if cert:
        rec = _bps.get_one(f"CERT:{cert} AND ACTIVE:1")
        if rec:
            return rec
        raise TargetNotFound(f"No active institution for CERT {cert}.")
    if name:
        rec = _bps.get_one(f'NAME:"{name}" AND ACTIVE:1')
        if rec:
            return rec
        matches = _bps.search_by_name(name)
        if not matches:
            raise TargetNotFound(f'No active institution matching name "{name}".')
        if len(matches) > 1 and not auto_pick_largest:
            matches.sort(key=lambda r: float(r.get("ASSET") or 0), reverse=True)
            raise AmbiguousTarget(name, matches)
        matches.sort(key=lambda r: float(r.get("ASSET") or 0), reverse=True)
        return matches[0]
    raise ValueError("Provide cert or name.")


def build_peers(target: dict[str, Any], count: int = 11,
                band_low: float = 0.5, band_high: float = 2.0,
                include_certs: list[str] | None = None,
                exclude_certs: list[str] | None = None) -> dict[str, Any]:
    """Build the peer set. Returns {target, peers, dropped_outliers, requested_count}.

    Pure orchestration over the validated build_peer_set(); no files written.
    """
    rows, screen_filter, outliers = _bps.build_peer_set(
        target, count, band_low, band_high,
        [str(c) for c in (include_certs or [])],
        [str(c) for c in (exclude_certs or [])],
    )
    return {
        "target": _target_summary(target),
        "requested_count": count,
        "band_low": band_low,
        "band_high": band_high,
        "screen_filter": screen_filter,
        "peers": rows,
        "dropped_outliers": outliers,
    }


def build_comparison(target: dict[str, Any], peers: list[dict[str, Any]],
                     as_of: str | None = None) -> dict[str, Any]:
    """Pull financials for target + peers, compute metrics and percentile stats.

    Returns:
      {
        "as_of": "YYYYMMDD",
        "records": [ per-bank metric dict, ... ],   # includes is_target flag
        "stats":   [ per-metric percentile dict, ... ],
        "long":    [ tidy bank-metric rows for Power BI / charts ],
        "metrics": [ (key, label), ... ],            # canonical order + labels
        "warnings": [ "no period for ...", ... ],
      }

    Mirrors the CLI's compute + stats logic exactly. compute_metrics is the
    validated core; this function only fans out the per-bank pulls and assembles
    the percentile table (percentile = share of peers strictly below target).
    """
    members = [{"cert": str(target.get("CERT")), "name": target.get("NAME"),
                "is_target": True}]
    members += [{"cert": p["cert"], "name": p["name"], "is_target": False}
                for p in peers]

    records: list[dict[str, Any]] = []
    warnings: list[str] = []
    for m in members:
        rows = _bc.pull_history(m["cert"])
        cur = _bc.pick_period(rows, as_of)
        if cur is None:
            warnings.append(f"no period for {m['name']} (CERT {m['cert']})")
            continue
        rec = _bc.compute_metrics(rows, cur)
        rec["is_target"] = m["is_target"]
        records.append(rec)

    target_rec = next((r for r in records if r["is_target"]), None)
    peer_recs = [r for r in records if not r["is_target"]]

    stats = []
    for key, label in _bc.METRICS:
        vals = sorted(v for v in (r.get(key) for r in peer_recs) if v is not None)
        if not vals:
            continue
        median = vals[len(vals) // 2]
        tv = target_rec.get(key) if target_rec else None
        rank = None
        if tv is not None:
            below = sum(1 for v in vals if v < tv)
            rank = round(below / len(vals) * 100)
        stats.append({
            "metric_key": key, "metric_label": label, "target_value": tv,
            "peer_min": vals[0], "peer_median": median, "peer_max": vals[-1],
            "target_percentile_vs_peers": rank,
        })

    long_rows = []
    for rec in records:
        for key, label in _bc.METRICS:
            long_rows.append({
                "cert": rec["cert"], "name": rec["name"],
                "is_target": rec["is_target"], "period": rec["period"],
                "metric_key": key, "metric_label": label, "value": rec.get(key),
            })

    return {
        "as_of": as_of or (target_rec["period"] if target_rec else None),
        "records": records,
        "stats": stats,
        "long": long_rows,
        "metrics": list(_bc.METRICS),
        "warnings": warnings,
    }


def analyze(cert: str | None = None, name: str | None = None,
            count: int = 11, as_of: str | None = None,
            include_certs: list[str] | None = None,
            exclude_certs: list[str] | None = None,
            auto_pick_largest: bool = False) -> dict[str, Any]:
    """One-call convenience: resolve -> peers -> comparison.

    Raises TargetNotFound / AmbiguousTarget like resolve(). For apps that want to
    drive each stage separately (e.g. let the user edit the peer set before
    running the comparison), call resolve / build_peers / build_comparison
    directly instead.
    """
    target = resolve(cert=cert, name=name, auto_pick_largest=auto_pick_largest)
    peers = build_peers(target, count=count,
                        include_certs=include_certs, exclude_certs=exclude_certs)
    comparison = build_comparison(target, peers["peers"], as_of=as_of)
    return {"target": peers["target"], "peer_set": peers, "comparison": comparison}


def _target_summary(target: dict[str, Any]) -> dict[str, Any]:
    return {
        "cert": str(target.get("CERT")),
        "name": target.get("NAME"),
        "state": target.get("STALP"),
        "fed_district": str(target.get("FED", "")).zfill(2),
        "fed_district_name": target.get("FEDDESC"),
        "assets_$000": float(target.get("ASSET") or 0),
        "specialization": target.get("SPECGRPN"),
        "charter_class": target.get("BKCLASS"),
        "holdco_rssd": target.get("RSSDHCR"),
        "holdco_name": target.get("NAMEHCR"),
    }
