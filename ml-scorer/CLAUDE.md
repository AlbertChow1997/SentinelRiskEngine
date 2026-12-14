# CLAUDE.md — ML Scorer (`ml-scorer/`)

Read the root `CLAUDE.md` first; this file only adds what is specific to this folder.
Owner: Zheng Liu (@zliu-59). Design: `docs/DESIGN.md` §9. Contract: `contracts/openapi-ml-scorer-v1.yaml`.

**This folder belongs to Zheng.** Change it only when the user explicitly asks, and always through a PR that Zheng reviews.

## Status

Scaffolded in RISK-50: `/health` and `/v1/model-info` (503 until a model exists). RISK-51 adds the synthetic data generator (`synthetic.py`, `context.py`, `training/generate_data.py`). RISK-52 adds `features.py` (`build_features()`, `request_frame()`). RISK-53 adds `training.py`, `report.py`, `scoring.py` and `training/train.py`. RISK-54 adds `/v1/score`: `ModelStore.load()` reads `model.joblib` + `metadata.json` from `MODEL_PATH` at startup and `scoring.score_transaction()` scores; RISK-55 adds `explain.py` (heuristic top-3 factors from training percentiles, `DESIGN.md` §9.6). RISK-56 trains the model inside the image build (Dockerfile `train` stage), adds `scripts/image-smoke.sh`, and makes `ci-ml.yml` run on every PR with `.github/scripts/ml-changes.sh` deciding whether there is work, so its checks always report. RISK-57 adds `docs/model-card.md` and `benchmark.py` (in-process scoring latency, recorded in the report by `train.py`).

## Staging

`ml-scorer` runs on staging host C in Zheng's AWS account (ADR-0017, `infra/terraform/envs/staging-ml`). The risk engine on host B
calls it at `http://10.44.1.10:8000` over VPC peering; host C takes no internet traffic.

## Stack

- Python 3.12, managed with **uv** (`pyproject.toml` + `uv.lock`).
- **FastAPI + Pydantic v2** (camelCase aliases), served by Uvicorn (ADR-0009). The scorer is stateless: no database.
- pandas, NumPy, scikit-learn (`HistGradientBoostingClassifier`), joblib; `confluent-kafka` for the feedback collector.
- pytest with FastAPI's `TestClient` (needs `httpx2`; Starlette 1.x deprecates `httpx`), ruff (lint + format), mypy (strict, pydantic plugin).
- `to_camel` turns digit suffixes into capitals (`txn_count_1h` → `txnCount1H`); give such fields an explicit `alias`. `tests/test_contract.py` catches mismatches.
- **Pin versions in the scaffold PR after checking current documentation**; do not rely on memory for library APIs.

## Commands

```bash
uv sync                                                    # install from uv.lock
uv run ruff check .                                        # lint
uv run ruff format --check .                               # format check (drop --check to format)
uv run mypy .                                              # types
uv run pytest                                              # tests, including the model smoke test
uv run uvicorn ml_scorer.api.main:app --reload --port 8000 # local server
uv run python training/generate_data.py                    # synthetic data -> data/transactions.csv (git-ignored)
uv run python training/train.py                            # train, evaluate and write models/ and reports/
docker build --platform linux/arm64 -t ml-scorer .         # image; trains its own model in the build
scripts/image-smoke.sh ml-scorer                           # run the image: model loaded, /v1/score answers
```

## Conventions

- **One function, two callers:** `build_features()` is used by training and by `/v1/score`. Never compute a feature in two places.
- No business logic in route handlers. Scoring logic lives in plain modules (`features.py`, `explain.py`, `model_store.py`).
- Load the model once at startup (FastAPI lifespan). If loading fails, `/health` reports `modelLoaded: false` and `/v1/score` returns 503.
- Pydantic models in `api/schemas.py` match the contract exactly; JSON is camelCase. Ignore unknown fields in requests and events (`extra="ignore"`).
- `score = round(fraudProbability × 100)`.
- The dataset is reproducible (seed 42) and **synthetic**; say so wherever metrics appear. Never commit generated data (`data/` is ignored).
- `report.py` needs matplotlib (dev group only). The API must never import it, or the runtime image breaks.
- `models/` is git-ignored; `reports/` is committed. Rerun `train.py` and commit the report when the model changes.
- pandas 3 infers string columns and turns `None` into `NaN`; use an explicit `dtype=object` where `None` must survive.
- Time-based train/test split. Report PR-AUC as the main metric.
- The feedback collector is a separate process and container. It must never slow down scoring.
- Type hints everywhere. Settings via `pydantic-settings`.
- Log `X-Request-Id`, `transactionId`, score and latency as JSON. Never log full payloads.

## Tests

- `test_context.py` / `test_synthetic.py`: context windows and boundaries, no future data (brute-force check), reproducibility, dataset shape.
- `test_features.py`: null-context handling, ratio fallback, night-flag edges.
- `test_api.py`: valid request → 200 and schema-valid; invalid currency → 422; model missing → 503.
- `test_training.py`: score rounding, time split, metrics on known values, guard errors.
- `test_model_smoke.py`: train on 2,000 generated rows and check the pipeline runs end to end. The trained model is a session fixture in `conftest.py` (`trained_store`), shared with the API tests.
- `test_explain.py`: mid-rank position, strength direction, ranking, ties, every description, `hourOfDay` never shown.
- `test_model_store.py`: loading saved artefacts; missing metadata, corrupt file or feature mismatch → no model, no crash.
- Contract check: responses validate against `contracts/openapi-ml-scorer-v1.yaml`.
- Latency: p95 under 50 ms, measured in `test_api.py` (HTTP) and `test_benchmark.py`, and recorded in the report by `train.py`.
- Keep `docs/model-card.md` in step with the report: update its metrics and change log whenever the model or its data changes.
