"""Execute the dbt analysis queries against the built DuckDB warehouse.

The analyses are written with dbt `ref()` calls so they stay lineage-aware.
This script renders those refs to fully-qualified `marts.<model>` names and
runs each query, exporting a CSV and a Markdown table to outputs/.

Usage:
    python scripts/run_analyses.py
"""

from __future__ import annotations

import re
from pathlib import Path

import duckdb

PROJECT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = PROJECT_DIR / "outputs" / "day01.duckdb"
ANALYSES_DIR = PROJECT_DIR / "analyses"
OUTPUTS_DIR = PROJECT_DIR / "outputs"

REF_PATTERN = re.compile(r"\{\{\s*ref\('([^']+)'\)\s*\}\}")


def render(sql: str) -> str:
    return REF_PATTERN.sub(lambda m: f"marts.{m.group(1)}", sql)


def to_markdown(name: str, columns: list[str], rows: list[tuple]) -> str:
    lines = [f"### {name}", ""]
    lines.append("| " + " | ".join(columns) + " |")
    lines.append("| " + " | ".join(["---"] * len(columns)) + " |")
    for row in rows:
        lines.append("| " + " | ".join(str(value) for value in row) + " |")
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    if not DB_PATH.exists():
        raise SystemExit(
            f"Database not found at {DB_PATH}. Run `dbt build` first."
        )

    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    sections = ["# Day 01 - Analytical query results", ""]
    con = duckdb.connect(str(DB_PATH), read_only=True)

    for path in sorted(ANALYSES_DIR.glob("q*.sql")):
        sql = render(path.read_text(encoding="utf-8"))
        result = con.execute(sql)
        columns = [desc[0] for desc in result.description]
        rows = result.fetchall()

        csv_path = OUTPUTS_DIR / f"{path.stem}.csv"
        escaped_path = csv_path.as_posix().replace("'", "''")
        con.execute(
            f"COPY ({sql}) TO '{escaped_path}' (HEADER, DELIMITER ',')"
        )

        print(f"\n=== {path.stem} ===")
        print(to_markdown(path.stem, columns, rows))
        sections.append(to_markdown(path.stem, columns, rows))

    con.close()
    (OUTPUTS_DIR / "analyses_results.md").write_text(
        "\n".join(sections), encoding="utf-8"
    )
    print(f"\nSaved results to {OUTPUTS_DIR / 'analyses_results.md'}")


if __name__ == "__main__":
    main()
