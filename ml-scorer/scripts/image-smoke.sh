#!/usr/bin/env bash
# Smoke-test a built ml-scorer image: the model loads at startup and /v1/score answers with factors.
# Usage: scripts/image-smoke.sh <image>   (run from ml-scorer/; needs docker, curl and python3)
set -euo pipefail
image=${1:?usage: scripts/image-smoke.sh <image>}
port=${SMOKE_PORT:-18000}

container=$(docker run -d --rm -p "127.0.0.1:$port:8000" "$image")
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

for _ in $(seq 1 30); do
  if health=$(curl -sf "http://127.0.0.1:$port/health"); then break; fi
  sleep 1
done
if [[ -z "${health:-}" ]]; then
  echo "no answer from /health"
  docker logs "$container"
  exit 1
fi
echo "health: $health"
if ! python3 -c 'import json,sys; sys.exit(0 if json.loads(sys.argv[1])["modelLoaded"] else 1)' "$health"; then
  echo "the image started without a model"
  docker logs "$container"
  exit 1
fi

response=$(curl -sf -H 'Content-Type: application/json' -H 'X-Request-Id: image-smoke' \
  "http://127.0.0.1:$port/v1/score" -d '{
    "transactionId": "tx-smoke", "amount": 520.00, "currency": "EUR", "countryCode": "US",
    "transactionTime": "2026-11-18T02:14:00Z",
    "customerContext": {"txnCount1h": 1, "txnCount24h": 3, "avgAmount30d": 42.10,
      "minutesSinceLastTxn": 12, "usualCountryCode": "IE", "isNewCustomer": false}}')
echo "score: $response"
python3 -c '
import json, sys
r = json.loads(sys.argv[1])
assert r["transactionId"] == "tx-smoke", r
assert 0 <= r["score"] <= 100, r
assert len(r["factors"]) == 3, r
' "$response"
echo "image smoke test passed"
