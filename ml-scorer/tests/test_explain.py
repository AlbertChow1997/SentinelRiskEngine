from typing import Any

import numpy as np
import pandas as pd
import pytest

from ml_scorer.api.schemas import ScoreRequest
from ml_scorer.explain import DESCRIPTIONS, EXPLAINED_FEATURES, Explainer, FeatureProfile
from ml_scorer.features import FEATURE_NAMES, build_features, request_frame
from ml_scorer.training import TrainingResult

SPIKE = {
    "transactionId": "tx-002",
    "amount": 520.00,
    "currency": "EUR",
    "countryCode": "US",
    "transactionTime": "2026-11-18T02:14:00Z",
    "customerContext": {
        "txnCount1h": 1,
        "txnCount24h": 3,
        "avgAmount30d": 42.10,
        "minutesSinceLastTxn": 12,
        "usualCountryCode": "IE",
        "isNewCustomer": False,
    },
}

NEW_CUSTOMER = {
    **SPIKE,
    "countryCode": "IE",
    "transactionTime": "2026-11-18T14:30:00Z",
    "customerContext": {
        "txnCount1h": 0,
        "txnCount24h": 0,
        "avgAmount30d": None,
        "minutesSinceLastTxn": None,
        "usualCountryCode": None,
        "isNewCustomer": True,
    },
}


def features_of(payload: dict[str, Any]) -> tuple[ScoreRequest, pd.Series]:
    request = ScoreRequest.model_validate(payload)
    return request, build_features(request_frame(request)).iloc[0]


def uniform_explainer(strengths: dict[str, float]) -> Explainer:
    """Every feature spread evenly over 0..100, so position(x) is about x / 100."""
    percentiles = tuple(float(v) for v in range(101))
    return Explainer(
        {name: FeatureProfile(strengths.get(name, 0.0), percentiles) for name in FEATURE_NAMES}
    )


def test_position_uses_mid_rank() -> None:
    profile = FeatureProfile(1.0, (0.0, 0.0, 1.0, 1.0))

    assert profile.position(-1) == 0
    assert profile.position(0) == 0.25
    assert profile.position(0.5) == 0.5
    assert profile.position(1) == 0.75
    assert profile.position(2) == 1


def test_rare_binary_value_gets_a_large_contribution() -> None:
    # 5 % of training rows have the flag set.
    values = np.r_[np.zeros(95), np.ones(5)]
    explainer = Explainer.fit(
        pd.DataFrame({name: values for name in FEATURE_NAMES}), np.r_[np.zeros(95), np.ones(5)]
    )
    profile = explainer.profiles["isNight"]

    assert profile.strength == 1.0
    assert profile.contribution(1) > 0.9
    assert abs(profile.contribution(0)) < 0.1


def test_strength_follows_the_direction_of_fraud() -> None:
    rng = np.random.default_rng(0)
    labels = rng.integers(0, 2, 2_000)
    frame = pd.DataFrame({name: rng.normal(size=2_000) for name in FEATURE_NAMES})
    frame["logAmount"] += 2 * labels  # higher for fraud
    frame["minutesSinceLastTxn"] -= 2 * labels  # lower for fraud

    profiles = Explainer.fit(frame, labels).profiles

    assert profiles["logAmount"].strength > 0.5
    assert profiles["minutesSinceLastTxn"].strength < -0.5
    assert abs(profiles["hourOfDay"].strength) < 0.1


def test_json_round_trip_and_missing_feature() -> None:
    explainer = uniform_explainer({"logAmount": 0.4})

    assert Explainer.from_json(explainer.to_json()) == explainer
    data = explainer.to_json()
    del data["isNight"]
    with pytest.raises(ValueError, match="isNight"):
        Explainer.from_json(data)


def test_top_three_ranked_by_size_of_contribution() -> None:
    explainer = uniform_explainer({"logAmount": 0.2, "txnCount24h": -0.9, "isNight": 0.5})
    request, features = features_of(SPIKE)

    factors = explainer.factors(request, features)

    # Every value here sits low on 0..100. txnCount24h = 3 is low where fraud goes with low
    # values, so it raises the risk; isNight and logAmount are low where fraud goes with high
    # values, so they lower it.
    assert [f.feature for f in factors] == ["txnCount24h", "isNight", "logAmount"]
    assert [f.contribution for f in factors] == [0.84, -0.49, -0.17]


def test_hour_of_day_is_never_a_factor() -> None:
    request, features = features_of(SPIKE)

    factors = uniform_explainer({"hourOfDay": 1.0}).factors(request, features)

    assert "hourOfDay" not in {f.feature for f in factors}
    assert set(DESCRIPTIONS) == set(EXPLAINED_FEATURES)


def test_ties_keep_feature_order() -> None:
    request, features = features_of(SPIKE)

    factors = uniform_explainer({}).factors(request, features)

    assert [f.feature for f in factors] == EXPLAINED_FEATURES[:3]


def test_descriptions_for_the_amount_spike() -> None:
    request, features = features_of(SPIKE)
    text = {name: DESCRIPTIONS[name](request, features) for name in EXPLAINED_FEATURES}
    assert text["logAmount"] == "Amount 520.00 EUR"
    assert text["amountToAvgRatio"] == "Amount is 12.4x the customer's 30-day average"
    assert text["isNight"] == "Transaction at 02:14 UTC, inside the 00:00-05:59 night window"
    assert text["txnCount1h"] == "1 earlier transaction from this customer in the last 1h"
    assert text["txnCount24h"] == "3 earlier transactions from this customer in the last 24h"
    assert text["minutesSinceLastTxn"] == "Last transaction was 12 minutes ago"
    assert text["countryMismatch"] == "Country US differs from the customer's usual country IE"
    assert text["isNewCustomer"] == "Returning customer"
    assert text["isHighRiskCountry"] == "Country US is not on the high-risk country list"


def test_descriptions_without_customer_history() -> None:
    request, features = features_of(NEW_CUSTOMER)
    text = {name: DESCRIPTIONS[name](request, features) for name in EXPLAINED_FEATURES}

    assert text["amountToAvgRatio"] == "No 30-day average amount for this customer yet"
    assert text["minutesSinceLastTxn"] == "No earlier transaction from this customer"
    assert text["countryMismatch"] == "No usual country for this customer yet"
    assert text["isNewCustomer"] == "First transaction of a new customer"
    assert text["isNight"].endswith("outside the 00:00-05:59 night window")


def test_trained_explainer_flags_the_spike_signals(small_result: TrainingResult) -> None:
    request, features = features_of(SPIKE)

    factors = small_result.explainer.factors(request, features)

    assert len(factors) == 3
    assert all(f.contribution > 0 for f in factors)
    assert {"amountToAvgRatio", "countryMismatch", "isNight"} & {f.feature for f in factors}
