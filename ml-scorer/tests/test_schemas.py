from typing import Any

import pytest
from pydantic import ValidationError

from ml_scorer.api.schemas import ScoreRequest


def valid_request() -> dict[str, Any]:
    return {
        "transactionId": "tx-001",
        "amount": 49.99,
        "currency": "EUR",
        "countryCode": "IE",
        "transactionTime": "2026-11-18T09:59:00Z",
        "customerContext": {
            "txnCount1h": 0,
            "txnCount24h": 2,
            "avgAmount30d": 42.10,
            "minutesSinceLastTxn": 310,
            "usualCountryCode": "IE",
            "isNewCustomer": False,
        },
    }


def test_valid_request_parses_to_snake_case() -> None:
    request = ScoreRequest.model_validate(valid_request())

    assert request.customer_context.avg_amount_30d == pytest.approx(42.10)
    assert request.customer_context.txn_count_1h == 0


def test_new_customer_accepts_nulls() -> None:
    body = valid_request()
    body["customerContext"].update(
        avgAmount30d=None, minutesSinceLastTxn=None, usualCountryCode=None, isNewCustomer=True
    )

    request = ScoreRequest.model_validate(body)

    assert request.customer_context.avg_amount_30d is None


def test_nullable_context_field_must_still_be_sent() -> None:
    body = valid_request()
    del body["customerContext"]["avgAmount30d"]

    with pytest.raises(ValidationError, match="avgAmount30d"):
        ScoreRequest.model_validate(body)


@pytest.mark.parametrize(
    ("field", "value"),
    [("currency", "eur"), ("currency", "EURO"), ("countryCode", "IRL"), ("amount", 0)],
)
def test_invalid_fields_are_rejected(field: str, value: Any) -> None:
    body = valid_request()
    body[field] = value

    with pytest.raises(ValidationError):
        ScoreRequest.model_validate(body)


def test_unknown_fields_are_ignored() -> None:
    body = valid_request()
    body["customerId"] = "cust-001"

    request = ScoreRequest.model_validate(body)

    assert "customerId" not in request.model_dump(by_alias=True)
