import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
import yaml
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator
from referencing import Registry
from referencing.jsonschema import DRAFT202012

from ml_scorer.api.main import create_app
from ml_scorer.model_store import ModelStore
from ml_scorer.synthetic import GeneratorConfig, dataset_metadata, generate_transactions
from ml_scorer.training import TrainingResult, model_info, train

CONTRACT_PATH = Path(__file__).resolve().parents[2] / "contracts" / "openapi-ml-scorer-v1.yaml"
CONTRACT_URI = "urn:contract:ml-scorer"

# Small enough to train in CI in seconds; shared by the smoke, API and latency tests.
SMALL_CONFIG = GeneratorConfig(rows=2_000, customers=150, merchants=40)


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


@pytest.fixture(scope="session")
def small_frame() -> pd.DataFrame:
    return generate_transactions(SMALL_CONFIG)


@pytest.fixture(scope="session")
def small_data(small_frame: pd.DataFrame) -> dict[str, Any]:
    # Round-trip through JSON, as train.py reads the generator's .meta.json.
    meta: dict[str, Any] = json.loads(json.dumps(dataset_metadata(SMALL_CONFIG, small_frame)))
    return meta


@pytest.fixture(scope="session")
def small_result(small_frame: pd.DataFrame) -> TrainingResult:
    return train(small_frame, start=SMALL_CONFIG.start)


@pytest.fixture(scope="session")
def trained_store(small_result: TrainingResult, small_data: dict[str, Any]) -> ModelStore:
    return ModelStore(
        info=model_info(small_result, small_data),
        model=small_result.model,
        explainer=small_result.explainer,
    )


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(ModelStore())) as c:
        yield c


@pytest.fixture
def loaded_client(trained_store: ModelStore) -> Iterator[TestClient]:
    with TestClient(create_app(trained_store)) as c:
        yield c
