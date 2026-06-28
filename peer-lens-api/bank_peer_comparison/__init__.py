"""bank-peer-comparison — defensible peer sets and comparative financials for US banks.

Two ways to use this package:

CLI / Claude.ai (network in the sandbox):
    python scripts/build_peer_set.py --target-cert 8728
    python scripts/build_comparison.py --peer-set peer_set.json

Embedded in an application (you provide the data layer):
    from bank_peer_comparison import fdic_fetch, library
    fdic_fetch.set_fetcher(my_cached_sync_fetcher)   # optional; defaults to urllib
    result = library.analyze(cert="8728", count=11)

The metric math (compute_metrics, proximity, the sweep/trust outlier screen,
percentile stats) is identical across both paths; only the fetch + I/O plumbing
differs. See references/api_integration.md for the full embedding guide,
including the important note that API code-execution containers have no network
(so an app imports this logic as a library rather than loading it as a container
Skill).
"""

from . import fdic_fetch, library
from .library import (
    analyze,
    build_comparison,
    build_peers,
    resolve,
    AmbiguousTarget,
    TargetNotFound,
)

__all__ = [
    "fdic_fetch",
    "library",
    "analyze",
    "build_comparison",
    "build_peers",
    "resolve",
    "AmbiguousTarget",
    "TargetNotFound",
]

__version__ = "1.1.0"
