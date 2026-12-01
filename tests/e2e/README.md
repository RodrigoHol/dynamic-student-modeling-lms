# Pruebas de Integración de Extremo a Extremo (E2E)

Suite automatizada en `pytest` ejecutada sobre el stack completo levantado en Docker Compose (`deploy/docker-compose.yml`).

## Requisitos previos

Levantar los servicios centrales en Docker Compose:

```powershell
docker compose -f deploy/docker-compose.yml up -d --wait
```

Si los servicios no están activos en `localhost`, los casos de `tests/e2e/` se omiten de forma segura (`pytest.skip`).

## Ejecución

```powershell
.\.venv\Scripts\pytest.exe tests/e2e -v
```

## Cobertura de la suite

1. **`test_services_health_e2e`:** valida HTTP `200` en `C2` (`:8000`), `C4` (`:8004`), `C5` (`:8005`), `C6` (`:8006`), `C7` (`:8007`) y `C8 Dashboard` (`:8088`).
2. **`test_ingestion_pseudonymization_and_dlq_e2e`:** verifica seudonimización determinista `HMAC-SHA256` (`usr_...`) e `ingested_at` en eventos válidos (`HTTP 202`) y enrutamiento a `lms.events.dlq` en cargas malformadas (`HTTP 422`).
3. **`test_full_kappa_pipeline_e2e`:** genera un curso sintético con `dsm-replayer`, reproduce el flujo en tiempo real escuchando eventos `window_updated` por WebSocket en `C7`, y verifica la persistencia políglota en MongoDB (4 granularidades + `top_contributing_features`), PostgreSQL (`runs.status == 'completed'`) y Neo4j (aristas `:DFG` consistentes), además de los endpoints REST autenticados de `C7`.
