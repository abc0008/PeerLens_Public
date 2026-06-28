# Embedding this skill in an application

This skill works two ways. Read this before wiring it into a web app or API
backend — there is one constraint that determines the right architecture.

## The constraint: API Skill containers have no network

When a skill is loaded as a **container Skill** in the Messages API (via the
`container.skills` parameter), it runs in the code-execution sandbox, which
**has no network access and no runtime package installation**. This skill's data
layer makes live HTTPS calls to `api.fdic.gov`. So loading it as a container
Skill would fail the moment it tried to reach FDIC.

(The skill runs fine in Claude.ai / Cowork, where the sandbox *does* have
network. The no-network limit is specific to the API code-execution container.)

## Therefore: embed the logic as a library, not as a container Skill

An application should import this skill's Python functions and run them
**server-side**, where the network is available, then use the Anthropic API only
for the synthesis/judgment step. The skill stays the canonical, tested artifact;
the app reuses its code as a package.

```
app backend (network available)            Anthropic API
────────────────────────────────           ─────────────────────────────
from bank_peer_comparison import           advisor-backed /synthesize call
    fdic_fetch, library                    (Sonnet executor + Opus advisor)
fdic_fetch.set_fetcher(my_client)          consumes the computed stats,
data = library.analyze(cert="8728")  ───▶  writes the narrative takeaways
```

## The data-layer seam

Every network call in the skill routes through one function:
`fdic_fetch.get_json(url)`. Override it once at app startup:

```python
from bank_peer_comparison import fdic_fetch, library

def my_fetcher(url: str) -> dict:
    # add caching, retries, pooling; wrap an async client via a sync bridge.
    return cached_or_fetch(url)

fdic_fetch.set_fetcher(my_fetcher)   # the whole skill now uses it
```

The fetcher is synchronous (`str -> dict`) to keep the skill framework-agnostic.
If your stack is async (recommended for fanning out ~12 banks concurrently),
bridge it: drive an `httpx.AsyncClient` + `asyncio.gather` in your own data
layer, and have the injected sync fetcher pull from the results your async layer
already gathered/cached. The skill never needs to know it's async.

## The library API

`from bank_peer_comparison import library`

| Function | Returns | Notes |
|---|---|---|
| `resolve(cert=…, name=…)` | FDIC institution dict | Raises `TargetNotFound` / `AmbiguousTarget` (carries `.matches`) instead of SystemExit |
| `build_peers(target, count=11, …)` | `{target, peers, dropped_outliers, …}` | No files written; same selection + sweep/trust screen as the CLI |
| `build_comparison(target, peers, as_of=None)` | `{records, stats, long, metrics, as_of, warnings}` | `stats` carries per-metric percentile vs peers |
| `analyze(cert=…/name=…, count=…)` | `{target, peer_set, comparison}` | One-call convenience; or call the three stages separately to let the user edit the peer set mid-flow |

All metric math (`compute_metrics`, `proximity`, the outlier screen, percentile
stats) is identical to the CLI path. Only fetch + I/O plumbing differs.

## What stays in the app, not the skill

- **The Anthropic API call.** The advisor-backed synthesis (turning the computed
  `stats` into CFO-grade narrative) lives in the app's `/synthesize` endpoint,
  not in these scripts. Keep `build_peer_set` / `build_comparison` pure
  data+math so they stay testable and reusable.
- **Async/caching.** The skill exposes the seam; the app owns the concurrency and
  cache policy (key on `(CERT, REPDTE)`; FDIC quarterly data is immutable once
  filed).
- **Structured outputs.** The app defines Pydantic models for the synthesis
  response and the API payloads. The skill returns plain dicts the app maps onto
  those models.

## If you must run inside the API container instead

Only if you specifically need the skill to execute *inside* a code-execution
container (e.g. a Claude-driven document-generation flow rather than a
deterministic backend): pre-fetch the FDIC data outside the container, upload it
as files, and pass an injected fetcher that reads those files instead of calling
FDIC. This inverts the architecture and is not recommended for a web app — prefer
the library-embedding pattern above.
