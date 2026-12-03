"""Safe 'Break It / Fix It' data-quality demonstration.

The original seed is always copied to a backup before any modification, and
restoration copies the backup back first (before re-running dbt), so a failed
build can never leave the seed corrupted.
"""

from __future__ import annotations

import csv
import shutil
from typing import Any

from app.core import config
from app.services.jobs import job_manager


class DemoStateError(Exception):
    pass


def _read_rows() -> tuple[list[str], list[list[str]]]:
    with config.ORDER_ITEMS_SEED.open("r", newline="", encoding="utf-8") as fh:
        reader = csv.reader(fh)
        header = next(reader)
        rows = [row for row in reader]
    return header, rows


def status() -> dict[str, Any]:
    seed_exists = config.ORDER_ITEMS_SEED.exists()
    backup_exists = config.ORDER_ITEMS_BACKUP.exists()
    negative = 0
    min_price: float | None = None
    if seed_exists:
        header, rows = _read_rows()
        price_idx = header.index("price")
        for row in rows:
            try:
                value = float(row[price_idx])
            except (ValueError, IndexError):
                continue
            min_price = value if min_price is None else min(min_price, value)
            if value < 0:
                negative += 1
    return {
        "seed_exists": seed_exists,
        "backup_exists": backup_exists,
        "state": "broken" if negative else "healthy",
        "negative_price_rows": negative,
        "min_price": min_price,
        "seed_path": str(config.ORDER_ITEMS_SEED),
        "backup_path": str(config.ORDER_ITEMS_BACKUP),
        "can_break": seed_exists and not backup_exists and not job_manager.is_busy(),
        "can_restore": backup_exists,
        "busy": job_manager.is_busy(),
    }


def _backup() -> None:
    config.ensure_dirs()
    shutil.copy2(config.ORDER_ITEMS_SEED, config.ORDER_ITEMS_BACKUP)


def _restore_file() -> None:
    if config.ORDER_ITEMS_BACKUP.exists():
        shutil.copy2(config.ORDER_ITEMS_BACKUP, config.ORDER_ITEMS_SEED)
        config.ORDER_ITEMS_BACKUP.unlink()


def break_data() -> dict[str, Any]:
    if not config.ORDER_ITEMS_SEED.exists():
        raise DemoStateError("raw_order_items.csv seed was not found.")
    if config.ORDER_ITEMS_BACKUP.exists():
        raise DemoStateError(
            "Demo data is already broken. Restore it before breaking again."
        )
    if job_manager.is_busy():
        raise DemoStateError("A pipeline operation is running. Wait for it to finish.")

    _backup()
    try:
        header, rows = _read_rows()
        price_idx = header.index("price")
        order_idx = header.index("order_id")
        item_idx = header.index("order_item_id")
        modified: dict[str, Any] | None = None
        for row in rows:
            try:
                price = float(row[price_idx])
            except (ValueError, IndexError):
                continue
            if price > 0:
                modified = {
                    "order_id": row[order_idx],
                    "order_item_id": row[item_idx],
                    "original_price": row[price_idx],
                    "new_price": "-10.00",
                }
                row[price_idx] = "-10.00"
                break
        if modified is None:
            raise DemoStateError("Could not find a positive price row to modify.")
        with config.ORDER_ITEMS_SEED.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(header)
            writer.writerows(rows)
        job = job_manager.submit("build")
    except Exception:
        # Any failure while modifying/submitting must restore the original copy.
        _restore_file()
        raise

    return {
        "broken": True,
        "modified": modified,
        "job_id": job.id,
        "job": job.snapshot(),
        "expected": "dbt build should FAIL on assert_positive_amounts.",
    }


def restore_data() -> dict[str, Any]:
    if not config.ORDER_ITEMS_BACKUP.exists():
        raise DemoStateError("No backup found. Nothing to restore.")

    # Restore first, unconditionally, so a later failure cannot corrupt the seed.
    _restore_file()

    job = job_manager.submit("build")
    return {
        "restored": True,
        "job_id": job.id,
        "job": job.snapshot(),
        "expected": "dbt build should PASS again (all checks green).",
    }


def restore_on_startup() -> bool:
    """If a previous demo left the seed modified, restore it silently."""
    if config.ORDER_ITEMS_BACKUP.exists():
        _restore_file()
        return True
    return False
