"""Top-3 factor explanations for `/v1/score` (`DESIGN.md` section 9.6). A heuristic; SHAP is v1.1.

Training stores two things per feature, fitted on the training rows only:

- `percentiles`: the 0th to 100th percentile of the feature, to place a request's value.
- `strength`: 2 x AUC - 1 of the feature on its own against the fraud label, in [-1, 1]. Positive
  means higher values go with fraud, and the size says how strongly.

For a request, `contribution = strength x (2 x F(x) - 1)`, where F(x) is the mid-rank share of
training values below x. A value that is high (or rare) for a feature where high means fraud gets
a large positive contribution; a typical value gets about zero. Features are ranked by the size of
their contribution, so a normal payment shows what lowers its risk.

`hourOfDay` is profiled but never shown: risk is highest at night (low hours) yet not at the
lowest-to-highest end of the scale, so a one-direction rule misreads it. `isNight` carries that
signal.

The contribution explains the features, not the model: it ignores interactions, and the sizes are
not on the scale of `fraudProbability`.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import numpy as np
import numpy.typing as npt
import pandas as pd
from sklearn.metrics import roc_auc_score

from ml_scorer.api.schemas import MlFactor, ScoreRequest
from ml_scorer.features import FEATURE_NAMES, NIGHT_LAST_HOUR

TOP_FACTORS = 3
EXPLAINED_FEATURES = [name for name in FEATURE_NAMES if name != "hourOfDay"]
PERCENTILES = np.linspace(0, 100, 101)


@dataclass(frozen=True)
class FeatureProfile:
    strength: float
    percentiles: tuple[float, ...]

    def position(self, value: float) -> float:
        """Mid-rank share of training values below `value`, from the stored percentiles."""
        q = np.asarray(self.percentiles)
        below = int((q < value).sum())
        equal = int((q == value).sum())
        return (below + 0.5 * equal) / len(q)

    def contribution(self, value: float) -> float:
        return self.strength * (2 * self.position(value) - 1)


@dataclass(frozen=True)
class Explainer:
    profiles: dict[str, FeatureProfile]

    @classmethod
    def fit(cls, features: pd.DataFrame, labels: npt.ArrayLike) -> "Explainer":
        y = np.asarray(labels)
        profiles = {}
        for name in FEATURE_NAMES:
            column = features[name].to_numpy(dtype=np.float64)
            strength = 2 * float(roc_auc_score(y, column)) - 1
            percentiles = tuple(float(v) for v in np.percentile(column, PERCENTILES))
            profiles[name] = FeatureProfile(round(strength, 4), percentiles)
        return cls(profiles)

    def to_json(self) -> dict[str, Any]:
        return {
            name: {"strength": p.strength, "percentiles": list(p.percentiles)}
            for name, p in self.profiles.items()
        }

    @classmethod
    def from_json(cls, data: dict[str, Any]) -> "Explainer":
        missing = set(FEATURE_NAMES) - set(data)
        if missing:
            raise ValueError(f"explanations missing for features {sorted(missing)}")
        return cls(
            {
                name: FeatureProfile(
                    float(data[name]["strength"]), tuple(data[name]["percentiles"])
                )
                for name in FEATURE_NAMES
            }
        )

    def factors(self, request: ScoreRequest, features: pd.Series) -> list[MlFactor]:
        """The TOP_FACTORS features with the largest contribution, largest first.

        `features` is the request's row of `build_features()`. Ties keep EXPLAINED_FEATURES order.
        """
        contributions = {
            name: self.profiles[name].contribution(float(features[name]))
            for name in EXPLAINED_FEATURES
        }
        ranked = sorted(EXPLAINED_FEATURES, key=lambda name: -abs(contributions[name]))
        return [
            MlFactor(
                feature=name,
                description=DESCRIPTIONS[name](request, features),
                contribution=round(contributions[name], 2),
            )
            for name in ranked[:TOP_FACTORS]
        ]


def _time(request: ScoreRequest) -> str:
    return pd.Timestamp(request.transaction_time).tz_convert("UTC").strftime("%H:%M")


def _amount_ratio(request: ScoreRequest, f: pd.Series) -> str:
    if request.customer_context.avg_amount_30d is None:
        return "No 30-day average amount for this customer yet"
    return f"Amount is {f['amountToAvgRatio']:.1f}x the customer's 30-day average"


def _night(request: ScoreRequest, f: pd.Series) -> str:
    window = f"00:00-{NIGHT_LAST_HOUR:02d}:59"
    where = "inside" if f["isNight"] else "outside"
    return f"Transaction at {_time(request)} UTC, {where} the {window} night window"


def _count(window: str) -> Callable[[ScoreRequest, pd.Series], str]:
    def describe(request: ScoreRequest, f: pd.Series) -> str:
        count = int(f[f"txnCount{window}"])
        noun = "transaction" if count == 1 else "transactions"
        return f"{count} earlier {noun} from this customer in the last {window}"

    return describe


def _minutes(request: ScoreRequest, f: pd.Series) -> str:
    minutes = request.customer_context.minutes_since_last_txn
    if minutes is None:
        return "No earlier transaction from this customer"
    return f"Last transaction was {minutes} minutes ago"


def _country(request: ScoreRequest, f: pd.Series) -> str:
    usual = request.customer_context.usual_country_code
    if usual is None:
        return "No usual country for this customer yet"
    if f["countryMismatch"]:
        return f"Country {request.country_code} differs from the customer's usual country {usual}"
    return "Country matches the customer's usual country"


def _new_customer(request: ScoreRequest, f: pd.Series) -> str:
    return "First transaction of a new customer" if f["isNewCustomer"] else "Returning customer"


def _high_risk(request: ScoreRequest, f: pd.Series) -> str:
    on_list = "is" if f["isHighRiskCountry"] else "is not"
    return f"Country {request.country_code} {on_list} on the high-risk country list"


# One sentence per feature for analysts: request values only, no personal data.
DESCRIPTIONS: dict[str, Callable[[ScoreRequest, pd.Series], str]] = {
    "logAmount": lambda r, f: f"Amount {r.amount:,.2f} {r.currency}",
    "amountToAvgRatio": _amount_ratio,
    "isNight": _night,
    "txnCount1h": _count("1h"),
    "txnCount24h": _count("24h"),
    "minutesSinceLastTxn": _minutes,
    "countryMismatch": _country,
    "isNewCustomer": _new_customer,
    "isHighRiskCountry": _high_risk,
}
