#!/usr/bin/env bash
# Serves site/ locally for testing: http://localhost:8000 (override with PORT=1234).
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 -m http.server --directory site "${PORT:-8000}"
