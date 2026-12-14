#!/usr/bin/env bash
set -euo pipefail
# Same rule as backend-changes.sh: incomplete history must run verification, never silently skip it.
base=${1:-}
head=${2:-HEAD}
if [[ -z "$base" ]] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  echo true
elif git diff --quiet "$base" "$head" -- ml-scorer/ contracts/openapi-ml-scorer-v1.yaml .github/workflows/ci-ml.yml .github/scripts/ml-changes.sh; then
  echo false
else
  echo true
fi
