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
    uv sync --frozen --package dsm-process-mining --no-install-workspace --no-dev --no-editable

COPY libs/dsm_common/src libs/dsm_common/src
COPY libs/dsm_core/src libs/dsm_core/src
COPY services/process-mining/src services/process-mining/src

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --package dsm-process-mining --no-dev --no-editable


FROM python:3.12-slim AS runtime

RUN useradd --system --no-create-home --uid 10001 dsm \
    && mkdir -p /tmp/matplotlib \
    && chown -R dsm:dsm /tmp/matplotlib

WORKDIR /app

COPY --from=builder --chown=dsm:dsm /app/.venv /app/.venv

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLCONFIGDIR="/tmp/matplotlib"

USER dsm

EXPOSE 8006

CMD ["dsm-process-mining"]
