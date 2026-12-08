#!/usr/bin/env bash
# Runs the shared acceptance scenario against the running API and saves the output as evidence.
# Usage: scripts/demo.sh [api-base-url]   (default http://127.0.0.1:3001)
set -euo pipefail
cd "$(dirname "$0")/.."
api="${1:-http://127.0.0.1:3001}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
node scripts/demo.mjs --api "$api" --evidence "docs/evidence/demo-run-$stamp.md"
