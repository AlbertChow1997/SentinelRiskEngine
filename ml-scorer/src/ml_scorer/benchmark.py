"""Scoring latency for the model report (`DESIGN.md` 9.7: p95 under 50 ms, recorded in the report).

Times `score_transaction()` in-process on test rows: features, model and factors, without HTTP.
`tests/test_api.py` measures the same path through the API.
"""

import time
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import ClassifierMixin

from ml_scorer.api.schemas import CustomerContext, ScoreRequest
from ml_scorer.explain import Explainer
from ml_scorer.scoring import score_transaction

TARGET_P95_MS = 50
WARMUP = 10


@dataclass(frozen=True)
class Latency:
    requests: int
    p50_ms: float
    p95_ms: float
    p99_ms: float

    @property
    def meets_target(self) -> bool:
        return self.p95_ms < TARGET_P95_MS


def _optional(value: Any) -> Any:
    # A CSV round trip turns missing context into NaN; the API sends null.
    return None if pd.isna(value) else value


def score_request(row: pd.Series) -> ScoreRequest:
    """The `/v1/score` request the Risk Engine would send for one generated transaction."""
    return ScoreRequest(
        transaction_id=row["transaction_id"],
        amount=row["amount"],
        currency=row["currency"],
        country_code=row["country_code"],
        transaction_time=pd.Timestamp(row["transaction_time"]).to_pydatetime(),
        customer_context=CustomerContext(
            txn_count_1h=row["txn_count_1h"],
            txn_count_24h=row["txn_count_24h"],
            avg_amount_30d=_optional(row["avg_amount_30d"]),
            minutes_since_last_txn=_optional(row["minutes_since_last_txn"]),
            usual_country_code=_optional(row["usual_country_code"]),
            is_new_customer=row["is_new_customer"],
        ),
    )


def measure_latency(
    model: ClassifierMixin,
    model_version: str,
    explainer: Explainer | None,
    rows: pd.DataFrame,
) -> Latency:
    """Score each row once, after WARMUP untimed calls, and report the percentiles in ms."""
    requests = [score_request(row) for _, row in rows.iterrows()]
    if not requests:
        raise ValueError("no rows to time")
    for request in requests[:WARMUP]:
        score_transaction(model, model_version, explainer, request)
    timings = []
    for request in requests:
        started = time.perf_counter()
        score_transaction(model, model_version, explainer, request)
        timings.append((time.perf_counter() - started) * 1000)
    p50, p95, p99 = np.percentile(timings, [50, 95, 99])
    return Latency(len(timings), float(p50), float(p95), float(p99))
