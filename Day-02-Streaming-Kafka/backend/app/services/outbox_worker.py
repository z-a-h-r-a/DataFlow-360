"""Transactional-outbox publisher.

Runs as a standalone process (`python -m app.services.outbox_worker`). It
polls unpublished outbox rows, publishes them to Kafka with an idempotent
producer, and marks them published. Delivery is at-least-once; consumers
deduplicate on `event_id`.
"""

from __future__ import annotations

import logging
import signal
import sys
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.database import SessionLocal
from app.core.logging import configure_logging
from app.models.outbox import (
    OUTBOX_FAILED,
    OUTBOX_PENDING,
    OUTBOX_PUBLISHED,
    OutboxEvent,
)
from app.models.streaming import ServiceHeartbeat
from app.services.kafka_producer import get_producer

logger = logging.getLogger("outbox_worker")

_running = True


def _stop(*_args) -> None:
    global _running
    _running = False
    logger.info("Shutdown requested for outbox worker")


def _backoff_seconds(attempts: int) -> int:
    return min(300, 2 ** min(attempts, 8))


def _heartbeat(db, status: str, detail: str | None = None) -> None:
    stmt = pg_insert(ServiceHeartbeat).values(
        name="outbox-worker", status=status, detail=detail, updated_at=datetime.now(timezone.utc)
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=[ServiceHeartbeat.name],
        set_={"status": status, "detail": detail, "updated_at": datetime.now(timezone.utc)},
    )
    db.execute(stmt)
    db.commit()


def publish_batch() -> int:
    db = SessionLocal()
    published = 0
    try:
        now = datetime.now(timezone.utc)
        rows = (
            db.execute(
                select(OutboxEvent)
                .where(
                    OutboxEvent.status.in_([OUTBOX_PENDING, OUTBOX_FAILED]),
                    OutboxEvent.next_attempt_at <= now,
                )
                .order_by(OutboxEvent.created_at)
                .limit(50)
                .with_for_update(skip_locked=True)
            )
            .scalars()
            .all()
        )
        if not rows:
            _heartbeat(db, "RUNNING", "idle")
            return 0

        producer = get_producer()
        for row in rows:
            producer.publish(row.topic, row.id, row.payload)
        remaining = producer.flush(15.0)
        errors = producer.take_errors()

        for row in rows:
            row.attempts += 1
            if remaining:
                row.status = OUTBOX_FAILED
                row.last_error = f"flush timed out with {remaining} pending message(s)"
                row.next_attempt_at = datetime.now(timezone.utc) + timedelta(
                    seconds=_backoff_seconds(row.attempts)
                )
            elif row.id in errors:
                row.status = OUTBOX_FAILED
                row.last_error = errors[row.id]
                row.next_attempt_at = datetime.now(timezone.utc) + timedelta(
                    seconds=_backoff_seconds(row.attempts)
                )
                logger.warning("Publish failed for %s: %s", row.id, errors[row.id])
            else:
                row.status = OUTBOX_PUBLISHED
                row.published_at = datetime.now(timezone.utc)
                row.last_error = None
                published += 1
        db.commit()
        _heartbeat(db, "RUNNING", f"published {published} event(s)")
        if published:
            logger.info("Published %d outbox event(s)", published)
        return published
    except Exception as exc:  # noqa: BLE001 - keep the worker alive
        db.rollback()
        logger.exception("Outbox batch failed: %s", exc)
        try:
            _heartbeat(db, "ERROR", str(exc)[:500])
        except Exception:  # noqa: BLE001
            db.rollback()
        return 0
    finally:
        db.close()


def main() -> None:
    configure_logging()
    signal.signal(signal.SIGINT, _stop)
    signal.signal(signal.SIGTERM, _stop)
    logger.info("Outbox worker started")
    while _running:
        count = publish_batch()
        time.sleep(0.25 if count else 1.0)
    logger.info("Outbox worker stopped")
    sys.exit(0)


if __name__ == "__main__":
    main()
