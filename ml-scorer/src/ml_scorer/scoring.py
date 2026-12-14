"""Probability to 0-100 score, shared by evaluation (RISK-53) and `/v1/score` (RISK-54)."""

import numpy as np
import numpy.typing as npt
from sklearn.base import ClassifierMixin

from ml_scorer.api.schemas import ScoreRequest, ScoreResponse
from ml_scorer.explain import Explainer
from ml_scorer.features import build_features, request_frame


def to_score(probability: npt.ArrayLike) -> npt.NDArray[np.int64]:
    """`round(fraudProbability x 100)`, rounding halves up (0.495 -> 50), as `DESIGN.md` 9.7 says.

    Python's `round()` and `np.round()` round halves to even, which would put 0.125 at 12, not 13.
    """
    scaled = np.asarray(probability, dtype=np.float64) * 100
    return np.floor(scaled + 0.5).astype(np.int64)


def score_transaction(
    model: ClassifierMixin,
    model_version: str,
    explainer: Explainer | None,
    request: ScoreRequest,
) -> ScoreResponse:
    """Score one request with the features training used (`build_features`)."""
    features = build_features(request_frame(request))
    probability = float(model.predict_proba(features)[0, 1])
    return ScoreResponse(
        transaction_id=request.transaction_id,
        score=int(to_score(probability)),
        fraud_probability=probability,
        model_version=model_version,
        factors=explainer.factors(request, features.iloc[0]) if explainer else [],
    )
