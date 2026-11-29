"""Probability to 0-100 score, shared by evaluation (RISK-53) and `/v1/score` (RISK-54)."""

import numpy as np
import numpy.typing as npt


def to_score(probability: npt.ArrayLike) -> npt.NDArray[np.int64]:
    """`round(fraudProbability x 100)`, rounding halves up (0.495 -> 50), as `DESIGN.md` 9.7 says.

    Python's `round()` and `np.round()` round halves to even, which would put 0.125 at 12, not 13.
    """
    scaled = np.asarray(probability, dtype=np.float64) * 100
    return np.floor(scaled + 0.5).astype(np.int64)
