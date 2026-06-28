# Peer Lens API

FastAPI backend for the bank peer-analysis feature. It reuses the
`bank-peer-comparison` skill **as a library** (run server-side, where FDIC is
reachable) and calls the Anthropic API only for the advisor-backed synthesis.

## Why the skill is a library, not a container Skill

API code-execution containers have no network access, and the skill's data layer
calls `api.fdic.gov`. So the app imports the skill's Python functions and runs
them server-side. See the skill's `references/api_integration.md`.

## Setup

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Make the skill importable as `bank_peer_comparison`.
# The skill's code lives in its scripts/ dir with an __init__.py, so point
# PYTHONPATH at a parent that exposes it under that name. Simplest: symlink.
ln -s /path/to/bank-peer-comparison/scripts ./bank_peer_comparison

cp .env.example .env   # add your ANTHROPIC_API_KEY
export $(cat .env | xargs)

uvicorn app.main:app --reload
```

## Pipeline

| Endpoint | Stage | LLM? | Notes |
|---|---|---|---|
| `POST /resolve-target` | A | no | 409 + candidates on ambiguous name |
| `POST /peer-set` | B | no | asset band + model gate + region + proximity; sweep/trust screen |
| `POST /comparison` | C | no | **concurrent** FDIC pre-warm, then compute 44 metrics |
| `POST /synthesize` | D | yes | advisor tool: Sonnet 4.6 executor + Opus 4.8 advisor; Pydantic structured output |

Numbers are computed in Python from FDIC. The model receives validated stats and
writes prose + chart specs only; it never produces a figure.

## Frontend types

FastAPI serves `/openapi.json`. Generate TypeScript with
`npx openapi-typescript http://localhost:8000/openapi.json -o types.ts` so the
Next.js app shares one schema with the backend.

## Example

```bash
# A: resolve
curl -s localhost:8000/resolve-target -H 'content-type: application/json' \
  -d '{"cert":"8728"}'

# B: peer set
curl -s localhost:8000/peer-set -H 'content-type: application/json' \
  -d '{"target_cert":"8728","count":11}'

# C: comparison (pass the peer certs from B)
curl -s localhost:8000/comparison -H 'content-type: application/json' \
  -d '{"target_cert":"8728","peer_certs":["12437","3890","11241"]}'

# D: synthesize (pass target + stats from C)
# -> returns AnalyticalTakeaways JSON
```

> Deploys automatically on push to main via Vercel git integration (root directory peer-lens-api).
