"""HTTP API for the Day 01 dashboard."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.core import config
from app.schemas.models import QueryRequest
from app.services import analytics, artifacts, database, demo, docs, lineage, summary
from app.services.jobs import JobConflict, UnknownAction, job_manager

router = APIRouter(prefix="/api")


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def _stage_status(statuses: list[str]) -> str:
    normalized = [artifacts._normalize_status(s) for s in statuses]
    if not normalized:
        return "empty"
    if "fail" in normalized:
        return "failed"
    if "warn" in normalized:
        return "warning"
    if all(s == "pass" for s in normalized):
        return "success"
    return "unknown"


def _build_stages() -> list[dict[str, Any]]:
    manifest = artifacts.load_manifest() or {}
    nodes = manifest.get("nodes", {})
    statuses = artifacts.status_map()

    buckets: dict[str, list[dict[str, Any]]] = {
        "raw": [],
        "staging": [],
        "marts": [],
    }
    for uid, node in nodes.items():
        if node.get("resource_type") not in {"model", "seed"}:
            continue
        if node.get("package_name") != "day01_elt":
            continue
        if node.get("resource_type") == "seed":
            layer = "raw"
        else:
            layer = node.get("schema") if node.get("schema") in buckets else "marts"
        buckets[layer].append(
            {"uid": uid, "status": statuses.get(uid, {}).get("status", "")}
        )

    definitions = [
        ("raw", "RAW", "Deterministic CSV seeds loaded with dbt seed."),
        ("staging", "STAGING", "Typed, normalised views (clean + enrich)."),
        ("marts", "MARTS", "Tested star-schema tables (facts + dimensions)."),
    ]
    stages = []
    for key, label, description in definitions:
        items = buckets[key]
        duration = sum(
            float(statuses.get(i["uid"], {}).get("execution_time") or 0.0)
            for i in items
        )
        stages.append(
            {
                "key": key,
                "label": label,
                "description": description,
                "model_count": len(items),
                "status": _stage_status([i["status"] for i in items]),
                "duration_seconds": round(duration, 3),
            }
        )

    analytics_outputs = [
        p.name for p in config.OUTPUTS_DIR.glob("q*.csv")
    ]
    stages.append(
        {
            "key": "analytics",
            "label": "ANALYTICS",
            "description": "Three analytical queries exported to CSV/Markdown.",
            "model_count": len(analytics_outputs),
            "status": "success" if analytics_outputs else "empty",
            "duration_seconds": None,
            "outputs": sorted(analytics_outputs),
        }
    )
    return stages


# --------------------------------------------------------------------------
# health / overview / pipeline
# --------------------------------------------------------------------------
@router.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "time": datetime.now(timezone.utc).isoformat(),
        "checks": {
            "project_dir": config.PROJECT_DIR.exists(),
            "dbt_executable": config.DBT_EXE.exists(),
            "python_executable": config.VENV_PYTHON.exists(),
            "database": config.DB_PATH.exists(),
            "manifest": (config.TARGET_DIR / "manifest.json").exists(),
            "run_results": (config.TARGET_DIR / "run_results.json").exists(),
        },
        "busy": job_manager.is_busy(),
        "active_job": job_manager.active_job_id,
    }


@router.get("/project/summary")
def project_summary() -> dict[str, Any]:
    return summary.build()


@router.get("/pipeline/status")
def pipeline_status() -> dict[str, Any]:
    return {
        "busy": job_manager.is_busy(),
        "active_job": job_manager.active_job_id,
        "stages": _build_stages(),
        "last_run": artifacts.summary(),
        "recent_jobs": [j.snapshot() for j in job_manager.list(5)],
    }


@router.post("/pipeline/{action}")
def run_pipeline(action: str) -> dict[str, Any]:
    try:
        job = job_manager.submit(action)
    except JobConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except UnknownAction as exc:
        raise HTTPException(
            status_code=400, detail=f"Unsupported action '{exc}'."
        ) from exc
    return job.snapshot()


@router.get("/jobs")
def list_jobs(limit: int = Query(default=10, ge=1, le=50)) -> list[dict[str, Any]]:
    return [j.snapshot() for j in job_manager.list(limit)]


@router.get("/jobs/{job_id}")
def get_job(job_id: str, since: int = Query(default=0, ge=0)) -> dict[str, Any]:
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job.snapshot(since=since)


# --------------------------------------------------------------------------
# data quality
# --------------------------------------------------------------------------
@router.get("/tests/results")
def test_results() -> dict[str, Any]:
    return {
        "summary": artifacts.summary(),
        "tests": artifacts.tests(),
        "documented": config.DOCUMENTED_BENCHMARKS,
    }


# --------------------------------------------------------------------------
# analytics
# --------------------------------------------------------------------------
def _warehouse_guard(exc: Exception):
    raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/analytics/kpis")
def analytics_kpis() -> dict[str, Any]:
    try:
        return analytics.kpis()
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)


@router.get("/analytics/revenue")
def analytics_revenue() -> list[dict[str, Any]]:
    try:
        return analytics.revenue_monthly()
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)


@router.get("/analytics/categories")
def analytics_categories(
    limit: int = Query(default=10, ge=1, le=50)
) -> list[dict[str, Any]]:
    try:
        return analytics.categories(limit=limit)
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)


@router.get("/analytics/rfm")
def analytics_rfm() -> list[dict[str, Any]]:
    try:
        return analytics.rfm()
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)


@router.get("/analytics/order-status")
def analytics_order_status() -> list[dict[str, Any]]:
    try:
        return analytics.order_status()
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)


@router.get("/analytics/delivery")
def analytics_delivery() -> dict[str, Any]:
    try:
        return analytics.delivery()
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)


# --------------------------------------------------------------------------
# lineage
# --------------------------------------------------------------------------
@router.get("/lineage")
def lineage_graph() -> dict[str, Any]:
    return lineage.build()


# --------------------------------------------------------------------------
# database explorer
# --------------------------------------------------------------------------
@router.get("/database/tables")
def database_tables() -> list[dict[str, Any]]:
    try:
        return database.list_tables()
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)
    except database.UnsafeQuery as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/database/table/{schema}/{name}")
def database_table(
    schema: str,
    name: str,
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    try:
        return database.table_detail(schema, name, limit=limit)
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)
    except database.UnsafeQuery as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/database/query")
def database_query(payload: QueryRequest) -> dict[str, Any]:
    try:
        return database.run_select(payload.sql, payload.limit)
    except analytics.WarehouseUnavailable as exc:
        _warehouse_guard(exc)
    except database.UnsafeQuery as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except database.QueryTimeout as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc


# --------------------------------------------------------------------------
# demo (break / fix)
# --------------------------------------------------------------------------
@router.get("/demo/status")
def demo_status() -> dict[str, Any]:
    return demo.status()


@router.post("/demo/break-data")
def demo_break() -> dict[str, Any]:
    try:
        return demo.break_data()
    except JobConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except demo.DemoStateError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/demo/restore-data")
def demo_restore() -> dict[str, Any]:
    try:
        return demo.restore_data()
    except JobConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except demo.DemoStateError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# --------------------------------------------------------------------------
# documentation
# --------------------------------------------------------------------------
@router.get("/docs")
def list_docs() -> list[dict[str, Any]]:
    return docs.list_docs()


@router.get("/docs/{key}")
def get_doc(key: str) -> dict[str, Any]:
    try:
        return docs.get_doc(key)
    except docs.UnknownDoc as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
