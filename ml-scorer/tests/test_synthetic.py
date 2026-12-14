from collections.abc import Callable
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ml_scorer.api.schemas import CustomerContext
from ml_scorer.context import CONTEXT_COLUMNS, usual_country
from ml_scorer.synthetic import (
    FRAUD_PATTERN_SHARES,
    OUTPUT_COLUMNS,
    GeneratorConfig,
    dataset_metadata,
    generate_transactions,
)

SMALL = GeneratorConfig(rows=3_000, customers=200, merchants=50)


@pytest.fixture(scope="module")
def small() -> pd.DataFrame:
    return generate_transactions(SMALL)


def half_up_mean(amounts: list[float]) -> float:
    """Independent check: exact decimal mean, rounded half-up to the cent."""
    total = sum((Decimal(str(a)) for a in amounts), Decimal(0))
    return float((total / len(amounts)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def wire_context(row: pd.Series) -> dict[str, Any]:
    """One row's context as the Risk Engine would send it (camelCase, null when absent)."""

    def value(name: str) -> Any:
        v = row[name]
        if v is None or pd.isna(v):
            return None
        return v.item() if isinstance(v, np.generic) else v

    return CustomerContext.model_validate({c: value(c) for c in CONTEXT_COLUMNS}).model_dump(
        by_alias=True
    )


def test_same_seed_gives_identical_data(small: pd.DataFrame) -> None:
    pd.testing.assert_frame_equal(small, generate_transactions(SMALL))


def test_different_seed_gives_different_data(small: pd.DataFrame) -> None:
    other = generate_transactions(GeneratorConfig(rows=3_000, customers=200, merchants=50, seed=7))
    assert not small["amount"].equals(other["amount"])


def test_shape_and_labels(small: pd.DataFrame) -> None:
    assert list(small.columns) == OUTPUT_COLUMNS
    assert len(small) == SMALL.rows
    assert small["transaction_id"].is_unique
    assert small["transaction_time"].is_monotonic_increasing
    assert small["is_fraud"].mean() == pytest.approx(SMALL.fraud_rate, abs=0.001)
    assert small["customer_id"].nunique() <= SMALL.customers
    assert small["merchant_id"].nunique() <= SMALL.merchants
    assert (small["amount"] > 0).all()
    assert (small["currency"] == "EUR").all()
    assert small["country_code"].str.fullmatch(r"[A-Z]{2}").all()
    start = pd.Timestamp(SMALL.start)
    assert small["transaction_time"].min() >= start
    assert small["transaction_time"].max() < start + pd.Timedelta(days=SMALL.days)


def test_every_fraud_pattern_is_present_with_its_share(small: pd.DataFrame) -> None:
    fraud = small[small["is_fraud"] == 1]
    shares = fraud["fraud_pattern"].value_counts(normalize=True)
    for pattern, share in FRAUD_PATTERN_SHARES.items():
        assert shares[pattern] == pytest.approx(share, abs=0.02)
    legit_patterns = set(small.loc[small["is_fraud"] == 0, "fraud_pattern"])
    assert legit_patterns == {"none", "suspicious_legit"}


def test_patterns_show_their_signal(small: pd.DataFrame) -> None:
    spikes = small[small["fraud_pattern"] == "amount_spike"].dropna(subset=["avg_amount_30d"])
    assert (spikes["amount"] / spikes["avg_amount_30d"]).median() > 5
    night = small[small["fraud_pattern"] == "foreign_night"]
    assert (night["transaction_time"].dt.hour < 5).all()
    new = small[small["fraud_pattern"] == "new_customer_high_amount"]
    assert new["is_new_customer"].all()
    legit_p95 = small.loc[small["is_fraud"] == 0, "amount"].quantile(0.95)
    assert (new["amount"] > legit_p95).mean() > 0.9
    bursts = small[small["fraud_pattern"] == "burst"]
    assert bursts["txn_count_1h"].max() >= 4


def test_context_matches_brute_force_on_earlier_rows_only(small: pd.DataFrame) -> None:
    times = small["transaction_time"]
    for i in small.sample(n=150, random_state=0).index:
        row = small.loc[i]
        t = row["transaction_time"]
        earlier = small[(small["customer_id"] == row["customer_id"]) & (times < t)]
        in_window = earlier[earlier["transaction_time"] >= t - pd.Timedelta(days=30)]
        assert (
            row["txn_count_1h"] == (earlier["transaction_time"] >= t - pd.Timedelta(hours=1)).sum()
        )
        assert (
            row["txn_count_24h"]
            == (earlier["transaction_time"] >= t - pd.Timedelta(hours=24)).sum()
        )
        assert row["is_new_customer"] == earlier.empty
        if in_window.empty:
            assert pd.isna(row["avg_amount_30d"])
        else:
            assert row["avg_amount_30d"] == half_up_mean(in_window["amount"].tolist())
        if earlier.empty:
            assert pd.isna(row["minutes_since_last_txn"])
        else:
            gap = t - earlier["transaction_time"].max()
            assert row["minutes_since_last_txn"] == int(gap.total_seconds() // 60)
        assert row["usual_country_code"] == usual_country(earlier["country_code"].tolist())


def test_context_rows_are_valid_contract_payloads(
    small: pd.DataFrame, contract_validator: Callable[[Any, str], None]
) -> None:
    first_of_each = small.drop_duplicates("customer_id").head(20)
    with_history = small[~small["is_new_customer"]].head(20)
    for _, row in pd.concat([first_of_each, with_history]).iterrows():
        contract_validator(wire_context(row), "CustomerContext")


def test_metadata_states_synthetic(small: pd.DataFrame) -> None:
    meta = dataset_metadata(SMALL, small)
    assert meta["synthetic"] is True
    assert meta["rows"] == SMALL.rows
    assert meta["config"]["seed"] == 42
    assert sum(meta["fraudPatternCounts"].values()) == small["is_fraud"].sum()


@pytest.mark.parametrize(
    "bad",
    [
        {"fraud_rate": 0.0},
        {"fraud_rate": 0.6},
        {"days": 7},
        {"merchants": 0},
        {"rows": 100, "customers": 200},
    ],
)
def test_invalid_config_is_rejected(bad: dict[str, Any]) -> None:
    with pytest.raises(ValueError):
        GeneratorConfig(**bad)
