"""Vercel serverless entrypoint — serves the FastAPI ASGI app.

vercel.json rewrites every path to /api/index; FastAPI then routes on the original
request path (/health, /resolve-target, /peer-set, /comparison, /synthesize).
"""

import os
import sys

# Make the project root importable so `app` and `bank_peer_comparison` resolve.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.main import app  # noqa: E402,F401  (exported ASGI app for Vercel)
