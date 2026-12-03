"""Live analytical queries against the DuckDB warehouse (read-only)."""

from __future__ import annotations

from typing import Any

import duckdb

from app.core import config


class WarehouseUnavailable(Exception):
    """Raised when the DuckDB warehouse cannot be read."""


def _connect() -> duckdb.DuckDBPyConnection:
    if not config.DB_PATH.exists():
        raise WarehouseUnavailable(
            f"Warehouse not found at {config.DB_PATH}. Run a dbt build first."
        )
    try:
        return duckdb.connect(str(config.DB_PATH), read_only=True)
    except Exception as exc:  # pragma: no cover - depends on runtime lock
        raise WarehouseUnavailable(
            f"Warehouse is currently unavailable ({exc}). A build may be running."
        ) from exc


def _query(sql: str, params: list[Any] | None = None) -> list[dict[str, Any]]:
    con = _connect()
    try:
        result = con.execute(sql, params or [])
        columns = [d[0] for d in result.description]
        return [dict(zip(columns, row)) for row in result.fetchall()]
    finally:
        con.close()


def kpis() -> dict[str, Any]:
    rows = _query(
        """
        select
            count(*)                                                    as total_orders,
            count(*) filter (where order_status = 'delivered')          as delivered_orders,
            round(sum(total_payment) filter (where order_status = 'delivered'), 2)
                                                                        as revenue,
            round(avg(total_payment) filter (where order_status = 'delivered'), 2)
                                                                        as avg_order_value,
            round(100.0 * avg(case when delivered_on_time then 1.0 else 0.0 end)
                  filter (where delivered_on_time is not null), 2)      as on_time_rate,
            round(avg(delivery_days)
                  filter (where delivery_days is not null), 2)          as avg_delivery_days
        from marts.fct_orders
        """
    )
    return rows[0] if rows else {}


def revenue_monthly() -> list[dict[str, Any]]:
    return _query(
        """
        with monthly as (
            select
                d.year,
                d.month,
                d.month_name,
                count(*)              as orders,
                sum(o.total_payment)  as revenue,
                avg(o.total_payment)  as avg_order_value
            from marts.fct_orders o
            join marts.dim_dates d on o.date_key = d.date_key
            where o.order_status = 'delivered'
            group by d.year, d.month, d.month_name
        )
        select
            year,
            month,
            month_name,
            orders,
            round(revenue, 2) as revenue,
            round(avg_order_value, 2) as avg_order_value,
            round(
                100.0 * (revenue - lag(revenue) over (order by year, month))
                / nullif(lag(revenue) over (order by year, month), 0), 2
            ) as mom_growth_pct
        from monthly
        order by year, month
        """
    )


def categories(limit: int = 10) -> list[dict[str, Any]]:
    return _query(
        """
        select
            product_category_name,
            count(distinct order_id)          as orders,
            count(*)                          as units,
            round(sum(item_total_value), 2)   as revenue,
            round(avg(price), 2)              as avg_item_price,
            round(sum(freight_value), 2)      as freight_revenue
        from marts.fct_order_items
        where order_status = 'delivered'
        group by product_category_name
        order by revenue desc
        limit ?
        """,
        [limit],
    )


def rfm() -> list[dict[str, Any]]:
    return _query(
        """
        with ref as (
            select max(order_purchase_at) as d
            from marts.fct_orders where order_status = 'delivered'
        ),
        customer_orders as (
            select
                customer_key,
                max(order_purchase_at) as last_at,
                count(*)               as frequency,
                sum(total_payment)     as monetary
            from marts.fct_orders
            where order_status = 'delivered'
            group by customer_key
        ),
        scored as (
            select
                frequency,
                monetary,
                date_diff('day', last_at, ref.d) as recency_days,
                ntile(4) over (order by last_at asc)  as r_score,
                ntile(4) over (order by frequency asc) as f_score,
                ntile(4) over (order by monetary asc)  as m_score
            from customer_orders cross join ref
        )
        select
            case
                when r_score = 4 and f_score >= 3 then 'Champions'
                when r_score >= 3 and f_score >= 2 then 'Loyal'
                when r_score <= 2 and f_score >= 3 then 'At Risk'
                when r_score = 1 then 'Lost'
                else 'Occasional'
            end as segment,
            count(*) as customers,
            round(avg(recency_days), 1) as avg_recency_days,
            round(avg(frequency), 2)    as avg_frequency,
            round(avg(monetary), 2)     as avg_monetary,
            round(sum(monetary), 2)     as total_revenue
        from scored
        group by segment
        order by total_revenue desc
        """
    )


def order_status() -> list[dict[str, Any]]:
    return _query(
        """
        select
            order_status,
            count(*)                    as orders,
            round(sum(total_payment), 2) as revenue
        from marts.fct_orders
        group by order_status
        order by orders desc
        """
    )


def delivery() -> dict[str, Any]:
    summary_rows = _query(
        """
        select
            count(*) filter (where delivered_on_time)      as on_time,
            count(*) filter (where delivered_on_time = false) as late,
            count(*) filter (where delivered_on_time is null) as pending,
            round(avg(delivery_days), 2) as avg_delivery_days,
            round(100.0 * count(*) filter (where delivered_on_time)
                  / nullif(count(*) filter (where delivered_on_time is not null), 0), 2)
                as on_time_rate
        from marts.fct_orders
        where order_status = 'delivered'
        """
    )
    buckets = _query(
        """
        select
            case
                when delivery_days <= 7  then '0-7 days'
                when delivery_days <= 14 then '8-14 days'
                when delivery_days <= 21 then '15-21 days'
                else '22+ days'
            end as bucket,
            count(*) as orders
        from marts.fct_orders
        where delivery_days is not null and order_status = 'delivered'
        group by bucket
        order by min(delivery_days)
        """
    )
    return {"summary": summary_rows[0] if summary_rows else {}, "buckets": buckets}
