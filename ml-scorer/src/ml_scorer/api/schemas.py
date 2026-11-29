"""Pydantic models for `contracts/openapi-ml-scorer-v1.yaml`.

Field names are snake_case in Python and camelCase on the wire. `tests/test_contract.py` checks that
every model here has exactly the properties and required fields of its contract schema.
"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

CurrencyCode = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
CountryCode = Annotated[str, Field(pattern=r"^[A-Z]{2}$")]
Ratio = Annotated[float, Field(ge=0, le=1)]


class ApiModel(BaseModel):
    # Unknown request fields are ignored so the Risk Engine can add fields without breaking us.
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class CustomerContext(ApiModel):
    # Nullable fields have no default: the Risk Engine sends them as null when there is no history.
    # Explicit aliases: to_camel would turn `txn_count_1h` into `txnCount1H`.
    txn_count_1h: int = Field(ge=0, alias="txnCount1h")
    txn_count_24h: int = Field(ge=0, alias="txnCount24h")
    avg_amount_30d: float | None = Field(ge=0, alias="avgAmount30d")
    minutes_since_last_txn: int | None = Field(ge=0)
    usual_country_code: CountryCode | None
    is_new_customer: bool


class ScoreRequest(ApiModel):
    transaction_id: str = Field(min_length=1, max_length=64)
    amount: float = Field(gt=0)
    currency: CurrencyCode
    country_code: CountryCode
    transaction_time: datetime
    customer_context: CustomerContext


class MlFactor(ApiModel):
    feature: str
    description: str
    contribution: float


class ScoreResponse(ApiModel):
    transaction_id: str
    score: int = Field(ge=0, le=100)
    fraud_probability: Ratio
    model_version: str
    factors: list[MlFactor] = Field(max_length=3)


class ModelMetrics(ApiModel):
    pr_auc: Ratio
    roc_auc: Ratio
    precision_at_50: Ratio
    recall_at_50: Ratio
    precision_at_70: Ratio
    recall_at_70: Ratio


class TrainingData(ApiModel):
    synthetic: bool
    description: str
    rows: int = Field(ge=0)
    fraud_rate: Ratio


class ModelInfo(ApiModel):
    model_version: str
    algorithm: str
    trained_at: datetime
    features: list[str]
    metrics: ModelMetrics
    training_data: TrainingData


class Health(ApiModel):
    status: Literal["UP"] = "UP"
    model_loaded: bool
    model_version: str | None


class ProblemDetail(ApiModel):
    type: str = "about:blank"
    title: str | None = None
    status: int | None = None
    detail: str | None = None
    instance: str | None = None
    code: str | None = None
