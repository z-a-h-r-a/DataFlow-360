"""Business event construction and transactional-outbox enqueueing."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.order import Order
from app.models.outbox import OUTBOX_PENDING, OutboxEvent


def utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def primary_category(order: Order) -> str:
    """Category of the highest-value line item (used for analytics)."""

    if not order.items:
        return "uncategorized"
    best = max(order.items, key=lambda item: float(item.line_total))
    return best.category_name or "uncategorized"


def build_order_event(order: Order, event_type: str, status: str) -> dict:
    event_id = str(uuid.uuid4())
    return {
        "event_id": event_id,
        "event_type": event_type,
        "order_id": order.id,
        "order_number": order.order_number,
        "customer_id": order.user_id,
        "total_amount": float(order.total_amount),
        "category": primary_category(order),
        "status": status,
        "currency": "USD",
        "item_count": len(order.items),
        "event_time": utc_iso(),
        "source": "streampulse-backend",
        "schema_version": 1,
    }


def enqueue_order_event(
    db: Session,
    order: Order,
    event_type: str,
    status: str,
) -> OutboxEvent:
    """Add an outbox row to the current transaction (caller commits)."""

    payload = build_order_event(order, event_type, status)
    is_creation = event_type == "ORDER_CREATED"
    topic = (
        settings.kafka_topic_orders
        if is_creation
        else settings.kafka_topic_order_status
    )
    event = OutboxEvent(
        id=payload["event_id"],
        event_type=event_type,
        topic=topic,
        aggregate_type="order",
        aggregate_id=str(order.id),
        payload=payload,
        status=OUTBOX_PENDING,
    )
    db.add(event)
    return event
