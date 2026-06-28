# Peer Lens

AI-assisted bank **peer analysis**. Pick a U.S. bank; an agent assembles a
defensible peer set from FDIC regulatory data, compares it across 44 metrics, and
an advisor-backed model writes CFO-grade analytical takeaways — every figure
grounded in the Call Report, never invented.

**Live:** https://peeranalysis.aceanalytics.dev
(featured as a product on https://aceanalytics.dev/product/peer-analysis)

## Repo layout

This is a small two-app monorepo:

| Folder | What | Stack | Deploys to |
| --- | --- | --- | --- |
| [`peer-lens-api/`](peer-lens-api) | Backend: resolve target → build peer set → comparison → advisor-backed synthesis | FastAPI (Python), vendored `bank_peer_comparison` library | Vercel project `peer-lens-api` → `https://peer-lens-api.vercel.app` |
| [`peer-lens-web/`](peer-lens-web) | Frontend: target picker, peer-set review, dashboard (charts) + takeaways panel | Next.js (App Router) + TypeScript + Recharts | Vercel project `peer-lens-web` → `https://peeranalysis.aceanalytics.dev` |

The browser only ever calls the Next.js app's own `/api/*` route handlers, which
proxy server-side to the FastAPI backend (`PEER_LENS_API_URL`). FDIC and the
Anthropic key are never exposed to the browser.

## Quick start

```bash
# Backend (terminal 1)
cd peer-lens-api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add ANTHROPIC_API_KEY
uvicorn app.main:app --reload   # :8000

# Frontend (terminal 2)
cd peer-lens-web
npm install
cp .env.local.example .env.local   # PEER_LENS_API_URL=http://localhost:8000
npm run dev                        # :3000
```

See each app's own `README.md` for detail (pipeline, charts, synthesis modes).

## Deploys

Both apps are independent Vercel projects under the `alex-cardells-projects`
team, deployed from their own directory:

```bash
cd peer-lens-api && vercel deploy --prod --scope alex-cardells-projects
cd peer-lens-web && vercel deploy --prod --scope alex-cardells-projects
```

`ANTHROPIC_API_KEY` (backend) and `PEER_LENS_API_URL` (frontend) are configured
as Vercel environment variables — they are not read from committed files.

## Provenance: the vendored skill

`peer-lens-api/bank_peer_comparison/` is a **vendored copy** of the
`bank-peer-comparison` skill (the validated FDIC peer-selection + metric math).
It is a snapshot, not a live dependency, so it can drift from upstream — refresh
it deliberately if the skill's metric logic changes.

---

Extracted from the `BankAnalysis` workspace into its own repository (it shares no
code with that app and ships as its own product).
