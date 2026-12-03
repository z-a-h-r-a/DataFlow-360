"""Parse real dbt artifacts (manifest.json / run_results.json).

Nothing here is hardcoded: statuses, durations and test lists come from the
files dbt writes into ``target/`` on every run.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from app.core import config

_TEST_DESCRIPTIONS = {
    "assert_positive_amounts": "All item prices and freight values are non-negative.",
    "assert_payment_reconciliation": "Payment equals item price + freight per order (tolerance 0.05).",
    "assert_delivery_after_purchase": "Delivered date is never before the purchase date.",
    "assert_orders_have_items": "Every order has at least one order item.",
}


def _load_json(path: Path) -> Optional[dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def load_manifest() -> Optional[dict[str, Any]]:
    return _load_json(config.TARGET_DIR / "manifest.json")


def load_run_results() -> Optional[dict[str, Any]]:
    return _load_json(config.TARGET_DIR / "run_results.json")


def _normalize_status(status: str) -> str:
    status = (status or "").lower()
    if status in {"pass", "success", "passed"}:
        return "pass"
    if status in {"fail", "error", "failed", "runtime error"}:
        return "fail"
    if status == "warn":
        return "warn"
    if status in {"skipped", "skip"}:
        return "skip"
    return status or "unknown"


def _model_name(node: dict[str, Any], manifest: dict[str, Any]) -> str:
    for dep in node.get("depends_on", {}).get("nodes", []):
        if dep.startswith(("model.", "seed.")):
            dep_node = manifest.get("nodes", {}).get(dep)
            if dep_node:
                return dep_node.get("name", dep.split(".")[-1])
    return "(unknown)"


def _friendly_description(node: dict[str, Any], name: str) -> str:
    if node.get("description"):
        return node["description"]
    if name in _TEST_DESCRIPTIONS:
        return _TEST_DESCRIPTIONS[name]
    prefixes = {
        "not_null_": "Column contains no null values.",
        "unique_": "Column values are unique.",
        "accepted_values_": "Column only contains accepted values.",
        "relationships_": "Foreign key has a matching record in the referenced model.",
        "dbt_utils_expression_is_true_": "Custom expression holds for every row.",
        "dbt_utils_unique_combination_of_columns_": "Combination of columns is unique.",
    }
    for prefix, text in prefixes.items():
        if name.startswith(prefix):
            return text
    return "dbt data quality test."


def status_map() -> dict[str, dict[str, Any]]:
    """Map unique_id -> run result for the most recent dbt invocation."""
    run_results = load_run_results()
    if not run_results:
        return {}
    return {r["unique_id"]: r for r in run_results.get("results", [])}


@lru_cache(maxsize=1)
def _cached_manifest_mtime() -> float:
    path = config.TARGET_DIR / "manifest.json"
    return path.stat().st_mtime if path.exists() else 0.0


def summary() -> dict[str, Any]:
    run_results = load_run_results()
    manifest = load_manifest() or {}

    if not run_results:
        return {
            "available": False,
            "message": "No dbt run_results.json found. Run a build or test first.",
            "total_checks": 0,
            "checks_passed": 0,
            "tests_total": 0,
            "tests_passed": 0,
            "failed": 0,
            "warned": 0,
            "skipped": 0,
            "success_pct": 0.0,
            "elapsed_seconds": None,
            "last_command": None,
            "generated_at": None,
            "overall": "unknown",
            "latest_test_result": "unknown",
        }

    results = run_results.get("results", [])
    statuses = [_normalize_status(r.get("status", "")) for r in results]
    counts = Counter(statuses)

    test_results = [r for r in results if r["unique_id"].startswith("test.")]
    test_statuses = [_normalize_status(r.get("status", "")) for r in test_results]

    passed = counts.get("pass", 0)
    failed = counts.get("fail", 0)
    warned = counts.get("warn", 0)
    skipped = counts.get("skip", 0)
    usable = len(results) - skipped

    tests_passed = sum(1 for s in test_statuses if s == "pass")
    tests_total = len(test_results)
    duration = sum(float(r.get("execution_time") or 0.0) for r in results)

    if failed:
        overall = "failed"
    elif warned:
        overall = "warning"
    else:
        overall = "success"

    if not test_results:
        latest_test = "unknown"
    elif any(s == "fail" for s in test_statuses):
        latest_test = "failed"
    elif any(s == "warn" for s in test_statuses):
        latest_test = "warning"
    else:
        latest_test = "passed"

    return {
        "available": True,
        "total_checks": len(results),
        "checks_passed": passed,
        "tests_total": tests_total,
        "tests_passed": tests_passed,
        "failed": failed,
        "warned": warned,
        "skipped": skipped,
        "success_pct": round(100.0 * passed / usable, 2) if usable else 0.0,
        "elapsed_seconds": round(float(run_results.get("elapsed_time") or duration), 2),
        "last_command": run_results.get("args", {}).get("which"),
        "generated_at": run_results.get("metadata", {}).get("generated_at"),
        "invocation_id": run_results.get("metadata", {}).get("invocation_id"),
        "overall": overall,
        "latest_test_result": latest_test,
        "resource_counts": dict(Counter(r["unique_id"].split(".")[0] for r in results)),
        "manifest_node_count": len(manifest.get("nodes", {})),
    }


def tests() -> list[dict[str, Any]]:
    run_results = load_run_results()
    manifest = load_manifest() or {}
    if not run_results:
        return []

    nodes = manifest.get("nodes", {})
    items: list[dict[str, Any]] = []
    for result in run_results.get("results", []):
        uid = result.get("unique_id", "")
        if not uid.startswith("test."):
            continue
        node = nodes.get(uid, {})
        name = node.get("name", uid.split(".")[-1])
        original_path = (node.get("original_file_path") or "").replace("/", "\\")
        severity = node.get("config", {}).get("severity", "error")
        items.append(
            {
                "unique_id": uid,
                "name": name,
                "model": _model_name(node, manifest),
                "status": _normalize_status(result.get("status", "")),
                "severity": severity,
                "description": _friendly_description(node, name),
                "execution_time": round(float(result.get("execution_time") or 0.0), 4),
                "failures": result.get("failures"),
                "message": result.get("message"),
                "singular": original_path.lower().startswith("tests"),
                "depends_on": node.get("depends_on", {}).get("nodes", []),
                "compiled_code": (result.get("compiled_code") or "")[:4000],
            }
        )

    severity_order = {"fail": 0, "warn": 1, "skip": 2, "pass": 3}
    items.sort(key=lambda t: (severity_order.get(t["status"], 9), t["model"], t["name"]))
    return items


def model_tests() -> dict[str, list[str]]:
    """Map model unique_id -> list of test names (from the manifest)."""
    manifest = load_manifest() or {}
    result: dict[str, list[str]] = defaultdict(list)
    for uid, node in manifest.get("nodes", {}).items():
        if not uid.startswith("test."):
            continue
        for dep in node.get("depends_on", {}).get("nodes", []):
            if dep.startswith(("model.", "seed.")):
                result[dep].append(node.get("name", uid.split(".")[-1]))
                break
    return dict(result)
