from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import httpx
import pytest

from dsm_common.config import AppSettings

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class E2EEnvironment:
    """Rutas y URLs locales del stack Docker Compose para pruebas E2E."""

    replayer_bin: Path = REPO_ROOT / ".venv" / "Scripts" / "dsm-replayer.exe"
    gateway_url: str = "http://localhost:8000"
    preprocessor_url: str = "http://localhost:8004"
    clustering_url: str = "http://localhost:8005"
    process_mining_url: str = "http://localhost:8006"
    query_api_url: str = "http://localhost:8007"
    dashboard_url: str = "http://localhost:8088"


@pytest.fixture(scope="session")
def e2e_env() -> E2EEnvironment:
    """Devuelve la configuración de endpoints locales y binarios para E2E."""
    return E2EEnvironment()


@pytest.fixture(scope="session")
def settings() -> AppSettings:
    """Carga la configuración por defecto apuntando al stack Docker local."""
    return AppSettings()


@pytest.fixture(scope="session")
def ensure_docker_stack_running(e2e_env: E2EEnvironment) -> None:
    """Omite la suite E2E de forma limpia si Docker Compose no está levantado."""
    probes = (f"{e2e_env.gateway_url}/health", f"{e2e_env.query_api_url}/health")
    try:
        with httpx.Client(timeout=3.0) as client:
            for url in probes:
                resp = client.get(url)
                if resp.status_code != 200:
                    pytest.skip("El stack Docker Compose no está activo en localhost.")
    except httpx.HTTPError:
        pytest.skip("El stack Docker Compose no está activo en localhost.")
