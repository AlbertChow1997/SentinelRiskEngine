from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
import yaml
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator
from referencing import Registry
from referencing.jsonschema import DRAFT202012

from ml_scorer.api.main import create_app
from ml_scorer.api.schemas import ModelInfo, ModelMetrics, TrainingData
from ml_scorer.model_store import ModelStore

CONTRACT_PATH = Path(__file__).resolve().parents[2] / "contracts" / "openapi-ml-scorer-v1.yaml"
CONTRACT_URI = "urn:contract:ml-scorer"


@pytest.fixture(scope="session")
def contract() -> dict[str, Any]:
    with CONTRACT_PATH.open(encoding="utf-8") as f:
        data: dict[str, Any] = yaml.safe_load(f)
    return data


@pytest.fixture(scope="session")
def contract_validator(contract: dict[str, Any]) -> Any:
    """Returns `validate(instance, schema_name)` checking an instance against a contract schema."""
    registry = Registry().with_resource(CONTRACT_URI, DRAFT202012.create_resource(contract))

    def validate(instance: Any, schema_name: str) -> None:
        schema = {"$ref": f"{CONTRACT_URI}#/components/schemas/{schema_name}"}
        Draft202012Validator(schema, registry=registry).validate(instance)

    return validate


@pytest.fixture
def model_info() -> ModelInfo:
    return ModelInfo(
        model_version="hgb-test",
        algorithm="HistGradientBoostingClassifier",
        trained_at=datetime(2026, 11, 17, tzinfo=UTC),
        features=["logAmount", "amountToAvgRatio"],
        metrics=ModelMetrics(
            pr_auc=0.7,
            roc_auc=0.95,
            precision_at_50=0.6,
            recall_at_50=0.75,
            precision_at_70=0.8,
            recall_at_70=0.6,
        ),
        training_data=TrainingData(
            synthetic=True, description="Synthetic, seed 42", rows=2000, fraud_rate=0.02
        ),
    )


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(ModelStore())) as c:
        yield c


@pytest.fixture
def loaded_client(model_info: ModelInfo) -> Iterator[TestClient]:
    with TestClient(create_app(ModelStore(info=model_info))) as c:
        yield c
