# ML scorer: model evaluation report

> **Synthetic data.** These numbers describe a generated dataset with injected fraud
> patterns (`DESIGN.md` 9.3). They say nothing about real-world fraud detection.
> Regenerate with `uv run python training/generate_data.py && uv run python training/train.py`.

- **Data:** Synthetic, seed 42, 100,000 transactions over 60 days; trained on the first 48, evaluated on the last 12
- **Split (time-based):** train before 19 Oct 2026 UTC (76,224 rows), test after (23,776 rows, fraud rate 1.93%)
- **Fraud class weight:** 3x (scores rank risk; they are not calibrated probabilities)
- **Trained at:** 2026-12-14T15:30:45+00:00

## Metrics on the test days

Scores are `round(fraudProbability x 100)`, as `/v1/score` returns them.

| Model | PR-AUC | ROC-AUC | Precision @50 | Recall @50 | Precision @70 | Recall @70 |
|---|---|---|---|---|---|---|
| HistGradientBoosting | 0.794 | 0.935 | 0.731 | 0.780 | 0.827 | 0.667 |
| LogisticRegression (baseline) | 0.744 | 0.937 | 0.717 | 0.707 | 0.828 | 0.585 |

## Acceptance (`DESIGN.md` 9.5)

| Check | Target | Result | |
|---|---|---|---|
| Beats the baseline on PR-AUC | > 0.744 | 0.794 | met |
| PR-AUC | >= 0.6 | 0.794 | met |
| Recall at score >= 50 | >= 0.7 | 0.780 | met |
| Not too easy | PR-AUC <= 0.98 | 0.794 | met |

## Confusion matrices (HistGradientBoosting)

Score >= 50:

| | Predicted legitimate | Predicted fraud |
|---|---|---|
| **Actual legitimate** | 23,184 | 132 |
| **Actual fraud** | 101 | 359 |

Score >= 70:

| | Predicted legitimate | Predicted fraud |
|---|---|---|
| **Actual legitimate** | 23,252 | 64 |
| **Actual fraud** | 153 | 307 |

## Recall at score >= 50 by fraud pattern

`hidden` fraud is generated to look like normal behaviour, so the model should miss it.

| Pattern | Recall |
|---|---|
| `amount_spike` | 0.92 |
| `burst` | 0.69 |
| `foreign_night` | 0.90 |
| `hidden` | 0.00 |
| `new_customer_high_amount` | 0.85 |

## Precision-recall curve

![Precision-recall curve](pr-curve.png)

## Scoring latency (`DESIGN.md` 9.7)

In-process `score_transaction()` (features, model and factors, no HTTP) over 500 test rows, on the machine that ran `train.py`. Hardware-dependent; the API test measures the HTTP path too.

| p50 | p95 | p99 | Target | |
|---|---|---|---|---|
| 2.5 ms | 4.7 ms | 5.8 ms | p95 < 50 ms | met |
