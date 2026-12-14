from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class KafkaMessage(Base):
    """Raw message observed by the monitoring consumer (not by Spark)."""

    __tablename__ = "kafka_messages"
    __table_args__ = (
        UniqueConstraint("topic", "partition", "offset", name="uq_kafka_message_offset"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    topic: Mapped[str] = mapped_column(String(120), index=True)
    partition: Mapped[int] = mapped_column(Integer, default=0)
    offset: Mapped[int] = mapped_column(Integer, default=0)
    event_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    event_type: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    is_valid_json: Mapped[bool] = mapped_column(Boolean, default=True)
    has_required_fields: Mapped[bool] = mapped_column(Boolean, default=True)
    payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    consumed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class RejectedEvent(Base):
    """Event rejected by the Spark validation stage."""

    __tablename__ = "rejected_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    event_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    topic: Mapped[str | None] = mapped_column(String(120), nullable=True)
    reason: Mapped[str] = mapped_column(String(200), index=True)
    payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    rejected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class LateEvent(Base):
    """Valid event whose event_time arrived after the watermark window."""

    __tablename__ = "late_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    event_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    event_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    lateness_seconds: Mapped[float] = mapped_column(Float, default=0.0)
    detected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class ProcessedEvent(Base):
    """Idempotency ledger used by Spark to detect duplicate event ids."""

    __tablename__ = "processed_events"

    event_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    source: Mapped[str] = mapped_column(String(40), default="spark")
    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )


class StreamingWindowAgg(Base):
    """Final windowed aggregation result persisted by Spark."""

    __tablename__ = "streaming_window_agg"
    __table_args__ = (
        UniqueConstraint(
            "window_type",
            "window_start",
            "window_end",
            "category",
            name="uq_window_agg_key",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    window_type: Mapped[str] = mapped_column(String(20), index=True)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    window_end: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    category: Mapped[str] = mapped_column(String(120), default="all")
    order_count: Mapped[int] = mapped_column(Integer, default=0)
    total_revenue: Mapped[Decimal] = mapped_column(
        Numeric(16, 2), default=Decimal("0.00")
    )
    avg_order_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), default=Decimal("0.00")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class StreamingEventTypeCount(Base):
    """Windowed count of events per event type (all lifecycle events)."""

    __tablename__ = "streaming_event_type_counts"
    __table_args__ = (
        UniqueConstraint(
            "window_start", "window_end", "event_type", name="uq_event_type_window"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    window_end: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    event_type: Mapped[str] = mapped_column(String(40), index=True)
    event_count: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class SparkBatchMetric(Base):
    __tablename__ = "spark_batch_metrics"

    id: Mapped[int] = mapped_column(primary_key=True)
    query_name: Mapped[str] = mapped_column(String(80), index=True)
    batch_id: Mapped[int] = mapped_column(Integer, default=0)
    app_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    batch_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    num_input_rows: Mapped[int] = mapped_column(Integer, default=0)
    num_processed_rows: Mapped[int] = mapped_column(Integer, default=0)
    processing_rate: Mapped[float] = mapped_column(Float, default=0.0)
    batch_duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    state: Mapped[str] = mapped_column(String(40), default="RUNNING")
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class SparkQueryStatus(Base):
    __tablename__ = "spark_query_status"

    id: Mapped[int] = mapped_column(primary_key=True)
    query_name: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(40), default="STOPPED")
    app_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    last_batch_id: Mapped[int] = mapped_column(Integer, default=0)
    last_batch_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    input_rows: Mapped[int] = mapped_column(Integer, default=0)
    processed_rows: Mapped[int] = mapped_column(Integer, default=0)
    processing_rate: Mapped[float] = mapped_column(Float, default=0.0)
    avg_batch_duration_ms: Mapped[float] = mapped_column(Float, default=0.0)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class ServiceHeartbeat(Base):
    """Liveness signal for outbox worker / monitor consumer / spark job."""

    __tablename__ = "service_heartbeats"

    name: Mapped[str] = mapped_column(String(80), primary_key=True)
    status: Mapped[str] = mapped_column(String(40), default="RUNNING")
    detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )
