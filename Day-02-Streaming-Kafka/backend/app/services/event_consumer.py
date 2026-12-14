"""Monitoring consumer.

Consumes the business topics with a dedicated consumer group and persists
every observed message to `kafka_messages` so the monitoring dashboard and the
data-quality view can report real received/duplicate/invalid counts without
querying Kafka on every HTTP request.
"""

from __future__ import annotations

import json
import logging
import signal
import sys
from datetime import datetime, timezone

from confluent_kafka import Consumer, KafkaError
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.logging import configure_logging
from app.models.streaming import KafkaMessage, ServiceHeartbeat

logger = logging.getLogger("event_consumer")
_running = True

REQUIRED_FIELDS = ("event_id", "event_type", "order_id", "customer_id", "total_amount")


def _stop(*_args) -> None:
    global _running
    _running = False


def _heartbeat(status: str, detail: str | None = None) -> None:
    db = SessionLocal()
    try:
        stmt = pg_insert(ServiceHeartbeat).values(
            name="event-consumer",
            status=status,
            detail=detail,
            updated_at=datetime.now(timezone.utc),
        ).on_conflict_do_update(
            index_elements=[ServiceHeartbeat.name],
            set_={"status": status, "detail": detail, "updated_at": datetime.now(timezone.utc)},
        )
        db.execute(stmt)
        db.commit()
    finally:
        db.close()


def _persist(message) -> None:
    payload: dict | None = None
    is_valid_json = True
    try:
        payload = json.loads(message.value().decode("utf-8"))
    except Exception:  # noqa: BLE001
        is_valid_json = False

    event_id = payload.get("event_id") if isinstance(payload, dict) else None
    event_type = payload.get("event_type") if isinstance(payload, dict) else None
    has_required = isinstance(payload, dict) and all(
        payload.get(field) is not None for field in REQUIRED_FIELDS
    )

    db = SessionLocal()
    try:
        stmt = pg_insert(KafkaMessage).values(
            topic=message.topic(),
            partition=message.partition(),
            offset=message.offset(),
            event_id=str(event_id) if event_id else None,
            event_type=str(event_type) if event_type else None,
            is_valid_json=is_valid_json,
            has_required_fields=has_required,
            payload=payload if isinstance(payload, dict) else None,
            consumed_at=datetime.now(timezone.utc),
        )
        stmt = stmt.on_conflict_do_nothing(
            index_elements=[
                KafkaMessage.topic,
                KafkaMessage.partition,
                KafkaMessage.offset,
            ]
        )
        db.execute(stmt)
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        logger.exception("Failed to persist message: %s", exc)
    finally:
        db.close()


def main() -> None:
    configure_logging()
    signal.signal(signal.SIGINT, _stop)
    signal.signal(signal.SIGTERM, _stop)

    consumer = Consumer(
        {
            "bootstrap.servers": settings.kafka_bootstrap_servers,
            "group.id": settings.kafka_consumer_group_monitor,
            "auto.offset.reset": "earliest",
            "enable.auto.commit": True,
            "client.id": "streampulse-monitor",
        }
    )
    topics = [settings.kafka_topic_orders, settings.kafka_topic_order_status]
    consumer.subscribe(topics)
    logger.info("Monitoring consumer subscribed to %s", topics)
    _heartbeat("RUNNING", "subscribed")

    last_heartbeat = datetime.now(timezone.utc)
    try:
        while _running:
            msg = consumer.poll(1.0)
            if msg is None:
                if (datetime.now(timezone.utc) - last_heartbeat).total_seconds() > 5:
                    _heartbeat("RUNNING", "idle")
                    last_heartbeat = datetime.now(timezone.utc)
                continue
            if msg.error():
                if msg.error().code() == KafkaError._PARTITION_EOF:
                    continue
                logger.error("Consumer error: %s", msg.error())
                _heartbeat("ERROR", str(msg.error())[:500])
                continue
            _persist(msg)
            _heartbeat("RUNNING", f"consumed offset {msg.offset()}")
            last_heartbeat = datetime.now(timezone.utc)
    finally:
        consumer.close()
        _heartbeat("STOPPED", "closed")
        logger.info("Monitoring consumer stopped")


if __name__ == "__main__":
    main()
