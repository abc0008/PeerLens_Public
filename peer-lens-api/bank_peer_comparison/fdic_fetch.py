#!/usr/bin/env python3
"""Shared FDIC fetch seam.

This module holds the single HTTP fetch function used by the skill's scripts.
It exists so the *data layer* can be swapped without touching the validated
metric math.

Two ways to use it:

1. CLI / Claude.ai (default): `get_json(url)` makes a urllib GET to the FDIC
   BankFind API, exactly as before.

2. Embedded in an app (e.g. a FastAPI backend): call `set_fetcher(fn)` once at
   startup with your own `fn(url) -> dict`. Your fetcher can add caching,
   retries, connection pooling, or wrap an async client via a sync bridge.
   Every downstream function (resolve_target, screen_candidates, pull_history,
   ...) then routes through it with no signature changes.

The compute functions (compute_metrics, proximity, atypical_reason, ...) never
call the network and are unaffected by anything here.
"""

from __future__ import annotations

import json
import urllib.request
from typing import Any, Callable

USER_AGENT = "bank-peer-comparison/1.0"

# A fetcher takes a fully-formed FDIC URL and returns the parsed JSON dict.
Fetcher = Callable[[str], dict]


def _default_fetch(url: str) -> dict[str, Any]:
    """Default synchronous fetcher: plain urllib GET against the live FDIC API."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.load(resp)


# Module-level active fetcher. Apps override this via set_fetcher().
_fetcher: Fetcher = _default_fetch


def set_fetcher(fn: Fetcher) -> None:
    """Install a custom fetcher (e.g. cached/async-backed) for the whole skill.

    Call once at app startup. Pass None-safe callables only; the function must
    accept a URL string and return the parsed JSON as a dict.
    """
    global _fetcher
    _fetcher = fn


def reset_fetcher() -> None:
    """Restore the default urllib fetcher (useful in tests)."""
    global _fetcher
    _fetcher = _default_fetch


def get_json(url: str) -> dict[str, Any]:
    """Fetch a URL through the active fetcher. All scripts call this."""
    return _fetcher(url)
