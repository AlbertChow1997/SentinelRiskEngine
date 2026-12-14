# ML Scorer (`ml-scorer/`)

Returns a fraud probability and the top contributing factors for one transaction. Also home of the feedback collector that
turns payment outcome events into training labels.

| | |
|---|---|
| **Owner** | Zheng Liu (@zliu-59) |
| **Stack** | Python 3.12, FastAPI, scikit-learn, uv |
| **Port** | 8000 (`ml-feedback` has no port) |
| **Contract** | `contracts/openapi-ml-scorer-v1.yaml` (API 1.0.0, not frozen until H1) |
| **Design** | `docs/DESIGN.md` §9; framework decision in `docs/adr/0009-fastapi-for-python-services.md` |
| **Status** | Scaffold (RISK-50): `/health` and `/v1/model-info` respond; no model yet, so `/v1/model-info` returns 503 `MODEL_NOT_LOADED`. Synthetic data generator (RISK-51). Shared feature module `build_features()` (RISK-52). Training pipeline and [evaluation report](reports/model-report.md) (RISK-53). `/v1/score` with startup model loading (RISK-54) and top-3 factor explanations (RISK-55); image trains its model in the build (RISK-56). [Model card](../docs/model-card.md) (RISK-57) |

The model is trained on **synthetic data**. The README, `/v1/model-info` and the model card must all say so.

Working conventions for this folder are in [`CLAUDE.md`](CLAUDE.md).

## Quick start

```bash
uv sync                                                    # Python 3.12 + dependencies from uv.lock
uv run pytest                                              # tests, including the contract check
uv run uvicorn ml_scorer.api.main:app --reload --port 8000 # http://localhost:8000/health
docker build --platform linux/arm64 -t ml-scorer .         # the image deployed to the ARM64 host; trains its model in the build
scripts/image-smoke.sh ml-scorer                           # smoke-test the image (model loaded, /v1/score answers)
```

## Synthetic training data

**All data here is synthetic.** IDs are generated labels (`syn-cust-00001`), amounts come from distributions, and no
row describes a real person, card or payment. Generated files go to `data/`, which is git-ignored: regenerate them,
never commit them.

```bash
uv run python training/generate_data.py                                  # defaults below, ~1 s
uv run python training/generate_data.py --rows 2000 --out data/small.csv # small set for quick experiments
```

| Option | Default | |
|---|---|---|
| `--rows` | 100000 | Total transactions |
| `--customers` | 5000 | Includes one fresh customer per `new_customer_high_amount` fraud row |
| `--merchants` | 500 | |
| `--days` | 60 | From 2026-09-01 00:00 UTC |
| `--fraud-rate` | 0.02 | Share of rows labelled fraud |
| `--seed` | 42 | Same seed, byte-identical output |
| `--out` | `data/transactions.csv` | Metadata is written next to it as `<name>.meta.json` |

**Output:** one CSV row per transaction, sorted by time. Columns: `transaction_id`, `customer_id`, `merchant_id`,
`transaction_time` (ISO 8601 UTC), `amount` (EUR, 2 decimals), `currency`, `country_code`, the six customer-context
columns (`txn_count_1h`, `txn_count_24h`, `avg_amount_30d`, `minutes_since_last_txn`, `usual_country_code`,
`is_new_customer`; empty when null), `is_fraud` (0/1) and `fraud_pattern` (analysis only, never a feature).
The context columns are computed from each customer's earlier rows only, with the Risk Engine's windows
(`DESIGN.md` §7.4). Fraud patterns, their shares and the exact rounding rules are in `DESIGN.md` §9.3 and the
`ml_scorer.synthetic` docstring.

## Training and evaluation

```bash
uv run python training/generate_data.py   # data/transactions.csv + .meta.json
uv run python training/train.py           # models/ (git-ignored) + reports/, ~1 s
```

The model is a `HistGradientBoostingClassifier` on the ten `build_features()` features, trained on the first 48 days
and tested on the last 12, with a `LogisticRegression` baseline. Results, the acceptance check (`DESIGN.md` §9.5),
confusion matrices, recall per fraud pattern and the PR curve are in [reports/model-report.md](reports/model-report.md).
**The metrics describe synthetic data only.** `train.py` exits with status 1 if the model misses the bar.
