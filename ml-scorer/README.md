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
| **Status** | Scaffold (RISK-50): `/health` and `/v1/model-info` respond; no model yet, so `/v1/model-info` returns 503 `MODEL_NOT_LOADED`. `/v1/score` arrives in RISK-54 |

The model is trained on **synthetic data**. The README, `/v1/model-info` and the model card must all say so.

Working conventions for this folder are in [`CLAUDE.md`](CLAUDE.md).

## Quick start

```bash
uv sync                                                    # Python 3.12 + dependencies from uv.lock
uv run pytest                                              # tests, including the contract check
uv run uvicorn ml_scorer.api.main:app --reload --port 8000 # http://localhost:8000/health
docker build --platform linux/arm64 -t ml-scorer .         # the image deployed to the ARM64 host
```
