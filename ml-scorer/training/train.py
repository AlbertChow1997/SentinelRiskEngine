"""Train and evaluate the fraud model on the synthetic dataset (`DESIGN.md` §9.5).

    uv run python training/generate_data.py   # writes data/transactions.csv (+ .meta.json)
    uv run python training/train.py           # writes models/ (git-ignored) and reports/

Writes `models/model.joblib` + `models/metadata.json` and `reports/model-report.md` +
`reports/pr-curve.png`. Exits with status 1 if the model misses the acceptance bar.
"""

import argparse
import json
import sys
import time
from datetime import datetime
from pathlib import Path

import pandas as pd

from ml_scorer.benchmark import measure_latency
from ml_scorer.report import write_report
from ml_scorer.training import (
    MODEL_VERSION,
    metadata,
    model_info,
    save_model,
    split_mask,
    train,
)

LATENCY_ROWS = 500


def main() -> int:
    parser = argparse.ArgumentParser(description="Train and evaluate the fraud model.")
    parser.add_argument("--data", type=Path, default=Path("data/transactions.csv"))
    parser.add_argument("--models-dir", type=Path, default=Path("models"))
    parser.add_argument("--reports-dir", type=Path, default=Path("reports"))
    args = parser.parse_args()

    meta_path = args.data.with_name(f"{args.data.stem}.meta.json")
    if not args.data.exists() or not meta_path.exists():
        sys.exit(f"{args.data} or {meta_path} is missing; run training/generate_data.py first")
    data = json.loads(meta_path.read_text(encoding="utf-8"))

    started = time.perf_counter()
    frame = pd.read_csv(args.data, parse_dates=["transaction_time"])
    start = datetime.fromisoformat(data["config"]["start"])
    result = train(frame, start=start)
    save_model(result, metadata(result, data), args.models_dir)
    elapsed = time.perf_counter() - started

    test_rows = frame[~split_mask(frame["transaction_time"], start)].head(LATENCY_ROWS)
    latency = measure_latency(result.model, MODEL_VERSION, result.explainer, test_rows)
    description = model_info(result, data).training_data.description
    report = write_report(result, description, args.reports_dir, latency)

    m, b = result.model_eval, result.baseline_eval
    print(
        f"Trained in {elapsed:.1f}s on {result.train_rows:,} rows, tested on {result.test_rows:,}."
    )
    print(f"PR-AUC {m.pr_auc:.3f} (baseline {b.pr_auc:.3f}), ROC-AUC {m.roc_auc:.3f}")
    print(f"Score >= 50: precision {m.precision[50]:.3f}, recall {m.recall[50]:.3f}")
    print(f"Score >= 70: precision {m.precision[70]:.3f}, recall {m.recall[70]:.3f}")
    print(f"Scoring latency: p50 {latency.p50_ms:.1f} ms, p95 {latency.p95_ms:.1f} ms")
    print(f"Model: {args.models_dir / 'model.joblib'}  Report: {report}")
    if result.too_good:
        print("Warning: PR-AUC is above 0.98; the synthetic patterns are too easy.")
    if not (result.meets_bar and result.beats_baseline):
        print("The model misses the DESIGN.md 9.5 acceptance bar.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
