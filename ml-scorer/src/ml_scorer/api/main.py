import json
import logging
import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from ml_scorer.api.schemas import Health, ModelInfo, ProblemDetail, ScoreRequest, ScoreResponse
from ml_scorer.model_store import ModelStore
from ml_scorer.scoring import score_transaction
from ml_scorer.settings import Settings

REQUEST_ID_HEADER = "X-Request-Id"
MAX_REQUEST_ID_LENGTH = 64

logger = logging.getLogger(__name__)


def problem(status: int, title: str, detail: str, code: str | None = None) -> JSONResponse:
    body = ProblemDetail(title=title, status=status, detail=detail, code=code)
    return JSONResponse(
        status_code=status,
        content=body.model_dump(by_alias=True, exclude_none=True),
        media_type="application/problem+json",
    )


def model_not_loaded() -> JSONResponse:
    return problem(
        503,
        "Model not loaded",
        "The fraud model is not available; retry later or decide on rules only.",
        code="MODEL_NOT_LOADED",
    )


def create_app(store: ModelStore | None = None) -> FastAPI:
    """Build the app. Tests pass a `store`; otherwise the lifespan loads it from `MODEL_PATH`."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        settings = Settings()
        logging.basicConfig(level=settings.log_level)
        app.state.store = store if store is not None else ModelStore.load(settings.model_path)
        yield

    app = FastAPI(title="Sentinel ML Scorer", version="1.0.0", lifespan=lifespan)

    @app.middleware("http")
    async def request_id(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        incoming = request.headers.get(REQUEST_ID_HEADER, "")
        rid = incoming if 0 < len(incoming) <= MAX_REQUEST_ID_LENGTH else str(uuid.uuid4())
        request.state.request_id = rid
        response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = rid
        return response

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception(
            "Unhandled error, requestId=%s", getattr(request.state, "request_id", None)
        )
        return problem(500, "Internal error", "Unexpected error while handling the request.")

    @app.get("/health", response_model=Health, response_model_by_alias=True, tags=["Operations"])
    async def health(request: Request) -> Health:
        store: ModelStore = request.app.state.store
        return Health(model_loaded=store.loaded, model_version=store.model_version)

    @app.get(
        "/v1/model-info",
        response_model=ModelInfo,
        response_model_by_alias=True,
        tags=["Operations"],
        responses={503: {"model": ProblemDetail}},
    )
    async def model_info(request: Request) -> ModelInfo | JSONResponse:
        store: ModelStore = request.app.state.store
        if store.info is None:
            return model_not_loaded()
        return store.info

    @app.post(
        "/v1/score",
        response_model=ScoreResponse,
        response_model_by_alias=True,
        tags=["Scoring"],
        responses={503: {"model": ProblemDetail}},
    )
    def score(request: Request, body: ScoreRequest) -> ScoreResponse | JSONResponse:
        # A plain `def`: FastAPI runs it in the thread pool, so CPU-bound scoring does not block
        # the event loop that serves /health.
        store: ModelStore = request.app.state.store
        if store.model is None or store.info is None:
            return model_not_loaded()
        started = time.perf_counter()
        result = score_transaction(store.model, store.info.model_version, store.explainer, body)
        latency_ms = (time.perf_counter() - started) * 1000
        # Identifiers and the result only; never the request payload.
        logger.info(
            json.dumps(
                {
                    "event": "scored",
                    "requestId": request.state.request_id,
                    "transactionId": result.transaction_id,
                    "score": result.score,
                    "modelVersion": result.model_version,
                    "latencyMs": round(latency_ms, 2),
                }
            )
        )
        return result

    return app


app = create_app()
