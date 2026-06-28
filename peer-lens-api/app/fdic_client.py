"""Async FDIC data layer.

The skill's logic calls a synchronous `fdic_fetch.get_json(url) -> dict`. This
module provides a fast, cached implementation and bridges it into that seam.

Design (per DATA_LAYER.md):
- Parallelize per-bank FDIC pulls with asyncio + a bounded semaphore. The work is
  HTTP I/O, so we parallelize at the HTTP layer — NOT via model tool-use/sub-agents.
- Cache responses. FDIC quarterly data is immutable once filed, so caching on the
  exact request URL (which encodes CERT + fields + sort) is safe; we use a short
  TTL so the most-recent, still-revisable quarter refreshes.
- Bridge: the skill's functions are synchronous and call get_json() one URL at a
  time. We pre-warm the cache by fetching the URLs the skill will need
  concurrently, then the injected sync fetcher serves them from cache instantly.
  For URLs not pre-warmed, the sync fetcher falls back to a blocking fetch.

In production, swap the in-process cache for Redis and pre-warm in the endpoint
before invoking the skill so the whole peer pull happens concurrently.
"""

from __future__ import annotations

import asyncio
import time
import urllib.request
from typing import Any

import httpx

USER_AGENT = "peer-lens/1.0 (bank-peer-comparison)"
_MAX_CONCURRENCY = 8
_DEFAULT_TTL_SECONDS = 60 * 60 * 6  # 6h; closed quarters could cache far longer


class FDICCache:
    """Tiny TTL cache keyed on the full request URL.

    The URL encodes CERT, field set, sort, and limit, so it is a precise key for
    an immutable quarterly response. Replace with Redis in production.
    """

    def __init__(self, ttl: int = _DEFAULT_TTL_SECONDS):
        self._store: dict[str, tuple[float, dict[str, Any]]] = {}
        self._ttl = ttl

    def get(self, url: str) -> dict[str, Any] | None:
        hit = self._store.get(url)
        if not hit:
            return None
        ts, value = hit
        if time.time() - ts > self._ttl:
            self._store.pop(url, None)
            return None
        return value

    def put(self, url: str, value: dict[str, Any]) -> None:
        self._store[url] = (time.time(), value)


class AsyncFDICClient:
    """Concurrent FDIC fetcher with a bounded semaphore and shared cache."""

    def __init__(self, cache: FDICCache | None = None,
                 max_concurrency: int = _MAX_CONCURRENCY):
        self.cache = cache or FDICCache()
        self._sem = asyncio.Semaphore(max_concurrency)

    async def fetch_one(self, client: httpx.AsyncClient, url: str) -> dict[str, Any]:
        cached = self.cache.get(url)
        if cached is not None:
            return cached
        async with self._sem:
            resp = await client.get(url, headers={"User-Agent": USER_AGENT}, timeout=30)
            resp.raise_for_status()
            data = resp.json()
        self.cache.put(url, data)
        return data

    async def prewarm(self, urls: list[str]) -> None:
        """Fetch many URLs concurrently into the cache.

        Call this with every URL the skill will request for a given analysis
        (one per bank), so the subsequent synchronous skill run is cache-served.
        """
        urls = [u for u in dict.fromkeys(urls) if self.cache.get(u) is None]
        if not urls:
            return
        async with httpx.AsyncClient() as client:
            await asyncio.gather(
                *(self.fetch_one(client, u) for u in urls),
                return_exceptions=True,  # a single bank failing must not sink the batch
            )

    # ----- the synchronous seam the skill calls -----

    def sync_fetcher(self, url: str) -> dict[str, Any]:
        """Injected into fdic_fetch.set_fetcher().

        Serves from cache if pre-warmed; otherwise does a blocking fetch (and
        caches it). Kept synchronous because the skill is sync and framework-
        agnostic; pre-warming is what makes the hot path concurrent.
        """
        cached = self.cache.get(url)
        if cached is not None:
            return cached
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=30) as resp:
            import json
            data = json.load(resp)
        self.cache.put(url, data)
        return data


# ---------------------------------------------------------------------------
# URL builders mirroring what the skill requests, so we can pre-warm precisely.
# ---------------------------------------------------------------------------

FDIC_FINANCIALS = "https://api.fdic.gov/banks/financials"


def financials_history_url(cert: str, fin_fields: list[str], limit: int = 24) -> str:
    import urllib.parse
    params = urllib.parse.urlencode({
        "filters": f"CERT:{cert}",
        "fields": ",".join(fin_fields),
        "sort_by": "REPDTE", "sort_order": "DESC",
        "limit": str(limit), "format": "json",
    })
    return f"{FDIC_FINANCIALS}?{params}"
