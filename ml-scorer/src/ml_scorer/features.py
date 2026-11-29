"""Model features from a transaction and its customer context (`DESIGN.md` section 9.4).

One function, two callers: `train.py` passes the whole training frame to `build_features()` and
`/v1/score` passes the one-row frame from `request_frame()`. Computing every feature here, and
only here, keeps training and serving from drifting apart (training-serving skew).

| Feature               | Rule                                                      |
|-----------------------|-----------------------------------------------------------|
| `logAmount`           | ln(1 + amount)                                            |
| `amountToAvgRatio`    | amount / avgAmount30d; 1.0 when there is no average       |
| `hourOfDay`           | hour of transactionTime in UTC (local time is v1.1)       |
| `isNight`             | 1 when hourOfDay is 0-5                                   |
| `txnCount1h`          | context                                                   |
| `txnCount24h`         | context                                                   |
| `minutesSinceLastTxn` | context; 99,999 when there is no earlier transaction      |
| `countryMismatch`     | 1 when usualCountryCode is known and differs from country |
| `isNewCustomer`       | context                                                   |
| `isHighRiskCountry`   | 1 when the country is in HIGH_RISK_COUNTRIES              |
"""

import numpy as np
import pandas as pd

from ml_scorer.api.schemas import ScoreRequest
from ml_scorer.context import CONTEXT_COLUMNS

FEATURE_NAMES = [
    "logAmount",
    "amountToAvgRatio",
    "hourOfDay",
    "isNight",
    "txnCount1h",
    "txnCount24h",
    "minutesSinceLastTxn",
    "countryMismatch",
    "isNewCustomer",
    "isHighRiskCountry",
]

INPUT_COLUMNS = ["amount", "country_code", "transaction_time", *CONTEXT_COLUMNS]

# Must match the Risk Engine's `high-risk-countries` rule config (`DESIGN.md` section 7). The list
# there is illustrative; change both together.
HIGH_RISK_COUNTRIES = frozenset({"KP", "IR", "SY", "RU"})

RATIO_FALLBACK = 1.0
MINUTES_FALLBACK = 99_999
NIGHT_LAST_HOUR = 5


def build_features(frame: pd.DataFrame) -> pd.DataFrame:
    """Return the FEATURE_NAMES columns (float64, in that order), indexed like `frame`.

    `frame` needs INPUT_COLUMNS with snake_case names, as produced by the synthetic generator.
    Missing context values may be None, NaN or pd.NA (a CSV round trip turns None into NaN).
    Naive timestamps are read as UTC.
    """
    missing = [column for column in INPUT_COLUMNS if column not in frame.columns]
    if missing:
        raise ValueError(f"missing input columns: {missing}")

    amount = frame["amount"].astype("float64")
    # A zero average cannot come from real amounts (all > 0); treat it as missing, not infinity.
    average = pd.to_numeric(frame["avg_amount_30d"], errors="coerce").astype("float64")
    ratio = (amount / average.where(average > 0)).fillna(RATIO_FALLBACK)

    # utc=True converts aware timestamps to UTC and reads naive ones as UTC.
    hour = pd.to_datetime(frame["transaction_time"], utc=True).dt.hour

    minutes = pd.to_numeric(frame["minutes_since_last_txn"], errors="coerce").astype("float64")
    usual = frame["usual_country_code"]
    country = frame["country_code"]

    features = pd.DataFrame(
        {
            "logAmount": np.log1p(amount),
            "amountToAvgRatio": ratio,
            "hourOfDay": hour,
            "isNight": hour <= NIGHT_LAST_HOUR,
            "txnCount1h": frame["txn_count_1h"],
            "txnCount24h": frame["txn_count_24h"],
            "minutesSinceLastTxn": minutes.fillna(MINUTES_FALLBACK),
            # No usual country yet (no history) is not a mismatch; isNewCustomer covers that case.
            "countryMismatch": usual.notna() & (usual != country),
            "isNewCustomer": frame["is_new_customer"],
            "isHighRiskCountry": country.isin(HIGH_RISK_COUNTRIES),
        },
        index=frame.index,
    )
    return features.astype("float64")[FEATURE_NAMES]


def request_frame(request: ScoreRequest) -> pd.DataFrame:
    """The one-row INPUT_COLUMNS frame for a `/v1/score` request."""
    context = request.customer_context
    row = {
        "amount": request.amount,
        "country_code": request.country_code,
        "transaction_time": request.transaction_time,
        "txn_count_1h": context.txn_count_1h,
        "txn_count_24h": context.txn_count_24h,
        "avg_amount_30d": context.avg_amount_30d,
        "minutes_since_last_txn": context.minutes_since_last_txn,
        "usual_country_code": context.usual_country_code,
        "is_new_customer": context.is_new_customer,
    }
    # Object dtype keeps None in the nullable columns (see `context.py`).
    return pd.DataFrame({name: pd.Series([value], dtype=object) for name, value in row.items()})
