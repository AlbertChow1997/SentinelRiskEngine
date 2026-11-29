from datetime import UTC, datetime, timedelta

import numpy as np
import pandas as pd
import pytest

from ml_scorer.scoring import to_score
from ml_scorer.synthetic import GeneratorConfig, generate_transactions
from ml_scorer.training import TRAIN_DAYS, evaluate, split_mask, train

START = datetime(2026, 9, 1, tzinfo=UTC)


@pytest.mark.parametrize(
    ("probability", "score"),
    [
        (0.0, 0),
        (0.004, 0),
        (0.005, 1),
        (0.125, 13),
        (0.494, 49),
        (0.495, 50),
        (0.7, 70),
        (1.0, 100),
    ],
)
def test_score_rounds_halves_up(probability: float, score: int) -> None:
    # 0.125 -> 13 shows it is not banker's rounding (round() would give 12).
    assert to_score([probability]).tolist() == [score]


def test_split_is_by_time_and_the_cutoff_belongs_to_the_test_set() -> None:
    cutoff = START + timedelta(days=TRAIN_DAYS)
    times = pd.Series(
        pd.to_datetime([START, cutoff - timedelta(seconds=1), cutoff, cutoff + timedelta(days=1)])
    )
    assert split_mask(times, START).tolist() == [True, True, False, False]


def test_evaluate_on_known_scores() -> None:
    labels = [0, 0, 0, 1, 1, 1]
    probabilities = [0.1, 0.55, 0.75, 0.4, 0.6, 0.9]  # scores 10, 55, 75, 40, 60, 90
    result = evaluate(labels, probabilities)
    assert result.precision[50] == pytest.approx(2 / 4)
    assert result.recall[50] == pytest.approx(2 / 3)
    assert result.precision[70] == pytest.approx(1 / 2)
    assert result.recall[70] == pytest.approx(1 / 3)
    assert result.confusion[50] == [[1, 2], [1, 2]]
    assert 0 < result.pr_auc < 1
    assert 0 < result.roc_auc < 1


def test_nothing_flagged_gives_zero_precision_not_an_error() -> None:
    result = evaluate([0, 1], [0.1, 0.2])
    assert result.precision[50] == 0.0
    assert result.recall[50] == 0.0


def test_training_needs_rows_on_both_sides_of_the_split() -> None:
    frame = generate_transactions(GeneratorConfig(rows=2_000, customers=150, merchants=40, days=30))
    with pytest.raises(ValueError, match="empty"):
        train(frame, start=START)  # 30 days of data: everything falls before day 48


def test_training_needs_fraud_in_the_test_set() -> None:
    frame = generate_transactions(GeneratorConfig(rows=2_000, customers=150, merchants=40))
    is_test = ~split_mask(frame["transaction_time"], START)
    frame.loc[is_test, "is_fraud"] = np.int64(0)
    with pytest.raises(ValueError, match="fraud rows"):
        train(frame, start=START)
