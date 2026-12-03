from collections.abc import Callable
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from ml_scorer.model_store import ModelStore

Validate = Callable[[Any, str], None]


def test_health_without_model_is_up(client: TestClient, contract_validator: Validate) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "UP", "modelLoaded": False, "modelVersion": None}
    contract_validator(response.json(), "Health")


def test_health_with_model_reports_version(loaded_client: TestClient) -> None:
    response = loaded_client.get("/health")

    assert response.json() == {"status": "UP", "modelLoaded": True, "modelVersion": "hgb-test"}


def test_model_info_without_model_returns_problem(
    client: TestClient, contract_validator: Validate
) -> None:
    response = client.get("/v1/model-info")

    assert response.status_code == 503
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["code"] == "MODEL_NOT_LOADED"
    contract_validator(response.json(), "ProblemDetail")


def test_model_info_with_model_matches_contract(
    loaded_client: TestClient, contract_validator: Validate
) -> None:
    response = loaded_client.get("/v1/model-info")

    assert response.status_code == 200
    body = response.json()
    contract_validator(body, "ModelInfo")
    assert body["trainingData"]["synthetic"] is True


def test_request_id_is_echoed(client: TestClient) -> None:
    response = client.get("/health", headers={"X-Request-Id": "req-123"})

    assert response.headers["X-Request-Id"] == "req-123"


def test_request_id_is_generated_when_missing_or_too_long(client: TestClient) -> None:
    generated = client.get("/health").headers["X-Request-Id"]
    replaced = client.get("/health", headers={"X-Request-Id": "x" * 65}).headers["X-Request-Id"]

    assert generated
    assert replaced != "x" * 65
    assert len(replaced) <= 64


def test_missing_model_file_does_not_raise(tmp_path: Path) -> None:
    store = ModelStore.load(tmp_path / "missing.joblib")

    assert not store.loaded
    assert store.model_version is None
