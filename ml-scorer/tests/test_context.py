from datetime import UTC, datetime, timedelta

import pandas as pd
import pytest

from ml_scorer.context import compute_customer_context, usual_country

T = datetime(2026, 9, 20, 12, 0, tzinfo=UTC)


def frame(rows: list[tuple[str, datetime, float, str]]) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "customer_id": [r[0] for r in rows],
            "transaction_time": pd.to_datetime([r[1] for r in rows], utc=True),
            "amount": [r[2] for r in rows],
            "country_code": [r[3] for r in rows],
        }
    )


def context_of_last(rows: list[tuple[str, datetime, float, str]]) -> pd.Series:
    return compute_customer_context(frame(rows)).iloc[-1]


def test_first_transaction_has_null_history() -> None:
    ctx = context_of_last([("c1", T, 10.0, "IE")])
    assert ctx["txn_count_1h"] == 0
    assert ctx["txn_count_24h"] == 0
    assert pd.isna(ctx["avg_amount_30d"])
    assert pd.isna(ctx["minutes_since_last_txn"])
    assert ctx["usual_country_code"] is None
    assert ctx["is_new_customer"]


@pytest.mark.parametrize(
    ("earlier", "in_1h", "in_24h"),
    [
        (timedelta(minutes=60), 1, 1),  # exactly t - 60 min: window start is inclusive
        (timedelta(minutes=60, seconds=1), 0, 1),
        (timedelta(hours=24), 0, 1),  # exactly t - 24 h: inclusive
        (timedelta(hours=24, seconds=1), 0, 0),
    ],
)
def test_count_window_boundaries(earlier: timedelta, in_1h: int, in_24h: int) -> None:
    ctx = context_of_last([("c1", T - earlier, 10.0, "IE"), ("c1", T, 10.0, "IE")])
    assert ctx["txn_count_1h"] == in_1h
    assert ctx["txn_count_24h"] == in_24h
    assert not ctx["is_new_customer"]


def test_average_uses_only_last_30_days() -> None:
    ctx = context_of_last(
        [
            ("c1", T - timedelta(days=30, seconds=1), 1000.0, "IE"),  # outside
            ("c1", T - timedelta(days=30), 10.0, "IE"),  # boundary: inside
            ("c1", T - timedelta(days=1), 20.0, "IE"),
            ("c1", T, 500.0, "IE"),  # current row never counts
        ]
    )
    assert ctx["avg_amount_30d"] == 15.0


def test_average_is_null_when_history_is_older_than_30_days() -> None:
    ctx = context_of_last([("c1", T - timedelta(days=31), 10.0, "IE"), ("c1", T, 10.0, "IE")])
    assert pd.isna(ctx["avg_amount_30d"])
    assert not ctx["is_new_customer"]
    assert ctx["minutes_since_last_txn"] == 31 * 24 * 60


def test_average_rounds_half_up_to_the_cent() -> None:
    ctx = context_of_last(
        [
            ("c1", T - timedelta(hours=2), 0.01, "IE"),
            ("c1", T - timedelta(hours=1), 0.04, "IE"),
            ("c1", T, 1.0, "IE"),
        ]
    )
    assert ctx["avg_amount_30d"] == 0.03  # 0.025 rounds up; banker's rounding would give 0.02


def test_minutes_since_last_rounds_down() -> None:
    ctx = context_of_last(
        [("c1", T - timedelta(minutes=5, seconds=59), 1.0, "IE"), ("c1", T, 1.0, "IE")]
    )
    assert ctx["minutes_since_last_txn"] == 5


def test_same_instant_rows_do_not_see_each_other() -> None:
    result = compute_customer_context(frame([("c1", T, 10.0, "IE"), ("c1", T, 20.0, "FR")]))
    assert result["is_new_customer"].tolist() == [True, True]
    assert result["txn_count_1h"].tolist() == [0, 0]


def test_other_customers_and_later_rows_are_ignored() -> None:
    rows = [
        ("c2", T - timedelta(minutes=10), 99.0, "FR"),
        ("c1", T - timedelta(minutes=30), 10.0, "IE"),
        ("c1", T, 10.0, "IE"),
    ]
    before = compute_customer_context(frame(rows)).iloc[2]
    with_future = compute_customer_context(
        frame([*rows, ("c1", T + timedelta(minutes=1), 999.0, "US")])
    )
    assert before.equals(with_future.iloc[2])
    assert before["txn_count_1h"] == 1
    assert before["usual_country_code"] == "IE"


def test_usual_country_window_is_90_days() -> None:
    ctx = context_of_last(
        [
            ("c1", T - timedelta(days=91), 1.0, "FR"),
            ("c1", T - timedelta(days=91), 1.0, "FR"),
            ("c1", T - timedelta(days=2), 1.0, "IE"),
            ("c1", T, 1.0, "FR"),
        ]
    )
    assert ctx["usual_country_code"] == "IE"


def test_usual_country_tie_goes_to_alphabetically_first() -> None:
    assert usual_country(["IE", "FR", "IE", "FR"]) == "FR"
    assert usual_country(["IE", "FR", "IE"]) == "IE"
    assert usual_country([]) is None


def test_result_keeps_input_order_and_index() -> None:
    rows = frame([("c1", T, 1.0, "IE"), ("c1", T - timedelta(minutes=1), 1.0, "FR")])
    rows.index = pd.Index([10, 20])
    result = compute_customer_context(rows)
    assert result.index.tolist() == [10, 20]
    assert result.loc[10, "minutes_since_last_txn"] == 1
    assert result.loc[10, "usual_country_code"] == "FR"
    assert result.loc[20, "is_new_customer"]
    assert result.loc[20, "usual_country_code"] is None
