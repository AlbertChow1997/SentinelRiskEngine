"""Train, evaluate and save the fraud model (`DESIGN.md` section 9.5).

- Features come from `build_features()`, the same function `/v1/score` uses.
- Time-based split: the first 48 days train, the rest (the last 12 of 60) test. A random split
  would let the model learn from the future.
- `HistGradientBoostingClassifier` must beat a `LogisticRegression` baseline on PR-AUC.
- Fraud rows weigh FRAUD_CLASS_WEIGHT times a legitimate row. Without it the model scores too few
  frauds above 50 (recall 0.65 on the default data, bar 0.7). The weight lifts every probability a
  little, so `fraudProbability` is a ranking score, not a calibrated probability.
"""

import json
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import numpy.typing as npt
import pandas as pd
import sklearn
from sklearn.base import ClassifierMixin
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    precision_recall_curve,
    roc_auc_score,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from ml_scorer.api.schemas import ModelInfo, ModelMetrics, TrainingData
from ml_scorer.explain import Explainer
from ml_scorer.features import FEATURE_NAMES, build_features
from ml_scorer.scoring import to_score

MODEL_VERSION = "hgb-1.0.0"
ALGORITHM = "HistGradientBoostingClassifier"
TRAIN_DAYS = 48
FRAUD_CLASS_WEIGHT = 3.0
SEED = 42
THRESHOLDS = (50, 70)

# DESIGN.md 9.5 acceptance bar, and the level above which the synthetic data is too easy.
MIN_PR_AUC = 0.6
MIN_RECALL_AT_50 = 0.7
TOO_GOOD_PR_AUC = 0.98


@dataclass(frozen=True)
class Evaluation:
    pr_auc: float
    roc_auc: float
    precision: dict[int, float]  # by score threshold
    recall: dict[int, float]
    confusion: dict[int, list[list[int]]]  # [[tn, fp], [fn, tp]] at score >= threshold
    curve_precision: npt.NDArray[np.float64] = field(repr=False)
    curve_recall: npt.NDArray[np.float64] = field(repr=False)

    def metrics(self) -> ModelMetrics:
        return ModelMetrics(
            pr_auc=self.pr_auc,
            roc_auc=self.roc_auc,
            precision_at_50=self.precision[50],
            recall_at_50=self.recall[50],
            precision_at_70=self.precision[70],
            recall_at_70=self.recall[70],
        )


@dataclass(frozen=True)
class TrainingResult:
    model: HistGradientBoostingClassifier
    explainer: Explainer
    model_eval: Evaluation
    baseline_eval: Evaluation
    cutoff: datetime
    train_rows: int
    test_rows: int
    test_fraud_rate: float
    recall_by_pattern: dict[str, float]  # share of each fraud pattern's test rows at score >= 50
    trained_at: datetime

    @property
    def beats_baseline(self) -> bool:
        return self.model_eval.pr_auc > self.baseline_eval.pr_auc

    @property
    def meets_bar(self) -> bool:
        return (
            self.model_eval.pr_auc >= MIN_PR_AUC and self.model_eval.recall[50] >= MIN_RECALL_AT_50
        )

    @property
    def too_good(self) -> bool:
        return self.model_eval.pr_auc > TOO_GOOD_PR_AUC


def split_mask(times: pd.Series, start: datetime) -> npt.NDArray[np.bool_]:
    """True for training rows: `transaction_time < start + TRAIN_DAYS days`."""
    cutoff = pd.Timestamp(start) + pd.Timedelta(days=TRAIN_DAYS)
    return (pd.to_datetime(times, utc=True) < cutoff).to_numpy()


def evaluate(labels: npt.ArrayLike, probabilities: npt.ArrayLike) -> Evaluation:
    """Metrics on scores as `/v1/score` returns them (0-100 integers via `to_score`)."""
    y = np.asarray(labels, dtype=np.int64)
    p = np.asarray(probabilities, dtype=np.float64)
    scores = to_score(p)
    precision: dict[int, float] = {}
    recall: dict[int, float] = {}
    confusion: dict[int, list[list[int]]] = {}
    for threshold in THRESHOLDS:
        flagged = scores >= threshold
        tp = int((flagged & (y == 1)).sum())
        precision[threshold] = tp / int(flagged.sum()) if flagged.any() else 0.0
        recall[threshold] = tp / int((y == 1).sum())
        confusion[threshold] = confusion_matrix(y, flagged.astype(np.int64), labels=[0, 1]).tolist()
    curve_precision, curve_recall, _ = precision_recall_curve(y, p)
    return Evaluation(
        pr_auc=float(average_precision_score(y, p)),
        roc_auc=float(roc_auc_score(y, p)),
        precision=precision,
        recall=recall,
        confusion=confusion,
        curve_precision=curve_precision,
        curve_recall=curve_recall,
    )


def _fraud_probability(model: ClassifierMixin, features: pd.DataFrame) -> npt.NDArray[np.float64]:
    probabilities: npt.NDArray[np.float64] = model.predict_proba(features)[:, 1]
    return probabilities


def train(frame: pd.DataFrame, start: datetime) -> TrainingResult:
    """Fit the model and the baseline on days [start, start + 48 d) and evaluate on the rest."""
    features = build_features(frame)
    labels = frame["is_fraud"].to_numpy(dtype=np.int64)
    is_train = split_mask(frame["transaction_time"], start)
    if not is_train.any() or is_train.all():
        raise ValueError("the time split left the training or the test set empty")
    y_train, y_test = labels[is_train], labels[~is_train]
    if y_train.sum() == 0 or y_test.sum() == 0:
        raise ValueError("the training and the test set both need fraud rows")

    weights = {0: 1.0, 1: FRAUD_CLASS_WEIGHT}
    model = HistGradientBoostingClassifier(random_state=SEED, class_weight=weights)
    model.fit(features[is_train], y_train)
    baseline = make_pipeline(
        StandardScaler(), LogisticRegression(max_iter=1_000, class_weight=weights)
    )
    baseline.fit(features[is_train], y_train)

    model_p = _fraud_probability(model, features[~is_train])
    flagged = to_score(model_p) >= 50
    patterns = frame["fraud_pattern"].to_numpy()[~is_train]
    fraud = y_test == 1
    recall_by_pattern = {
        str(name): float(flagged[fraud & (patterns == name)].mean())
        for name in sorted(set(patterns[fraud]))
    }

    return TrainingResult(
        model=model,
        # Fitted on the training rows only, like the model.
        explainer=Explainer.fit(features[is_train], y_train),
        model_eval=evaluate(y_test, model_p),
        baseline_eval=evaluate(y_test, _fraud_probability(baseline, features[~is_train])),
        cutoff=start + timedelta(days=TRAIN_DAYS),
        train_rows=int(is_train.sum()),
        test_rows=int((~is_train).sum()),
        test_fraud_rate=float(y_test.mean()),
        recall_by_pattern=recall_by_pattern,
        trained_at=datetime.now(UTC).replace(microsecond=0),
    )


def model_info(result: TrainingResult, data: dict[str, Any]) -> ModelInfo:
    """`/v1/model-info` for this model; `data` is the generator's `.meta.json`."""
    days = data["config"]["days"]
    return ModelInfo(
        model_version=MODEL_VERSION,
        algorithm=ALGORITHM,
        trained_at=result.trained_at,
        features=FEATURE_NAMES,
        metrics=result.model_eval.metrics(),
        training_data=TrainingData(
            synthetic=True,
            description=(
                f"Synthetic, seed {data['config']['seed']}, {data['rows']:,} transactions over "
                f"{days} days; trained on the first {TRAIN_DAYS}, evaluated on the last "
                f"{days - TRAIN_DAYS}"
            ),
            rows=data["rows"],
            fraud_rate=data["fraudRate"],
        ),
    )


def metadata(result: TrainingResult, data: dict[str, Any]) -> dict[str, Any]:
    """`metadata.json`: the ModelInfo fields plus what is needed to reproduce and reload."""
    info = model_info(result, data).model_dump(mode="json", by_alias=True)
    return {
        **info,
        "baseline": {
            "algorithm": "LogisticRegression",
            "metrics": result.baseline_eval.metrics().model_dump(mode="json", by_alias=True),
        },
        "split": {
            "trainUntil": result.cutoff.isoformat(),
            "trainRows": result.train_rows,
            "testRows": result.test_rows,
            "testFraudRate": round(result.test_fraud_rate, 4),
        },
        "fraudClassWeight": FRAUD_CLASS_WEIGHT,
        "explanations": result.explainer.to_json(),
        "generatorVersion": data.get("generatorVersion"),
        # joblib files only load reliably with the scikit-learn version that wrote them.
        "sklearnVersion": sklearn.__version__,
    }


def save_model(result: TrainingResult, meta: dict[str, Any], models_dir: Path) -> None:
    """Write `model.joblib` and `metadata.json` into `models_dir`."""
    models_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(result.model, models_dir / "model.joblib")
    (models_dir / "metadata.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
