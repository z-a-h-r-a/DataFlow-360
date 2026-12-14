"""Real infrastructure/streaming telemetry aggregation.

No metric here is hard-coded: PostgreSQL is queried, Kafka offsets and consumer
lag come from the broker via AdminClient, Spark progress is read from the rows
the streaming job writes, and storage stats are computed from the Parquet
output directory.
"""

from __future__ import annotations

import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from confluent_kafka import Consumer, ConsumerGroupTopicPartitions, TopicPartition
from confluent_kafka.admin import AdminClient
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.streaming import (
    KafkaMessage,
    LateEvent,
    ProcessedEvent,
    RejectedEvent,
    SparkBatchMetric,
    SparkQueryStatus,
    StreamingEventTypeCount,
    StreamingWindowAgg,
)

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def postgres_status(db: Session) -> dict:
    start = _now()
    try:
        db.execute(text("SELECT 1"))
        latency = (_now() - start).total_seconds() * 1000
        return {"status": "RUNNING", "latency_ms": round(latency, 2)}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "error": str(exc)[:300]}


def kafka_overview() -> dict:
    admin = AdminClient(
        {
            "bootstrap.servers": settings.kafka_bootstrap_servers,
            "socket.timeout.ms": 5000,
        }
    )
    consumer = None
    try:
        metadata = admin.list_topics(timeout=5)
        consumer = Consumer(
            {
                "bootstrap.servers": settings.kafka_bootstrap_servers,
                "group.id": "streampulse-monitor-probe",
                "enable.auto.commit": False,
                "socket.timeout.ms": 5000,
            }
        )
        business_topics = [
            settings.kafka_topic_orders,
            settings.kafka_topic_order_status,
            settings.kafka_topic_rejected,
        ]
        topics: list[dict] = []
        published = 0
        for name in business_topics:
            info = metadata.topics.get(name)
            if info is None or info.error is not None:
                topics.append(
                    {
                        "name": name,
                        "exists": False,
                        "partitions": 0,
                        "messages": 0,
                        "error": str(info.error) if info else "missing",
                    }
                )
                continue
            partitions = sorted(info.partitions.keys())
            messages = 0
            for partition in partitions:
                low, high = consumer.get_watermark_offsets(
                    TopicPartition(name, partition), timeout=3, cached=False
                )
                messages += max(0, high - low)
            if name != settings.kafka_topic_rejected:
                published += messages
            topics.append(
                {
                    "name": name,
                    "exists": True,
                    "partitions": len(partitions),
                    "messages": messages,
                    "error": None,
                }
            )

        consumed = 0
        lag = 0
        group_found = False
        try:
            group_offsets = admin.list_consumer_group_offsets(
                [ConsumerGroupTopicPartitions(settings.kafka_consumer_group_monitor)],
                request_timeout=5,
            )
            for future in group_offsets.values():
                result = future.result()
                for tp in result.topic_partitions or []:
                    offset = getattr(tp, "offset", None)
                    if offset is not None and offset >= 0:
                        consumed += offset
            group_found = True
            lag = max(0, published - consumed)
        except Exception as exc:  # noqa: BLE001 - group may not exist yet
            logger.info("Consumer group offsets unavailable: %s", exc)
            group_found = False

        return {
            "status": "RUNNING",
            "bootstrap_servers": settings.kafka_bootstrap_servers,
            "broker_count": len(metadata.brokers),
            "topics": topics,
            "messages_published": published,
            "messages_consumed": consumed,
            "consumer_lag": lag,
            "consumer_group": settings.kafka_consumer_group_monitor,
            "consumer_group_found": group_found,
            "error": None,
        }
    except Exception as exc:  # noqa: BLE001
        logger.warning("Kafka monitoring failed: %s", exc)
        return {
            "status": "ERROR",
            "bootstrap_servers": settings.kafka_bootstrap_servers,
            "broker_count": 0,
            "topics": [],
            "messages_published": 0,
            "messages_consumed": 0,
            "consumer_lag": 0,
            "consumer_group": settings.kafka_consumer_group_monitor,
            "consumer_group_found": False,
            "error": str(exc)[:300],
        }
    finally:
        if consumer is not None:
            consumer.close()


def spark_overview(db: Session) -> dict:
    queries = db.scalars(select(SparkQueryStatus).order_by(SparkQueryStatus.query_name)).all()
    batches = db.scalars(
        select(SparkBatchMetric).order_by(SparkBatchMetric.id.desc()).limit(25)
    ).all()
    totals = db.execute(
        select(
            func.coalesce(func.sum(SparkBatchMetric.num_input_rows), 0),
            func.coalesce(func.sum(SparkBatchMetric.num_processed_rows), 0),
        )
    ).one()

    now = _now()
    result_queries = []
    any_running = False
    for query in queries:
        updated = query.updated_at
        if updated is not None and updated.tzinfo is None:
            updated = updated.replace(tzinfo=timezone.utc)
        age = (now - updated).total_seconds() if updated else None
        effective = query.status
        if effective == "RUNNING" and age is not None and age > 60:
            effective = "STALE"
        if effective == "RUNNING":
            any_running = True
        result_queries.append(
            {
                "query_name": query.query_name,
                "status": effective,
                "app_id": query.app_id,
                "last_batch_id": query.last_batch_id,
                "last_batch_time": query.last_batch_time,
                "input_rows": query.input_rows,
                "processed_rows": query.processed_rows,
                "processing_rate": query.processing_rate,
                "avg_batch_duration_ms": query.avg_batch_duration_ms,
                "seconds_since_update": round(age, 1) if age is not None else None,
                "error": query.error,
            }
        )

    return {
        "status": "RUNNING" if any_running else ("STOPPED" if not queries else "STALE"),
        "query_count": len(queries),
        "queries": result_queries,
        "total_input_rows": int(totals[0]),
        "total_processed_rows": int(totals[1]),
        "recent_batches": [
            {
                "query_name": b.query_name,
                "batch_id": b.batch_id,
                "batch_time": b.batch_time,
                "input_rows": b.num_input_rows,
                "processed_rows": b.num_processed_rows,
                "processing_rate": b.processing_rate,
                "batch_duration_ms": b.batch_duration_ms,
                "state": b.state,
                "error": b.error,
            }
            for b in batches
        ],
        "spark_ui_url": settings.spark_ui_url,
    }


def storage_overview(db: Session) -> dict:
    root = Path(settings.outputs_dir)
    parquet_files = 0
    total_bytes = 0
    directories: list[dict] = []
    if root.exists():
        for current, _dirs, files in os.walk(root):
            parquet_here = 0
            size_here = 0
            for filename in files:
                if filename.endswith(".parquet"):
                    parquet_files += 1
                    parquet_here += 1
                    try:
                        size_here += (Path(current) / filename).stat().st_size
                    except OSError:
                        pass
            if parquet_here:
                directories.append(
                    {
                        "path": str(Path(current).relative_to(root)).replace("\\", "/") or ".",
                        "files": parquet_here,
                        "bytes": size_here,
                    }
                )
            total_bytes += size_here
    return {
        "status": "RUNNING" if root.exists() else "MISSING",
        "path": str(root),
        "parquet_files": parquet_files,
        "total_bytes": total_bytes,
        "directories": sorted(directories, key=lambda d: d["path"]),
        "window_rows": db.scalar(select(func.count()).select_from(StreamingWindowAgg)) or 0,
        "event_type_rows": db.scalar(select(func.count()).select_from(StreamingEventTypeCount))
        or 0,
    }


def quality_overview(db: Session) -> dict:
    total_received = db.scalar(select(func.count()).select_from(KafkaMessage)) or 0
    invalid_json = (
        db.scalar(
            select(func.count())
            .select_from(KafkaMessage)
            .where(KafkaMessage.is_valid_json.is_(False))
        )
        or 0
    )
    missing_fields = (
        db.scalar(
            select(func.count())
            .select_from(KafkaMessage)
            .where(
                KafkaMessage.is_valid_json.is_(True),
                KafkaMessage.has_required_fields.is_(False),
            )
        )
        or 0
    )
    with_id = (
        db.scalar(
            select(func.count())
            .select_from(KafkaMessage)
            .where(KafkaMessage.event_id.is_not(None))
        )
        or 0
    )
    distinct_ids = db.scalar(
        select(func.count(func.distinct(KafkaMessage.event_id))).where(
            KafkaMessage.event_id.is_not(None)
        )
    ) or 0
    duplicates = max(0, with_id - distinct_ids)

    rejected_total = db.scalar(select(func.count()).select_from(RejectedEvent)) or 0
    reason_rows = db.execute(
        select(RejectedEvent.reason, func.count()).group_by(RejectedEvent.reason)
    ).all()
    reasons = {reason: int(count) for reason, count in reason_rows}

    late_events = db.scalar(select(func.count()).select_from(LateEvent)) or 0
    processed = db.scalar(select(func.count()).select_from(ProcessedEvent)) or 0

    observed_invalid = invalid_json + missing_fields
    invalid_events = min(total_received, max(observed_invalid, rejected_total))
    valid_events = max(0, total_received - invalid_events)
    return {
        "total_events_received": int(total_received),
        "valid_events": int(valid_events),
        "invalid_events": int(invalid_events),
        "invalid_json": int(invalid_json),
        "missing_fields": int(missing_fields),
        "invalid_amount": int(reasons.get("invalid_amount", 0)),
        "unknown_event_type": int(reasons.get("unknown_event_type", 0)),
        "invalid_timestamp": int(reasons.get("invalid_timestamp", 0)),
        "rejected_by_spark": int(rejected_total),
        "duplicate_event_ids": int(duplicates),
        "late_arriving_events": int(late_events),
        "processed_events": int(processed),
        "validity_rate": round(valid_events / total_received * 100, 2) if total_received else 0.0,
        "rejection_reasons": [{"reason": r, "count": c} for r, c in reasons.items()],
    }


def pipeline_overview(db: Session) -> dict:
    pg = postgres_status(db)
    kafka = kafka_overview()
    spark = spark_overview(db)
    storage = storage_overview(db)

    components = [
        {"key": "backend", "label": "FastAPI Backend", "status": "RUNNING", "detail": settings.version},
        {"key": "postgres", "label": "PostgreSQL", "status": pg["status"], "detail": pg.get("error") or f"{pg.get('latency_ms', 0)} ms"},
        {"key": "kafka", "label": "Kafka Broker", "status": kafka["status"], "detail": kafka.get("error") or f"{kafka['broker_count']} broker(s)"},
        {"key": "topics", "label": "Kafka Topics", "status": "RUNNING" if all(t["exists"] for t in kafka["topics"]) and kafka["topics"] else "ERROR", "detail": f"{len(kafka['topics'])} topic(s)"},
        {"key": "spark", "label": "Spark Streaming", "status": spark["status"], "detail": f"{spark['query_count']} query(ies)"},
        {"key": "storage", "label": "Parquet Storage", "status": storage["status"], "detail": f"{storage['parquet_files']} file(s)"},
    ]
    return {
        "generated_at": _now().isoformat(),
        "components": components,
        "postgres": pg,
        "kafka": kafka,
        "spark": spark,
        "storage": storage,
    }


def latest_events(db: Session, limit: int = 50) -> list[dict]:
    rows = db.scalars(
        select(KafkaMessage).order_by(KafkaMessage.id.desc()).limit(limit)
    ).all()
    return [
        {
            "id": row.id,
            "topic": row.topic,
            "partition": row.partition,
            "offset": row.offset,
            "event_id": row.event_id,
            "event_type": row.event_type,
            "is_valid_json": row.is_valid_json,
            "has_required_fields": row.has_required_fields,
            "payload": row.payload,
            "consumed_at": row.consumed_at.isoformat() if row.consumed_at else None,
        }
        for row in rows
    ]


def recent_rejections(db: Session, limit: int = 50) -> list[dict]:
    rows = db.scalars(
        select(RejectedEvent).order_by(RejectedEvent.id.desc()).limit(limit)
    ).all()
    return [
        {
            "id": row.id,
            "event_id": row.event_id,
            "event_type": row.event_type,
            "reason": row.reason,
            "payload": row.payload,
            "rejected_at": row.rejected_at.isoformat() if row.rejected_at else None,
        }
        for row in rows
    ]


def service_heartbeats(db: Session) -> list[dict]:
    from app.models.streaming import ServiceHeartbeat

    rows = db.scalars(select(ServiceHeartbeat).order_by(ServiceHeartbeat.name)).all()
    now = _now()
    return [
        {
            "name": row.name,
            "status": row.status,
            "detail": row.detail,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
            "age_seconds": round((now - row.updated_at).total_seconds(), 1)
            if row.updated_at
            else None,
        }
        for row in rows
    ]
