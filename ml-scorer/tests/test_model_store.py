"""`ModelStore.load` keeps the service up whatever is (or is not) on disk."""

import json
from pathlib import Path
from typing import Any

import pytest

from ml_scorer.model_store import METADATA_FILE, ModelStore
from ml_scorer.training import TrainingResult, metadata, save_model


@pytest.fixture
def saved_dir(small_result: TrainingResult, small_data: dict[str, Any], tmp_path: Path) -> Path:
    save_model(small_result, metadata(small_result, small_data), tmp_path)
    return tmp_path


def test_loads_saved_artefacts(saved_dir: Path) -> None:
    store = ModelStore.load(saved_dir / "model.joblib")

    assert store.loaded
    assert store.model_version == "hgb-1.0.0"


def test_missing_metadata_means_no_model(saved_dir: Path) -> None:
    (saved_dir / METADATA_FILE).unlink()

    assert not ModelStore.load(saved_dir / "model.joblib").loaded


def test_corrupt_model_file_means_no_model(saved_dir: Path) -> None:
    (saved_dir / "model.joblib").write_bytes(b"not a model")

    assert not ModelStore.load(saved_dir / "model.joblib").loaded


def test_feature_mismatch_means_no_model(saved_dir: Path) -> None:
    path = saved_dir / METADATA_FILE
    meta = json.loads(path.read_text(encoding="utf-8"))
    meta["features"] = meta["features"][:-1]
    path.write_text(json.dumps(meta), encoding="utf-8")

    assert not ModelStore.load(saved_dir / "model.joblib").loaded


def test_store_with_metadata_but_no_model_is_not_loaded(saved_dir: Path) -> None:
    info = ModelStore.load(saved_dir / "model.joblib").info

    assert not ModelStore(info=info).loaded


def test_metadata_without_explanations_still_scores(saved_dir: Path) -> None:
    path = saved_dir / METADATA_FILE
    meta = json.loads(path.read_text(encoding="utf-8"))
    del meta["explanations"]
    path.write_text(json.dumps(meta), encoding="utf-8")

    store = ModelStore.load(saved_dir / "model.joblib")

    assert store.loaded
    assert store.explainer is None
