"""ORM models. Importing this package registers every table on Base.metadata."""

from app.models.cart import Cart, CartItem
from app.models.category import Category
from app.models.order import (
    ORDER_STATUSES,
    ORDER_TRANSITIONS,
    STATUS_EVENT_TYPES,
    Order,
    OrderItem,
)
from app.models.outbox import (
    OUTBOX_FAILED,
    OUTBOX_PENDING,
    OUTBOX_PUBLISHED,
    OutboxEvent,
)
from app.models.product import Product
from app.models.streaming import (
    KafkaMessage,
    LateEvent,
    ProcessedEvent,
    RejectedEvent,
    ServiceHeartbeat,
    SparkBatchMetric,
    SparkQueryStatus,
    StreamingEventTypeCount,
    StreamingWindowAgg,
)
from app.models.user import ROLE_ADMIN, ROLE_CUSTOMER, User

__all__ = [
    "Cart",
    "CartItem",
    "Category",
    "KafkaMessage",
    "LateEvent",
    "ORDER_STATUSES",
    "ORDER_TRANSITIONS",
    "OUTBOX_FAILED",
    "OUTBOX_PENDING",
    "OUTBOX_PUBLISHED",
    "Order",
    "OrderItem",
    "OutboxEvent",
    "ProcessedEvent",
    "Product",
    "ROLE_ADMIN",
    "ROLE_CUSTOMER",
    "RejectedEvent",
    "STATUS_EVENT_TYPES",
    "ServiceHeartbeat",
    "SparkBatchMetric",
    "SparkQueryStatus",
    "StreamingEventTypeCount",
    "StreamingWindowAgg",
    "User",
]
