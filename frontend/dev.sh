#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
(cd .. && exec .venv/bin/python -B -m uvicorn backend.main:app --reload --port 8000) &
api_pid=$!
./node_modules/.bin/vite --host 0.0.0.0 "$@" &
frontend_pid=$!

function stop_servers() {
  kill "$api_pid" "$frontend_pid" 2>/dev/null || true
  wait "$api_pid" "$frontend_pid" 2>/dev/null || true
}

trap stop_servers EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
wait -n "$api_pid" "$frontend_pid"
