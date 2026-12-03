"""Build the lineage graph from the real dbt manifest + live DB columns."""

from __future__ import annotations

from typing import Any

import duckdb

from app.core import config
from app.services import artifacts


def _db_columns() -> dict[tuple[str, str], list[dict[str, str]]]:
    if not config.DB_PATH.exists():
        return {}
    try:
        con = duckdb.connect(str(config.DB_PATH), read_only=True)
    except Exception:
        return {}
    try:
        rows = con.execute(
            """
            select table_schema, table_name, column_name, data_type
            from information_schema.columns
            where table_schema in ('raw', 'staging', 'marts')
            order by table_schema, table_name, ordinal_position
            """
        ).fetchall()
    except Exception:
        return {}
    finally:
        con.close()

    columns: dict[tuple[str, str], list[dict[str, str]]] = {}
    for schema, table, column, dtype in rows:
        columns.setdefault((schema, table), []).append(
            {"name": column, "type": dtype}
        )
    return columns


def _layer(node: dict[str, Any]) -> str:
    if node.get("resource_type") == "seed":
        return "raw"
    schema = node.get("schema")
    if schema in {"raw", "staging", "marts"}:
        return schema
    return "other"


def build() -> dict[str, Any]:
    manifest = artifacts.load_manifest() or {}
    nodes_map = manifest.get("nodes", {})
    statuses = artifacts.status_map()
    tests_by_model = artifacts.model_tests()
    db_columns = _db_columns()

    ids: set[str] = {
        uid
        for uid, node in nodes_map.items()
        if node.get("resource_type") in {"model", "seed"}
        and node.get("package_name") == "day01_elt"
    }

    nodes: list[dict[str, Any]] = []
    for uid, node in nodes_map.items():
        if uid not in ids:
            continue
        layer = _layer(node)
        schema = "raw" if node.get("resource_type") == "seed" else node.get("schema")
        columns = db_columns.get((schema, node.get("name")), [])
        if not columns:
            columns = [
                {"name": c, "type": ""} for c in node.get("columns", {}).keys()
            ]
        result = statuses.get(uid, {})
        nodes.append(
            {
                "id": uid,
                "name": node.get("name"),
                "resource_type": node.get("resource_type"),
                "layer": layer,
                "schema": schema,
                "materialized": node.get("config", {}).get("materialized"),
                "description": node.get("description") or "",
                "columns": columns,
                "tests": tests_by_model.get(uid, []),
                "status": artifacts._normalize_status(result.get("status", ""))
                if result
                else "unknown",
                "depends_on": [
                    d for d in node.get("depends_on", {}).get("nodes", []) if d in ids
                ],
            }
        )

    edges: list[dict[str, str]] = []
    for node in nodes:
        for dep in node["depends_on"]:
            edges.append(
                {
                    "id": f"{dep}__{node['id']}",
                    "source": dep,
                    "target": node["id"],
                }
            )

    return {
        "source": "target/manifest.json + DuckDB information_schema",
        "nodes": nodes,
        "edges": edges,
        "star_schema": _star_schema(),
    }


def _star_schema() -> dict[str, Any]:
    """Documented dimensional model (matches models/marts)."""
    return {
        "facts": [
            {
                "name": "fct_orders",
                "grain": "one row per order",
                "primary_key": ["order_id"],
                "dimensions": [
                    {"name": "dim_customers", "key": "customer_key"},
                    {"name": "dim_dates", "key": "date_key"},
                ],
                "measures": [
                    "total_price",
                    "total_freight",
                    "total_payment",
                    "delivery_days",
                ],
            },
            {
                "name": "fct_order_items",
                "grain": "one row per order line",
                "primary_key": ["order_id", "order_item_id"],
                "dimensions": [
                    {"name": "dim_customers", "key": "customer_key"},
                    {"name": "dim_products", "key": "product_key"},
                    {"name": "dim_sellers", "key": "seller_key"},
                    {"name": "dim_dates", "key": "date_key"},
                ],
                "measures": ["price", "freight_value", "item_total_value"],
            },
        ],
        "dimensions": [
            {"name": "dim_customers", "key": "customer_key", "attributes": ["customer_city", "customer_state"]},
            {"name": "dim_products", "key": "product_key", "attributes": ["product_category_name", "product_volume_cm3"]},
            {"name": "dim_sellers", "key": "seller_key", "attributes": ["seller_state", "seller_city"]},
            {"name": "dim_dates", "key": "date_key", "attributes": ["date_day", "year", "month"]},
        ],
    }
