#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
port="${PORT:-4173}"
seconds="${SECONDS_PER_RUN:-20}"
traces="$(mktemp -d)"

./node_modules/.bin/vite build
./node_modules/.bin/vite preview --port "$port" --strictPort &
server=$!
trap 'kill "$server"' EXIT

for _ in {1..40}; do
  curl --silent --fail --output /dev/null "http://localhost:$port" && break
  sleep 0.25
done

runs=()
for query in "clock=20:30" "clock=19:55&level=5"; do
  ./node_modules/.bin/bombadil browser test --headless --exit-on-violation \
    --time-limit "${seconds}s" --output-path "$traces/${#runs[@]}" \
    "http://localhost:$port/?$query" test/bombadil.ts &
  runs+=("$!")
done

status=0
for run in "${runs[@]}"; do
  wait "$run" || status=$?
done

echo "Traces: $traces"
exit "$status"
