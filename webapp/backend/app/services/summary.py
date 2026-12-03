"""Aggregate overview data, clearly separating documented vs live values."""

from __future__ import annotations

from typing import Any

from app.core import config
from app.services import analytics, artifacts


def _live_table_counts() -> dict[str, int] | None:
    try:
        rows = analytics._query(
            """
            select 'dim_customers' as model, count(*) as n from marts.dim_customers
            union all select 'dim_products', count(*) from marts.dim_products
            union all select 'dim_sellers', count(*) from marts.dim_sellers
            union all select 'dim_dates', count(*) from marts.dim_dates
            union all select 'fct_orders', count(*) from marts.fct_orders
            union all select 'fct_order_items', count(*) from marts.fct_order_items
            """
        )
        return {r["model"]: r["n"] for r in rows}
    except analytics.WarehouseUnavailable:
        return None


def _manifest_counts() -> dict[str, Any]:
    manifest = artifacts.load_manifest()
    if not manifest:
        return {"available": False, "models": None, "seeds": None}
    nodes = manifest.get("nodes", {})
    return {
        "available": True,
        "models": sum(1 for n in nodes.values() if n.get("resource_type") == "model"),
        "seeds": sum(1 for n in nodes.values() if n.get("resource_type") == "seed"),
    }


def build() -> dict[str, Any]:
    kpis: dict[str, Any] | None
    try:
        kpis = analytics.kpis()
    except analytics.WarehouseUnavailable:
        kpis = None

    return {
        "project": {
            "name": "Day 01 - Modern ELT with dbt & DuckDB",
            "subtitle": "Tested, documented and reproducible e-commerce data warehouse.",
            "date": "2026-12-03",
            "challenge": "30 Days - 30 Projects",
            "architecture": ["raw", "staging", "marts", "analytics"],
        },
        "documented": config.DOCUMENTED_BENCHMARKS,
        "manifest": _manifest_counts(),
        "live": {
            "available": kpis is not None,
            "kpis": kpis,
            "table_counts": _live_table_counts(),
        },
        "last_run": artifacts.summary(),
        "data_source": config.DATA_SOURCE_NOTE,
        "paths": {
            "project": str(config.PROJECT_DIR),
            "database": str(config.DB_PATH),
            "target": str(config.TARGET_DIR),
        },
    }
