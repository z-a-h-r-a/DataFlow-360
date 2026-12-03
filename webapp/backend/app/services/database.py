"""Read-only database explorer and a guarded SELECT runner."""

from __future__ import annotations

import re
import threading
from typing import Any

import duckdb

from app.core import config
from app.services.analytics import WarehouseUnavailable

_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_FORBIDDEN = re.compile(
    r"\b(insert|update|delete|drop|alter|create|truncate|replace|merge|copy|"
    r"attach|detach|pragma|install|load|export|import|vacuum|grant|revoke|call|"
    r"exec|execute|set|reset|begin|commit|rollback|upsert|analyze|checkpoint)\b",
    re.IGNORECASE,
)
_STRING_LITERAL = re.compile(r"'(?:[^']|'')*'|\"(?:[^\"]|\"\")*\"")
_ALLOWED_START = ("select", "with", "describe", "show")


class UnsafeQuery(Exception):
    pass


class QueryTimeout(Exception):
    pass


def _connect() -> duckdb.DuckDBPyConnection:
    if not config.DB_PATH.exists():
        raise WarehouseUnavailable(
            f"Warehouse not found at {config.DB_PATH}. Run a dbt build first."
        )
    try:
        return duckdb.connect(str(config.DB_PATH), read_only=True)
    except Exception as exc:  # pragma: no cover
        raise WarehouseUnavailable(
            f"Warehouse is currently unavailable ({exc}). A build may be running."
        ) from exc


def _quote(schema: str, name: str) -> str:
    if schema not in config.ALLOWED_SCHEMAS:
        raise UnsafeQuery(f"Schema '{schema}' is not allowed.")
    if not _IDENT.match(schema) or not _IDENT.match(name):
        raise UnsafeQuery("Invalid identifier.")
    return f'"{schema}"."{name}"'


def list_tables() -> list[dict[str, Any]]:
    con = _connect()
    try:
        rows = con.execute(
            """
            select table_schema, table_name, table_type
            from information_schema.tables
            where table_schema in ('raw', 'staging', 'marts')
            order by table_schema, table_name
            """
        ).fetchall()
        tables: list[dict[str, Any]] = []
        for schema, name, table_type in rows:
            try:
                count = con.execute(
                    f'select count(*) from {_quote(schema, name)}'
                ).fetchone()[0]
            except Exception:
                count = None
            tables.append(
                {
                    "schema": schema,
                    "name": name,
                    "type": "view" if "view" in (table_type or "").lower() else "table",
                    "row_count": count,
                }
            )
        return tables
    finally:
        con.close()


def table_detail(schema: str, name: str, limit: int | None = None) -> dict[str, Any]:
    limit = min(limit or config.MAX_PREVIEW_ROWS, config.MAX_PREVIEW_ROWS)
    con = _connect()
    try:
        columns = con.execute(
            """
            select column_name, data_type, is_nullable
            from information_schema.columns
            where table_schema = ? and table_name = ?
            order by ordinal_position
            """,
            [schema, name],
        ).fetchall()
        if not columns:
            raise UnsafeQuery(f"Unknown table {schema}.{name}.")
        row_count = con.execute(f"select count(*) from {_quote(schema, name)}").fetchone()[0]
        result = con.execute(f"select * from {_quote(schema, name)} limit ?", [limit])
        col_names = [d[0] for d in result.description]
        rows = [dict(zip(col_names, r)) for r in result.fetchall()]
        return {
            "schema": schema,
            "name": name,
            "row_count": row_count,
            "columns": [
                {"name": c[0], "type": c[1], "nullable": c[2] == "YES"}
                for c in columns
            ],
            "rows": rows,
            "limit": limit,
        }
    finally:
        con.close()


def _validate_readonly(sql: str) -> str:
    cleaned = sql.strip()
    if not cleaned:
        raise UnsafeQuery("Empty query.")
    without_trailing = cleaned.rstrip(";").strip()
    if ";" in without_trailing:
        raise UnsafeQuery("Multiple statements are not allowed.")
    scan = _STRING_LITERAL.sub("''", without_trailing)
    if not scan.lower().startswith(_ALLOWED_START):
        raise UnsafeQuery("Only SELECT / WITH / DESCRIBE / SHOW queries are allowed.")
    match = _FORBIDDEN.search(scan)
    if match:
        raise UnsafeQuery(f"Forbidden keyword detected: '{match.group(0)}'.")
    return without_trailing


def run_select(sql: str, limit: int | None = None) -> dict[str, Any]:
    limit = min(limit or config.MAX_QUERY_ROWS, config.MAX_QUERY_ROWS)
    validated = _validate_readonly(sql)
    lowered = validated.lower()
    if lowered.startswith(("describe", "show")):
        wrapped = validated
    else:
        wrapped = f"select * from ({validated}) as q limit {limit}"

    con = _connect()
    holder: dict[str, Any] = {}

    def worker() -> None:
        try:
            result = con.execute(wrapped)
            columns = [d[0] for d in result.description]
            holder["columns"] = columns
            holder["rows"] = [dict(zip(columns, r)) for r in result.fetchall()]
        except Exception as exc:  # pragma: no cover - runtime SQL errors
            holder["error"] = str(exc)

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()
    thread.join(config.QUERY_TIMEOUT_SECONDS)
    if thread.is_alive():
        try:
            con.interrupt()
        except Exception:
            pass
        thread.join(timeout=2)
        con.close()
        raise QueryTimeout(
            f"Query exceeded {config.QUERY_TIMEOUT_SECONDS}s and was interrupted."
        )

    con.close()

    if "error" in holder:
        raise UnsafeQuery(holder["error"])

    rows = holder.get("rows", [])
    return {
        "columns": holder.get("columns", []),
        "rows": rows,
        "row_count": len(rows),
        "limit": limit,
        "truncated": len(rows) >= limit,
    }
