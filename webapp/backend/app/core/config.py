"""Central configuration for the Day 01 web application.

All paths are resolved from environment variables with sensible defaults that
point at the existing dbt project, so nothing about the pipeline is duplicated
or moved.
"""

from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]
WEBAPP_DIR = BACKEND_DIR.parent
REPO_ROOT = WEBAPP_DIR.parent


def _env_path(name: str, default: Path) -> Path:
    value = os.getenv(name)
    return Path(value).resolve() if value else default.resolve()


# The existing dbt project (never modified by the web application).
PROJECT_DIR = _env_path("DAY01_PROJECT_DIR", REPO_ROOT / "Day-01-ELT-dbt")

DB_PATH = PROJECT_DIR / "outputs" / "day01.duckdb"
OUTPUTS_DIR = PROJECT_DIR / "outputs"
TARGET_DIR = PROJECT_DIR / "target"
SEEDS_DIR = PROJECT_DIR / "seeds"
BACKUP_DIR = OUTPUTS_DIR / "_demo_backup"
ORDER_ITEMS_SEED = SEEDS_DIR / "raw_order_items.csv"
ORDER_ITEMS_BACKUP = BACKUP_DIR / "raw_order_items.csv"

FRONTEND_DIST = WEBAPP_DIR / "frontend" / "dist"

# Python / dbt executables from the project virtual environment.
if sys.platform == "win32":
    _venv_python = PROJECT_DIR / ".venv" / "Scripts" / "python.exe"
    _dbt = PROJECT_DIR / ".venv" / "Scripts" / "dbt.exe"
else:
    _venv_python = PROJECT_DIR / ".venv" / "bin" / "python"
    _dbt = PROJECT_DIR / ".venv" / "bin" / "dbt"

VENV_PYTHON = _venv_python if _venv_python.exists() else Path(sys.executable)
DBT_EXE = _dbt if _dbt.exists() else Path("dbt")
POWERSHELL = shutil.which("pwsh") or shutil.which("powershell") or "powershell"

DBT_PROFILES_DIR = "profiles"

# Safety limits for the database explorer.
QUERY_TIMEOUT_SECONDS = int(os.getenv("DAY01_QUERY_TIMEOUT", "8"))
MAX_QUERY_ROWS = int(os.getenv("DAY01_MAX_ROWS", "500"))
MAX_PREVIEW_ROWS = int(os.getenv("DAY01_PREVIEW_ROWS", "100"))

ALLOWED_SCHEMAS = {"raw", "staging", "marts"}

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "DAY01_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000",
    ).split(",")
    if origin.strip()
]

# Documented reference values (from the project README). These are clearly
# labelled as "documented" in the API so the UI never confuses them with live
# values read from DuckDB.
DOCUMENTED_BENCHMARKS = {
    "models": 13,
    "seeds": 7,
    "expected_checks": 94,
    "data_tests": 74,
    "singular_tests": 4,
    "build_time_seconds": 4.4,
    "source_seed": 42,
}

DATA_SOURCE_NOTE = (
    "Synthetic Olist-like e-commerce dataset generated with a fixed random "
    "seed (42). Values illustrate the pipeline, not real market data."
)


def ensure_dirs() -> None:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
