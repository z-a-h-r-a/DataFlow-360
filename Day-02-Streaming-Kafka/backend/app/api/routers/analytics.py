from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.order import ORDER_STATUSES, Order, OrderItem
from app.models.streaming import StreamingEventTypeCount, StreamingWindowAgg

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


def _money(value) -> float:
    return float(value or Decimal("0"))


@router.get("/business")
def business_analytics(db: Session = Depends(get_db)) -> dict:
    now = datetime.now(timezone.utc)
    revenue = db.scalar(
        select(func.coalesce(func.sum(Order.total_amount), 0)).where(
            Order.status != "CANCELLED"
        )
    )
    total_orders = db.scalar(select(func.count()).select_from(Order)) or 0
    paid_orders = (
        db.scalar(
            select(func.count()).select_from(Order).where(Order.status != "CANCELLED")
        )
        or 0
    )

    since = now - timedelta(minutes=10)
    recent_orders = (
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(Order.created_at >= since, Order.status != "CANCELLED")
        )
        or 0
    )
    recent_revenue = db.scalar(
        select(func.coalesce(func.sum(Order.total_amount), 0)).where(
            Order.created_at >= since, Order.status != "CANCELLED"
        )
    )

    status_counts = dict(
        db.execute(select(Order.status, func.count()).group_by(Order.status)).all()
    )
    orders_by_status = [
        {"status": status, "count": int(status_counts.get(status, 0))}
        for status in ORDER_STATUSES
    ]

    category_rows = db.execute(
        select(
            OrderItem.category_name,
            func.count(func.distinct(Order.id)),
            func.coalesce(func.sum(OrderItem.line_total), 0),
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status != "CANCELLED")
        .group_by(OrderItem.category_name)
        .order_by(func.coalesce(func.sum(OrderItem.line_total), 0).desc())
    ).all()
    orders_by_category = [
        {"category": row[0] or "uncategorized", "orders": int(row[1]), "revenue": _money(row[2])}
        for row in category_rows
    ]

    top_rows = db.execute(
        select(
            OrderItem.product_name,
            func.coalesce(func.sum(OrderItem.quantity), 0),
            func.coalesce(func.sum(OrderItem.line_total), 0),
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status != "CANCELLED")
        .group_by(OrderItem.product_name)
        .order_by(func.coalesce(func.sum(OrderItem.line_total), 0).desc())
        .limit(8)
    ).all()
    top_products = [
        {"product": row[0], "units": int(row[1]), "revenue": _money(row[2])}
        for row in top_rows
    ]

    series_rows = db.execute(
        select(
            func.date(Order.created_at).label("day"),
            func.count().label("orders"),
            func.coalesce(func.sum(Order.total_amount), 0).label("revenue"),
        )
        .where(Order.status != "CANCELLED")
        .group_by(func.date(Order.created_at))
        .order_by(func.date(Order.created_at))
    ).all()
    revenue_series = [
        {"date": str(row.day), "orders": int(row.orders), "revenue": _money(row.revenue)}
        for row in series_rows
    ]

    return {
        "total_orders": int(total_orders),
        "paid_orders": int(paid_orders),
        "total_revenue": _money(revenue),
        "avg_order_value": round(_money(revenue) / paid_orders, 2) if paid_orders else 0.0,
        "orders_per_minute": round(recent_orders / 10, 2),
        "revenue_per_minute": round(_money(recent_revenue) / 10, 2),
        "orders_by_category": orders_by_category,
        "orders_by_status": orders_by_status,
        "top_products": top_products,
        "revenue_series": revenue_series,
    }


@router.get("/windows")
def window_aggregates(
    window_type: str = Query(default="tumbling", pattern="^(tumbling|sliding)$"),
    limit: int = Query(default=60, ge=1, le=500),
    db: Session = Depends(get_db),
) -> dict:
    rows = db.scalars(
        select(StreamingWindowAgg)
        .where(StreamingWindowAgg.window_type == window_type)
        .order_by(StreamingWindowAgg.window_start.desc(), StreamingWindowAgg.category)
        .limit(limit)
    ).all()
    # collapse per-window totals (category='all') for charting
    totals = [
        {
            "window_start": row.window_start.isoformat(),
            "window_end": row.window_end.isoformat(),
            "orders": row.order_count,
            "revenue": _money(row.total_revenue),
            "avg_order_amount": _money(row.avg_order_amount),
        }
        for row in rows
        if row.category == "all"
    ]
    totals.sort(key=lambda r: r["window_start"])
    categories = [
        {
            "window_start": row.window_start.isoformat(),
            "window_end": row.window_end.isoformat(),
            "category": row.category,
            "orders": row.order_count,
            "revenue": _money(row.total_revenue),
            "avg_order_amount": _money(row.avg_order_amount),
        }
        for row in rows
        if row.category != "all"
    ]
    categories.sort(key=lambda r: (r["window_start"], r["category"]))
    return {
        "window_type": window_type,
        "totals": totals,
        "by_category": categories,
        "row_count": len(rows),
    }


@router.get("/event-types")
def event_type_counts(db: Session = Depends(get_db)) -> dict:
    rows = db.scalars(
        select(StreamingEventTypeCount).order_by(
            StreamingEventTypeCount.window_start.desc()
        )
    ).all()
    totals: dict[str, int] = {}
    for row in rows:
        totals[row.event_type] = totals.get(row.event_type, 0) + row.event_count
    latest = [
        {
            "window_start": row.window_start.isoformat(),
            "window_end": row.window_end.isoformat(),
            "event_type": row.event_type,
            "count": row.event_count,
        }
        for row in rows[:40]
    ]
    return {
        "by_type": [{"event_type": k, "count": v} for k, v in sorted(totals.items())],
        "latest": latest,
    }
