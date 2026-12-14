"""End to end on 2,000 generated rows: data -> features -> train -> artefacts -> reload."""

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from ml_scorer.api.schemas import ModelInfo
from ml_scorer.features import FEATURE_NAMES, build_features
from ml_scorer.report import CURVE_FILE, REPORT_FILE, write_report
from ml_scorer.training import TrainingResult, metadata, model_info, save_model


def test_pipeline_trains_and_beats_chance(
    small_result: TrainingResult, small_data: dict[str, Any]
) -> None:
    assert small_result.train_rows + small_result.test_rows == small_data["rows"]
    # Even on 2,000 rows the model must rank fraud far above the base rate.
    assert small_result.model_eval.pr_auc > 5 * small_result.test_fraud_rate
    assert set(small_result.recall_by_pattern) <= {
        "amount_spike",
        "burst",
        "foreign_night",
        "new_customer_high_amount",
        "hidden",
    }


def test_metadata_matches_the_model_info_contract(
    small_result: TrainingResult,
    small_data: dict[str, Any],
    contract_validator: Callable[[Any, str], None],
) -> None:
    meta = metadata(small_result, small_data)
    contract_validator(meta, "ModelInfo")
    info = ModelInfo.model_validate(meta)  # extra fields are ignored
    assert info.features == FEATURE_NAMES
    assert info.training_data.synthetic
    assert info.training_data.rows == small_data["rows"]
    assert meta["sklearnVersion"]
    assert meta["baseline"]["algorithm"] == "LogisticRegression"
    assert set(meta["explanations"]) == set(FEATURE_NAMES)
    assert info == model_info(small_result, small_data)


def test_saved_model_reloads_with_identical_predictions(
    small_result: TrainingResult,
    small_data: dict[str, Any],
    small_frame: pd.DataFrame,
    tmp_path: Path,
) -> None:
    save_model(small_result, metadata(small_result, small_data), tmp_path)
    reloaded = joblib.load(tmp_path / "model.joblib")
    features = build_features(small_frame.head(200))
    np.testing.assert_array_equal(
        reloaded.predict_proba(features), small_result.model.predict_proba(features)
    )
    saved = json.loads((tmp_path / "metadata.json").read_text(encoding="utf-8"))
    assert saved["modelVersion"] == "hgb-1.0.0"


def test_report_is_written_and_labelled_synthetic(
    small_result: TrainingResult, tmp_path: Path
) -> None:
    path = write_report(small_result, "Synthetic test data", tmp_path)
    text = path.read_text(encoding="utf-8")
    assert path.name == REPORT_FILE
    assert "**Synthetic data.**" in text
    assert "LogisticRegression (baseline)" in text
    assert f"]({CURVE_FILE})" in text
    assert (tmp_path / CURVE_FILE).stat().st_size > 0
