"""End to end on 2,000 generated rows: data -> features -> train -> artefacts -> reload."""

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import pytest

from ml_scorer.api.schemas import ModelInfo
from ml_scorer.features import FEATURE_NAMES, build_features
from ml_scorer.report import CURVE_FILE, REPORT_FILE, write_report
from ml_scorer.synthetic import GeneratorConfig, dataset_metadata, generate_transactions
from ml_scorer.training import TrainingResult, metadata, model_info, save_model, train

CONFIG = GeneratorConfig(rows=2_000, customers=150, merchants=40)


@pytest.fixture(scope="module")
def frame() -> pd.DataFrame:
    return generate_transactions(CONFIG)


@pytest.fixture(scope="module")
def data(frame: pd.DataFrame) -> dict[str, Any]:
    # Round-trip through JSON, as train.py reads the generator's .meta.json.
    meta: dict[str, Any] = json.loads(json.dumps(dataset_metadata(CONFIG, frame)))
    return meta


@pytest.fixture(scope="module")
def result(frame: pd.DataFrame) -> TrainingResult:
    return train(frame, start=CONFIG.start)


def test_pipeline_trains_and_beats_chance(result: TrainingResult) -> None:
    assert result.train_rows + result.test_rows == CONFIG.rows
    # Even on 2,000 rows the model must rank fraud far above the base rate.
    assert result.model_eval.pr_auc > 5 * result.test_fraud_rate
    assert set(result.recall_by_pattern) <= {
        "amount_spike",
        "burst",
        "foreign_night",
        "new_customer_high_amount",
        "hidden",
    }


def test_metadata_matches_the_model_info_contract(
    result: TrainingResult,
    data: dict[str, Any],
    contract_validator: Callable[[Any, str], None],
) -> None:
    meta = metadata(result, data)
    contract_validator(meta, "ModelInfo")
    info = ModelInfo.model_validate(meta)  # extra fields are ignored
    assert info.features == FEATURE_NAMES
    assert info.training_data.synthetic
    assert info.training_data.rows == CONFIG.rows
    assert meta["sklearnVersion"]
    assert meta["baseline"]["algorithm"] == "LogisticRegression"
    assert info == model_info(result, data)


def test_saved_model_reloads_with_identical_predictions(
    result: TrainingResult, data: dict[str, Any], frame: pd.DataFrame, tmp_path: Path
) -> None:
    save_model(result, metadata(result, data), tmp_path)
    reloaded = joblib.load(tmp_path / "model.joblib")
    features = build_features(frame.head(200))
    np.testing.assert_array_equal(
        reloaded.predict_proba(features), result.model.predict_proba(features)
    )
    saved = json.loads((tmp_path / "metadata.json").read_text(encoding="utf-8"))
    assert saved["modelVersion"] == "hgb-1.0.0"


def test_report_is_written_and_labelled_synthetic(result: TrainingResult, tmp_path: Path) -> None:
    path = write_report(result, "Synthetic test data", tmp_path)
    text = path.read_text(encoding="utf-8")
    assert path.name == REPORT_FILE
    assert "**Synthetic data.**" in text
    assert "LogisticRegression (baseline)" in text
    assert f"]({CURVE_FILE})" in text
    assert (tmp_path / CURVE_FILE).stat().st_size > 0
