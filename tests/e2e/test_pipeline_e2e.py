from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import uuid4

import httpx
import websockets
from conftest import E2EEnvironment
from neo4j import AsyncGraphDatabase
from pymongo import AsyncMongoClient

from dsm_common.config import AppSettings
from dsm_common.storage import PostgresRunRepository

EXPECTED_GRANULARITIES = {"daily", "weekly", "monthly", "course"}


async def _wait_for_mongo_profiles(
    settings: AppSettings,
    run_id: str,
    *,
    expected_students: int,
    timeout_seconds: float = 40.0,
) -> list[dict[str, Any]]:
    client = AsyncMongoClient(settings.mongo_uri, tz_aware=True)
    db = client[settings.mongo_db]
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout_seconds
    try:
        while loop.time() < deadline:
            profiles = await db["student_profiles"].find({"run_id": run_id}).to_list(length=None)
            course_students = {
                doc["student_id"] for doc in profiles if doc.get("granularity") == "course"
            }
            grans = {doc.get("granularity") for doc in profiles}
            if len(course_students) >= expected_students and grans == EXPECTED_GRANULARITIES:
                snapshots_count = await db["cluster_snapshots"].count_documents({"run_id": run_id})
                if snapshots_count > 0:
                    return profiles
            await asyncio.sleep(1.0)
    finally:
        await client.close()
    raise TimeoutError(f"MongoDB no completó los perfiles para '{run_id}' en {timeout_seconds}s.")


async def _wait_for_neo4j_dfg(
    settings: AppSettings,
    run_id: str,
    *,
    timeout_seconds: float = 20.0,
) -> list[dict[str, Any]]:
    driver = AsyncGraphDatabase.driver(
        settings.neo4j_uri,
        auth=(settings.neo4j_user, settings.neo4j_password),
    )
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout_seconds
    cypher = """
    MATCH ()-[r:DFG {run_id: $run_id, granularity: 'weekly'}]->()
    RETURN r.freq AS freq, r.mean_time_sec AS mean_time_sec
    """
    try:
        while loop.time() < deadline:
            async with driver.session() as session:
                res = await session.run(cypher, run_id=run_id)
                rows = await res.data()
            if rows:
                return rows
            await asyncio.sleep(1.0)
    finally:
        await driver.close()
    raise TimeoutError(f"Neo4j no registró aristas DFG para '{run_id}' en {timeout_seconds}s.")


async def test_services_health_e2e(
    ensure_docker_stack_running: None,
    e2e_env: E2EEnvironment,
) -> None:
    """Verifica que los servicios C2, C4, C5, C6, C7 y C8 respondan HTTP 200."""
    targets = (
        f"{e2e_env.gateway_url}/health",
        f"{e2e_env.preprocessor_url}/health",
        f"{e2e_env.clustering_url}/health",
        f"{e2e_env.process_mining_url}/health",
        f"{e2e_env.query_api_url}/health",
        f"{e2e_env.dashboard_url}/",
    )
    async with httpx.AsyncClient(timeout=10.0) as client:
        for url in targets:
            resp = await client.get(url)
            assert resp.status_code == 200, f"Fallo en healthcheck {url}: {resp.status_code}"


async def test_ingestion_pseudonymization_and_dlq_e2e(
    ensure_docker_stack_running: None,
    e2e_env: E2EEnvironment,
) -> None:
    """Verifica seudonimización HMAC-SHA256 en C2 y enrutamiento a DLQ (HTTP 422)."""
    valid_payload = {
        "raw_user_id": "raw_student_e2e_42",
        "action": "viewed",
        "resource": {
            "resource_id": "page_1",
            "resource_type": "page",
            "name": "Lectura Introductoria",
        },
        "timestamp": datetime.now(UTC).isoformat(),
        "metadata": {
            "run_id": "e2e_health_probe",
            "course_id": "COURSE-E2E",
            "component": "mod_page",
        },
    }
    async with httpx.AsyncClient(base_url=e2e_env.gateway_url, timeout=10.0) as client:
        ok_resp = await client.post("/api/v1/events", json=valid_payload)
        assert ok_resp.status_code == 202
        ok_body = ok_resp.json()
        assert ok_body["status"] == "accepted"
        assert ok_body["u"] != "raw_student_e2e_42"
        assert ok_body["u"].startswith("usr_")
        assert len(ok_body["u"]) == 20
        int(ok_body["u"][4:], 16)
        assert ok_body["ingested_at"]

        bad_resp = await client.post("/api/v1/events", json={"bad_field": 123})
        assert bad_resp.status_code == 422
        assert bad_resp.json()["status"] == "dlq"


async def test_full_kappa_pipeline_e2e(
    ensure_docker_stack_running: None,
    e2e_env: E2EEnvironment,
    settings: AppSettings,
    tmp_path: Path,
) -> None:
    """Ejecuta el ciclo completo C3 -> C2 -> Kafka -> C4 -> C5/C6 -> DBs políglotas -> C7."""
    dataset_path = tmp_path / "e2e_course.jsonl"
    gen_proc = await asyncio.create_subprocess_exec(
        str(e2e_env.replayer_bin),
        "generate",
        str(dataset_path),
        "--target-events",
        "450",
        "--students",
        "12",
        "--weeks",
        "4",
        "--seed",
        "99",
        "--noise-ratio",
        "0.05",
    )
    assert await gen_proc.wait() == 0
    assert dataset_path.is_file()

    stamp = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
    run_id = f"run_e2e_{stamp}_{uuid4().hex[:4]}"
    ws_url = e2e_env.query_api_url.replace("http://", "ws://") + f"/ws/runs/{run_id}"
    ws_events: list[dict[str, Any]] = []

    async with websockets.connect(ws_url) as ws:
        replay_proc = await asyncio.create_subprocess_exec(
            str(e2e_env.replayer_bin),
            "replay",
            str(dataset_path),
            "--speed",
            "max",
            "--run-id",
            run_id,
        )
        assert await replay_proc.wait() == 0

        loop = asyncio.get_running_loop()
        deadline = loop.time() + 35.0
        while loop.time() < deadline:
            try:
                raw = await asyncio.wait_for(ws.recv(), timeout=2.0)
                msg = json.loads(raw)
                if msg.get("type") == "window_updated":
                    ws_events.append(msg)
                    if len(ws_events) >= 3:
                        break
            except TimeoutError:
                if ws_events:
                    break

    assert len(ws_events) >= 1, f"No se recibieron eventos WebSocket 'window_updated' para {run_id}"

    profiles = await _wait_for_mongo_profiles(settings, run_id, expected_students=12)
    assert profiles
    for doc in profiles:
        assert "cluster_id" in doc["clustering"]
        assert "top_contributing_features" in doc["explainability"]

    repo = PostgresRunRepository(settings.postgres_dsn)
    try:
        run_record = await repo.get_run(run_id)
    finally:
        await repo.close()
    assert run_record is not None
    assert run_record.status == "completed"

    neo4j_rows = await _wait_for_neo4j_dfg(settings, run_id)
    assert len(neo4j_rows) > 0
    assert all(row["freq"] > 0 and row["mean_time_sec"] >= 0 for row in neo4j_rows)

    async with httpx.AsyncClient(base_url=e2e_env.query_api_url, timeout=15.0) as client:
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "docente", "password": "docente123"},
        )
        assert login_resp.status_code == 200
        headers = {"Authorization": f"Bearer {login_resp.json()['access_token']}"}

        runs_resp = await client.get("/api/v1/runs", headers=headers)
        assert runs_resp.status_code == 200
        assert any(r["run_id"] == run_id for r in runs_resp.json())

        evo_resp = await client.get(
            f"/api/v1/runs/{run_id}/clusters/evolution?granularity=weekly",
            headers=headers,
        )
        assert evo_resp.status_code == 200
        evo = evo_resp.json()
        assert len(evo["windows"]) > 0
        assert len(evo["sankey_links"]) > 0

        students_resp = await client.get(
            f"/api/v1/runs/{run_id}/students?granularity=weekly",
            headers=headers,
        )
        assert students_resp.status_code == 200
        students = students_resp.json()
        assert len(students) == 12

        sample_win = evo["windows"][0]["window_id"]
        sample_cid = next(iter(evo["windows"][0]["counts"].keys()))
        sample_sid = students[0]["student_id"]

        dfg_resp = await client.get(
            f"/api/v1/runs/{run_id}/dfg?granularity=weekly&window_id={sample_win}"
            f"&scope=cluster&scope_id={sample_cid}",
            headers=headers,
        )
        assert dfg_resp.status_code == 200
        assert len(dfg_resp.json()["edges"]) > 0

        student_resp = await client.get(
            f"/api/v1/runs/{run_id}/students/{sample_sid}?granularity=weekly",
            headers=headers,
        )
        assert student_resp.status_code == 200
        assert len(student_resp.json()["history"]) > 0
