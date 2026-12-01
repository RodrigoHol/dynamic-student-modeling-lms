FROM python:3.12-slim AS builder

COPY --from=ghcr.io/astral-sh/uv:0.6 /uv /bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app

COPY pyproject.toml uv.lock .python-version README.md ./
COPY libs/dsm_common/pyproject.toml libs/dsm_common/pyproject.toml
COPY libs/dsm_core/pyproject.toml libs/dsm_core/pyproject.toml
COPY services/ingestion-gateway/pyproject.toml services/ingestion-gateway/pyproject.toml
COPY services/replayer/pyproject.toml services/replayer/pyproject.toml
COPY services/preprocessor/pyproject.toml services/preprocessor/pyproject.toml
COPY services/clustering/pyproject.toml services/clustering/pyproject.toml
COPY services/process-mining/pyproject.toml services/process-mining/pyproject.toml
COPY services/query-api/pyproject.toml services/query-api/pyproject.toml
COPY experiments/pyproject.toml experiments/pyproject.toml

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --package dsm-ingestion-gateway --no-install-workspace --no-dev --no-editable

COPY libs/dsm_common/src libs/dsm_common/src
COPY services/ingestion-gateway/src services/ingestion-gateway/src

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --package dsm-ingestion-gateway --no-dev --no-editable


FROM python:3.12-slim AS runtime

RUN useradd --system --no-create-home --uid 10001 dsm

WORKDIR /app

COPY --from=builder --chown=dsm:dsm /app/.venv /app/.venv

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

USER dsm

EXPOSE 8000

CMD ["uvicorn", "dsm_gateway.main:app", "--host", "0.0.0.0", "--port", "8000"]
