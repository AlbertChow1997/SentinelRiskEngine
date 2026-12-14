# syntax=docker/dockerfile:1
# ARM64 image for the t4g ECS host (DESIGN.md §19). Build: docker buildx build --platform linux/arm64 .
FROM ghcr.io/astral-sh/uv:0.13.9 AS uv

FROM python:3.12-slim AS build
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=0
WORKDIR /app
# Dependencies first so code changes reuse the cached layer.
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY README.md ./
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

# Trains the model the image serves. The data is synthetic and seeded (42), so every build gets the
# same dataset; no model binary is kept in Git. train.py exits non-zero, failing the build, when the
# model misses the DESIGN.md 9.5 bar. The dev group (matplotlib for the report) stays in this stage.
FROM build AS train
RUN uv sync --locked --no-editable
COPY training ./training
RUN .venv/bin/python training/generate_data.py \
 && .venv/bin/python training/train.py --reports-dir /tmp/reports

FROM python:3.12-slim
RUN useradd --system --uid 10001 --no-create-home app
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
# MODEL_PATH defaults to models/model.joblib, relative to /app.
COPY --from=train /app/models /app/models
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
EXPOSE 8000
CMD ["uvicorn", "ml_scorer.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
