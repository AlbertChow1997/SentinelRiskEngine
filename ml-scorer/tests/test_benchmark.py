import io
from typing import Any

import pandas as pd
import pytest

from ml_scorer.benchmark import Latency, measure_latency, score_request
from ml_scorer.features import build_features, request_frame
from ml_scorer.report import render_markdown
from ml_scorer.training import MODEL_VERSION, TrainingResult


def test_score_request_turns_missing_context_into_null(small_frame: pd.DataFrame) -> None:
    # Through CSV, as train.py reads the data: missing context comes back as NaN.
    buffer = io.StringIO()
    small_frame.to_csv(buffer, index=False)
    buffer.seek(0)
    frame = pd.read_csv(buffer, parse_dates=["transaction_time"])
    first_seen = frame[frame["is_new_customer"]].iloc[0]

    context = score_request(first_seen).customer_context

    assert context.avg_amount_30d is None
    assert context.minutes_since_last_txn is None
    assert context.usual_country_code is None


def test_score_request_gives_the_training_features(small_frame: pd.DataFrame) -> None:
    rows = small_frame.head(50)

    served = pd.concat(
        [build_features(request_frame(score_request(row))) for _, row in rows.iterrows()]
    )

    pd.testing.assert_frame_equal(
        served.reset_index(drop=True), build_features(rows).reset_index(drop=True)
    )


def test_measure_latency_meets_the_target(
    small_result: TrainingResult, small_frame: pd.DataFrame
) -> None:
    latency = measure_latency(
        small_result.model, MODEL_VERSION, small_result.explainer, small_frame.head(100)
    )

    assert latency.requests == 100
    assert latency.p50_ms <= latency.p95_ms <= latency.p99_ms
    assert latency.meets_target


def test_measure_latency_needs_rows(small_result: TrainingResult) -> None:
    with pytest.raises(ValueError, match="no rows"):
        measure_latency(small_result.model, MODEL_VERSION, None, pd.DataFrame())


@pytest.mark.parametrize(
    ("latency", "expected"),
    [
        (Latency(500, 1.2, 2.3, 4.5), "| 1.2 ms | 2.3 ms | 4.5 ms | p95 < 50 ms | met |"),
        (Latency(500, 40.0, 60.0, 80.0), "| p95 < 50 ms | **not met** |"),
    ],
)
def test_report_records_latency(small_result: TrainingResult, latency: Any, expected: str) -> None:
    text = render_markdown(small_result, "Synthetic test data", latency)

    assert "## Scoring latency" in text
    assert expected in text


def test_report_without_latency_has_no_section(small_result: TrainingResult) -> None:
    assert "Scoring latency" not in render_markdown(small_result, "Synthetic test data")
