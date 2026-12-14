import json
import math
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ml_scorer.api.schemas import ScoreRequest
from ml_scorer.features import (
    FEATURE_NAMES,
    HIGH_RISK_COUNTRIES,
    MINUTES_FALLBACK,
    build_features,
    request_frame,
)
from ml_scorer.synthetic import GeneratorConfig, generate_transactions

T = datetime(2026, 9, 20, 12, 0, tzinfo=UTC)


def request(**overrides: Any) -> ScoreRequest:
    """A wire-format request with history; `overrides` replace top-level or context fields."""
    context: dict[str, Any] = {
        "txnCount1h": 2,
        "txnCount24h": 5,
        "avgAmount30d": 40.0,
        "minutesSinceLastTxn": 17,
        "usualCountryCode": "IE",
        "isNewCustomer": False,
    }
    body: dict[str, Any] = {
        "transactionId": "txn-1",
        "amount": 120.0,
        "currency": "EUR",
        "countryCode": "IE",
        "transactionTime": T.isoformat(),
    }
    for key, value in overrides.items():
        (context if key in context else body)[key] = value
    return ScoreRequest.model_validate({**body, "customerContext": context})


def features_of(req: ScoreRequest) -> pd.Series:
    return build_features(request_frame(req)).iloc[0]


def test_columns_are_the_documented_features_in_order() -> None:
    features = build_features(request_frame(request()))
    assert list(features.columns) == FEATURE_NAMES
    assert (features.dtypes == "float64").all()


def test_customer_with_history() -> None:
    f = features_of(request())
    assert f["logAmount"] == pytest.approx(math.log(121.0))
    assert f["amountToAvgRatio"] == pytest.approx(3.0)
    assert f["hourOfDay"] == 12
    assert f["isNight"] == 0
    assert f["txnCount1h"] == 2
    assert f["txnCount24h"] == 5
    assert f["minutesSinceLastTxn"] == 17
    assert f["countryMismatch"] == 0
    assert f["isNewCustomer"] == 0
    assert f["isHighRiskCountry"] == 0


def test_null_context_uses_fallbacks() -> None:
    f = features_of(
        request(
            txnCount1h=0,
            txnCount24h=0,
            avgAmount30d=None,
            minutesSinceLastTxn=None,
            usualCountryCode=None,
            isNewCustomer=True,
        )
    )
    assert f["amountToAvgRatio"] == 1.0
    assert f["minutesSinceLastTxn"] == MINUTES_FALLBACK
    assert f["countryMismatch"] == 0  # no usual country yet is not a mismatch
    assert f["isNewCustomer"] == 1
    assert not f.isna().any()


@pytest.mark.parametrize("average", [None, 0.0])
def test_ratio_falls_back_without_a_usable_average(average: float | None) -> None:
    assert features_of(request(avgAmount30d=average))["amountToAvgRatio"] == 1.0


@pytest.mark.parametrize(
    ("hour", "night"),
    [(0, 1), (5, 1), (6, 0), (23, 0)],
)
def test_night_flag_edges(hour: int, night: int) -> None:
    f = features_of(request(transactionTime=T.replace(hour=hour, minute=59).isoformat()))
    assert f["hourOfDay"] == hour
    assert f["isNight"] == night


def test_hour_is_taken_in_utc() -> None:
    # 07:30 in UTC+3 is 04:30 UTC: night, although it is morning locally (v1 limitation).
    local = datetime(2026, 9, 20, 7, 30, tzinfo=timezone(timedelta(hours=3)))
    f = features_of(request(transactionTime=local.isoformat()))
    assert f["hourOfDay"] == 4
    assert f["isNight"] == 1


def test_country_mismatch_and_high_risk() -> None:
    f = features_of(request(countryCode="RU", usualCountryCode="IE"))
    assert f["countryMismatch"] == 1
    assert f["isHighRiskCountry"] == 1


def test_high_risk_list_matches_the_backend_rule_config() -> None:
    # DESIGN.md section 7: `high-risk-countries: [KP, IR, SY, RU]`. Change both together.
    assert frozenset({"KP", "IR", "SY", "RU"}) == HIGH_RISK_COUNTRIES


def test_missing_input_column_is_an_error() -> None:
    with pytest.raises(ValueError, match="avg_amount_30d"):
        build_features(request_frame(request()).drop(columns=["avg_amount_30d"]))


@pytest.fixture(scope="module")
def training_frame() -> pd.DataFrame:
    return generate_transactions(GeneratorConfig(rows=2_000, customers=150, merchants=40))


def wire_request(row: pd.Series) -> dict[str, Any]:
    """A training row as the Risk Engine would send it: camelCase JSON, null when absent."""

    def value(name: str) -> Any:
        v = row[name]
        if v is None or pd.isna(v):
            return None
        return v.item() if isinstance(v, np.generic) else v

    body = {
        "transactionId": row["transaction_id"],
        "amount": value("amount"),
        "currency": row["currency"],
        "countryCode": row["country_code"],
        "transactionTime": row["transaction_time"].isoformat(),
        "customerContext": {
            "txnCount1h": value("txn_count_1h"),
            "txnCount24h": value("txn_count_24h"),
            "avgAmount30d": value("avg_amount_30d"),
            "minutesSinceLastTxn": value("minutes_since_last_txn"),
            "usualCountryCode": value("usual_country_code"),
            "isNewCustomer": value("is_new_customer"),
        },
    }
    wire: dict[str, Any] = json.loads(json.dumps(body))  # survives a real JSON round trip
    return wire


def test_training_and_serving_paths_give_identical_features(training_frame: pd.DataFrame) -> None:
    """Parity: the batch path (train.py) and the request path (/v1/score) must agree exactly.

    The Risk Engine sample from H4 (RISK-15) will add the same check against real backend context.
    """
    batch = build_features(training_frame)
    sample = training_frame.sample(n=300, random_state=7)
    # Make sure the sample covers the cases with fallbacks and flags.
    assert sample["is_new_customer"].any()
    assert sample["avg_amount_30d"].isna().any()

    served = pd.concat(
        [
            build_features(request_frame(ScoreRequest.model_validate(wire_request(row))))
            for _, row in sample.iterrows()
        ],
        ignore_index=True,
    )
    pd.testing.assert_frame_equal(served, batch.loc[sample.index].reset_index(drop=True))


def test_csv_round_trip_gives_identical_features(
    training_frame: pd.DataFrame, tmp_path: Any
) -> None:
    """train.py reads the CSV back; NaN in place of None must not change any feature."""
    path = tmp_path / "transactions.csv"
    training_frame.to_csv(path, index=False, date_format="%Y-%m-%dT%H:%M:%SZ")
    reloaded = pd.read_csv(path, parse_dates=["transaction_time"])
    pd.testing.assert_frame_equal(build_features(reloaded), build_features(training_frame))
