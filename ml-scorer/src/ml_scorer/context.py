"""Customer context from earlier transactions, built as the Risk Engine does (`DESIGN.md` 7.4).

Training rows must carry the same `customerContext` the Risk Engine sends at serving time, so this
module follows section 7.4 exactly. For a row at time t, only the same customer's rows with
`transaction_time < t` count: the current row and rows at the same instant are excluded, and no
later row can change the result.

| Field                    | Window          | Empty history |
|--------------------------|-----------------|---------------|
| `txn_count_1h`           | [t - 60 min, t) | 0             |
| `txn_count_24h`          | [t - 24 h, t)   | 0             |
| `avg_amount_30d`         | [t - 30 d, t)   | null          |
| `minutes_since_last_txn` | latest row < t  | null          |
| `usual_country_code`     | [t - 90 d, t)   | null          |
| `is_new_customer`        | any row < t     | true          |
"""

from collections import Counter

import numpy as np
import numpy.typing as npt
import pandas as pd

CONTEXT_COLUMNS = [
    "txn_count_1h",
    "txn_count_24h",
    "avg_amount_30d",
    "minutes_since_last_txn",
    "usual_country_code",
    "is_new_customer",
]

_ONE_HOUR = np.timedelta64(1, "h")
_ONE_DAY = np.timedelta64(24, "h")
_THIRTY_DAYS = np.timedelta64(30 * 24, "h")
_NINETY_DAYS = np.timedelta64(90 * 24, "h")
_ONE_MINUTE = np.timedelta64(1, "m")


def usual_country(countries: list[str]) -> str | None:
    """Most frequent country; a tie goes to the alphabetically first code (deterministic)."""
    if not countries:
        return None
    counts = Counter(countries)
    return min(counts, key=lambda code: (-counts[code], code))


def average_cents(total_cents: int, count: int) -> float:
    """Average of whole-cent amounts in euros, rounded half-up to the cent (BigDecimal HALF_UP)."""
    return (2 * total_cents + count) // (2 * count) / 100


def compute_customer_context(transactions: pd.DataFrame) -> pd.DataFrame:
    """Return the six context columns for each row, indexed like `transactions`.

    Needs `customer_id`, `transaction_time` (timezone-aware), `amount` (2 decimals) and
    `country_code`. Amounts are summed in whole cents, so `avg_amount_30d` is exact before it is
    rounded half-up to 2 decimals. `minutes_since_last_txn` is whole minutes, rounded down.
    """
    n = len(transactions)
    count_1h = np.zeros(n, dtype=np.int64)
    count_24h = np.zeros(n, dtype=np.int64)
    avg_30d = np.full(n, np.nan)
    minutes = np.full(n, -1, dtype=np.int64)
    country: list[str | None] = [None] * n

    utc = transactions["transaction_time"].dt.tz_convert("UTC").dt.tz_localize(None)
    frame = pd.DataFrame(
        {
            "position": np.arange(n),
            "customer_id": transactions["customer_id"].to_numpy(),
            "time": utc.to_numpy(dtype="datetime64[ns]"),
            "cents": np.round(transactions["amount"].to_numpy(dtype=np.float64) * 100),
            "country": transactions["country_code"].to_numpy(dtype=object),
        }
    ).sort_values(["customer_id", "time", "position"], kind="stable")

    for _, group in frame.groupby("customer_id", sort=False):
        positions: npt.NDArray[np.int64] = group["position"].to_numpy(dtype=np.int64)
        times: npt.NDArray[np.datetime64] = group["time"].to_numpy(dtype="datetime64[ns]")
        cents: npt.NDArray[np.int64] = group["cents"].to_numpy(dtype=np.int64)
        countries: list[str] = group["country"].tolist()

        # Index of the first row at or after each bound: rows [lo, before) are in [bound, t).
        before = np.searchsorted(times, times, side="left")
        lo_1h = np.searchsorted(times, times - _ONE_HOUR, side="left")
        lo_24h = np.searchsorted(times, times - _ONE_DAY, side="left")
        lo_30d = np.searchsorted(times, times - _THIRTY_DAYS, side="left")
        lo_90d = np.searchsorted(times, times - _NINETY_DAYS, side="left")

        count_1h[positions] = before - lo_1h
        count_24h[positions] = before - lo_24h

        cumulative = np.concatenate(([0], np.cumsum(cents)))
        has_history = before > 0
        previous = times[np.maximum(before - 1, 0)]
        gaps = ((times - previous) // _ONE_MINUTE).astype(np.int64)

        for i, position in enumerate(positions):
            in_30d = int(before[i] - lo_30d[i])
            if in_30d:
                total = int(cumulative[before[i]] - cumulative[lo_30d[i]])
                avg_30d[position] = average_cents(total, in_30d)
            if has_history[i]:
                minutes[position] = gaps[i]
            country[position] = usual_country(countries[lo_90d[i] : before[i]])

    return pd.DataFrame(
        {
            "txn_count_1h": count_1h,
            "txn_count_24h": count_24h,
            "avg_amount_30d": avg_30d,
            "minutes_since_last_txn": pd.array(
                [int(m) if m >= 0 else pd.NA for m in minutes], dtype="Int64"
            ),
            # Object dtype keeps `None`; pandas 3 would otherwise infer strings and store NaN.
            "usual_country_code": pd.Series(country, index=transactions.index, dtype=object),
            "is_new_customer": minutes < 0,
        },
        index=transactions.index,
    )
