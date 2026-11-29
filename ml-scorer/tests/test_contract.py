"""Keeps `api/schemas.py` in lock-step with `contracts/openapi-ml-scorer-v1.yaml`."""

from typing import Any

import pytest
from pydantic import BaseModel

from ml_scorer.api.schemas import (
    CustomerContext,
    Health,
    MlFactor,
    ModelInfo,
    ModelMetrics,
    ProblemDetail,
    ScoreRequest,
    ScoreResponse,
    TrainingData,
)

MODELS: list[type[BaseModel]] = [
    ScoreRequest,
    CustomerContext,
    ScoreResponse,
    MlFactor,
    ModelInfo,
    ModelMetrics,
    TrainingData,
    Health,
    ProblemDetail,
]


def wire_fields(model: type[BaseModel]) -> tuple[set[str], set[str]]:
    names = {f.alias or name for name, f in model.model_fields.items()}
    required = {f.alias or name for name, f in model.model_fields.items() if f.is_required()}
    return names, required


@pytest.mark.parametrize("model", MODELS, ids=lambda m: m.__name__)
def test_model_matches_contract_schema(model: type[BaseModel], contract: dict[str, Any]) -> None:
    schema = contract["components"]["schemas"][model.__name__]
    names, required = wire_fields(model)

    assert names == set(schema["properties"])
    # Defaults on response models (e.g. Health.status) may make a contract-required field optional
    # in Pydantic, but every field Pydantic requires must be required by the contract.
    assert required <= set(schema.get("required", []))


def _examples(operation: dict[str, Any], *keys: str) -> list[Any]:
    node: Any = operation
    for key in keys:
        node = node[key]
    return [example["value"] for example in node["examples"].values()]


def test_request_examples_parse(contract: dict[str, Any]) -> None:
    operation = contract["paths"]["/v1/score"]["post"]
    for value in _examples(operation, "requestBody", "content", "application/json"):
        ScoreRequest.model_validate(value)


def test_response_examples_parse(contract: dict[str, Any]) -> None:
    operation = contract["paths"]["/v1/score"]["post"]
    for value in _examples(operation, "responses", "200", "content", "application/json"):
        ScoreResponse.model_validate(value)


def test_health_examples_parse(contract: dict[str, Any]) -> None:
    operation = contract["paths"]["/health"]["get"]
    for value in _examples(operation, "responses", "200", "content", "application/json"):
        Health.model_validate(value)
