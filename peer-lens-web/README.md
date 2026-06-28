# Peer Lens — frontend (`peer-lens-web`)

Next.js (App Router) UI for the bank peer-analysis feature. A user picks a U.S.
bank; the app builds a defensible peer set from FDIC regulatory data, runs a
44-metric comparison, and renders an interactive dashboard plus CFO-grade
analytical takeaways. It talks only to the FastAPI backend in `../peer-lens-api`
— never to FDIC or Anthropic directly.

## Stack & design

- **Next.js 14 App Router + TypeScript**, **Recharts** for charts. No Tailwind —
  the UI reuses the existing AceAnalytics brand CSS from the React app
  (`../frontend/src/index.css`, vendored as `app/ace-brand.css`) so Peer Lens is
  visually consistent with the Forecasting / RM Pro Forma surfaces.
- **Theme:** AceAnalytics **Cove** (dark, default) / **Meadow** (light), toggled
  via `data-direction` on `<html>`. Typography Inter Tight / Fraunces (italic
  accent) / JetBrains Mono. Gold `#FFAC03` (`hsl(var(--primary))`) is reserved
  **exclusively for the target bank** — peers always render neutral slate.
- **Types are generated, not hand-written.** `lib/types.ts` comes from the
  backend OpenAPI schema; `lib/api.ts` only aliases those shapes. Alias keys
  (`assets_$000`, `target_percentile_vs_peers`) are matched exactly.

## Prerequisites

1. The backend running (see `../peer-lens-api/README.md`). Default
   `http://localhost:8000`.
2. Node 18+.

## Setup & run

```bash
cd peer-lens-web
npm install
cp .env.local.example .env.local       # set PEER_LENS_API_URL if not localhost:8000

# (optional) regenerate types from the live backend's OpenAPI schema:
npm run gen:types                       # openapi-typescript http://localhost:8000/openapi.json -> lib/types.ts

npm run dev                             # http://localhost:3000
```

`npm run build && npm start` for a production build.

> The browser calls same-origin Next route handlers under `app/api/*`, which
> proxy to `PEER_LENS_API_URL` server-side (`lib/proxy.ts`). The backend origin
> and the Anthropic key stay server-side; nothing sensitive reaches the browser.

## The flow

1. **Target picker** (`OP_01`) — type-ahead against `/resolve-target`. The
   suggestions dropdown doubles as the **disambiguation chooser**: an ambiguous
   name (e.g. *Cadence Bank* → CERT 11813 vs 4999) returns `409` with candidates;
   picking one re-resolves by CERT. You can also type a raw FDIC CERT.
2. **Scope** (`OP_02`) — peer count (default 11) and an advanced asset band. A
   peer set is built automatically on resolve and can be rebuilt.
3. **Peer set review** (`OP_03`) — each peer shows its `selection_reason` and a
   `proximity_score` bar. Remove a member (`×`) to exclude it and backfill the
   next-closest bank; the **screened-out tray** lists `dropped_outliers` with the
   reason and a `+` to pull one back in (sweep/trust banks are auto-screened).
4. **Comparison** (`OP_04`) — `/comparison` over the chosen peers.
5. **Dashboard + takeaways** — see below. Synthesis (`/synthesize`) streams into
   the takeaways panel; it can take ~30–60s, so a clear loading state is shown.

## Charts (`components/charts`)

All respect metric **direction** — efficiency ratio, cost of funds, NIE/assets,
charge-offs, NPA, uninsured deposits, and CRE/capital are *better when lower*, so
a high percentile is **not** coloured as good for them (`lib/metrics.ts`).

- **Percentile strips** — target marker vs peer min–median–max, all 44 metrics
  grouped by family (Scale / Growth / Profitability / Revenue mix / Balance-sheet
  mix / Productivity / Asset quality / Capital).
- **Quadrant scatter** — efficiency × ROTCE, bubble = assets, peer-median
  reference lines, target highlighted in gold (genuinely per-bank).
- **Distributions** — every peer as a dot with the target dot overlaid and the
  peer median ticked, for the key metrics.
- **Capital & asset-quality** — grouped bars, target vs peer median.
- **Target trend** — small-multiple sparklines over the last 8 quarters.
- **Analyst's focus** — renders the `chart_specs` the synthesis pass returned.

## Analytical takeaways

The differentiator. `headline → findings (claim · cited figures · mechanism) →
watch items → caveats`, read like a CFO wrote it — every figure traces to the
computed stats payload (the model never produces a number). When the backend or
synthesis is unavailable, a clearly-labelled **illustrative** fallback (captured
from a live Arvest run) keeps the dashboard explorable; the live result replaces
it automatically.

## Notes / decisions

- **Backend additive change.** The original `/comparison` returned only aggregate
  stats. To make the per-bank scatter, per-bank distributions, and trend
  sparklines genuine (not faked from aggregates), the endpoint now also returns
  `records` (per-bank metric values) and `target_trend` (target history, computed
  from data already pulled — zero extra FDIC cost). Both are additive and
  backward-compatible; regenerate `lib/types.ts` to pick them up.
- **Synthesis path.** `app/synthesis.py` defaults to a reliable structured
  tool-use call (`claude-sonnet-4-6`) that honours the full correctness contract.
  The spec's advisor-tool wiring (Sonnet executor + Opus advisor) is preserved
  behind `PEERLENS_USE_ADVISOR=1`, with graceful fallback.
- No `localStorage`/`sessionStorage`; all state lives in React.

> Deploys automatically on push to main via Vercel git integration (root directory peer-lens-web).
