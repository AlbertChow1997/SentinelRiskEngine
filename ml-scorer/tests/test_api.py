import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from fastapi.testclient import TestClient

from ml_scorer.explain import EXPLAINED_FEATURES
from ml_scorer.model_store import ModelStore
from ml_scorer.scoring import to_score

Validate = Callable[[Any, str], None]

LATENCY_P95_MS = 50  # DESIGN.md 9.7


def score_examples(contract: dict[str, Any]) -> dict[str, dict[str, Any]]:
    content = contract["paths"]["/v1/score"]["post"]["requestBody"]["content"]
    return {name: ex["value"] for name, ex in content["application/json"]["examples"].items()}


@pytest.fixture
def normal_request(contract: dict[str, Any]) -> dict[str, Any]:
    return score_examples(contract)["normal"]


def test_health_without_model_is_up(client: TestClient, contract_validator: Validate) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "UP", "modelLoaded": False, "modelVersion": None}
    contract_validator(response.json(), "Health")


def test_health_with_model_reports_version(loaded_client: TestClient) -> None:
    response = loaded_client.get("/health")

    assert response.json() == {"status": "UP", "modelLoaded": True, "modelVersion": "hgb-1.0.0"}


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


@pytest.mark.parametrize("example", ["normal", "amountSpike", "newCustomer"])
def test_score_contract_examples(
    loaded_client: TestClient,
    contract: dict[str, Any],
    contract_validator: Validate,
    example: str,
) -> None:
    payload = score_examples(contract)[example]

    response = loaded_client.post("/v1/score", json=payload)

    assert response.status_code == 200
    body = response.json()
    contract_validator(body, "ScoreResponse")
    assert body["transactionId"] == payload["transactionId"]
    assert body["modelVersion"] == "hgb-1.0.0"
    assert body["score"] == int(to_score(body["fraudProbability"]))
    assert len(body["factors"]) == 3
    assert {f["feature"] for f in body["factors"]} <= set(EXPLAINED_FEATURES)


def test_score_is_deterministic(loaded_client: TestClient, normal_request: dict[str, Any]) -> None:
    first = loaded_client.post("/v1/score", json=normal_request).json()
    second = loaded_client.post("/v1/score", json=normal_request).json()

    assert first == second


def test_score_ranks_the_amount_spike_above_the_normal_payment(
    loaded_client: TestClient, contract: dict[str, Any]
) -> None:
    examples = score_examples(contract)
    normal = loaded_client.post("/v1/score", json=examples["normal"]).json()
    spike = loaded_client.post("/v1/score", json=examples["amountSpike"]).json()

    assert spike["fraudProbability"] > normal["fraudProbability"]


def test_score_ignores_unknown_fields(
    loaded_client: TestClient, normal_request: dict[str, Any]
) -> None:
    response = loaded_client.post("/v1/score", json={**normal_request, "merchantId": "m-1"})

    assert response.status_code == 200


def test_score_invalid_currency_returns_422(
    loaded_client: TestClient, normal_request: dict[str, Any], contract_validator: Validate
) -> None:
    response = loaded_client.post("/v1/score", json={**normal_request, "currency": "eur"})

    assert response.status_code == 422
    contract_validator(response.json(), "ValidationError")
    assert response.json()["detail"][0]["loc"] == ["body", "currency"]


def test_score_missing_context_returns_422(
    loaded_client: TestClient, normal_request: dict[str, Any]
) -> None:
    payload = {k: v for k, v in normal_request.items() if k != "customerContext"}

    assert loaded_client.post("/v1/score", json=payload).status_code == 422


def test_score_without_model_returns_503(
    client: TestClient, normal_request: dict[str, Any], contract_validator: Validate
) -> None:
    response = client.post("/v1/score", json=normal_request)

    assert response.status_code == 503
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["code"] == "MODEL_NOT_LOADED"
    contract_validator(response.json(), "ProblemDetail")


def test_score_p95_latency(loaded_client: TestClient, normal_request: dict[str, Any]) -> None:
    for _ in range(10):  # warm up the model and the thread pool
        loaded_client.post("/v1/score", json=normal_request)
    timings_ms = []
    for _ in range(200):
        started = time.perf_counter()
        response = loaded_client.post("/v1/score", json=normal_request)
        timings_ms.append((time.perf_counter() - started) * 1000)
        assert response.status_code == 200

    # Includes the HTTP round trip through TestClient, so it overstates the scoring cost.
    p95 = float(np.percentile(timings_ms, 95))
    print(f"/v1/score p95 latency: {p95:.1f} ms over {len(timings_ms)} requests")
    assert p95 < LATENCY_P95_MS
