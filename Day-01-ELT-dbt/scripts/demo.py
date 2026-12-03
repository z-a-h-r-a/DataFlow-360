"""Console demo of the Day 01 ELT warehouse.

Prints a compact, presentation-friendly dashboard: layer sizes, KPIs,
top categories and the RFM segmentation. Read-only, safe to run repeatedly.

Usage:
    python scripts/demo.py
"""

from __future__ import annotations

from pathlib import Path

import duckdb

PROJECT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = PROJECT_DIR / "outputs" / "day01.duckdb"


def title(text: str) -> None:
    print(f"\n{text}")
    print("=" * len(text))


def table(columns: list[str], rows: list[tuple]) -> None:
    widths = [len(c) for c in columns]
    for row in rows:
        for i, value in enumerate(row):
            widths[i] = max(widths[i], len(str(value)))
    header = "  ".join(c.ljust(widths[i]) for i, c in enumerate(columns))
    print(header)
    print("  ".join("-" * w for w in widths))
    for row in rows:
        print("  ".join(str(v).ljust(widths[i]) for i, v in enumerate(row)))


def main() -> None:
    if not DB_PATH.exists():
        raise SystemExit(
            f"Database not found at {DB_PATH}.\nRun `./run.ps1 build` first."
        )

    con = duckdb.connect(str(DB_PATH), read_only=True)

    print("Day 01 - Modern ELT with dbt & DuckDB")
    print("Warehouse:", DB_PATH)

    title("Layer sizes")
    rows = [
        (name, con.execute(f"select count(*) from {relation}").fetchone()[0])
        for name, relation in [
            ("dim_customers", "marts.dim_customers"),
            ("dim_products", "marts.dim_products"),
            ("dim_sellers", "marts.dim_sellers"),
            ("dim_dates", "marts.dim_dates"),
            ("fct_orders", "marts.fct_orders"),
            ("fct_order_items", "marts.fct_order_items"),
        ]
    ]
    table(["model", "rows"], rows)

    title("Business KPIs (delivered orders)")
    kpis = con.execute(
        """
        select
            count(*)                    as delivered_orders,
            round(sum(total_payment), 2) as revenue,
            round(avg(total_payment), 2) as avg_order_value,
            round(100.0 * avg(case when delivered_on_time then 1.0 else 0.0 end), 2)
                                        as on_time_rate_pct,
            round(avg(delivery_days), 2) as avg_delivery_days
        from marts.fct_orders
        where order_status = 'delivered'
        """
    ).fetchone()
    table(
        ["delivered_orders", "revenue", "avg_order_value",
         "on_time_rate_pct", "avg_delivery_days"],
        [kpis],
    )

    title("Top 5 categories by revenue (delivered)")
    top = con.execute(
        """
        select product_category_name,
               count(*)                              as units,
               round(sum(item_total_value), 2)       as revenue
        from marts.fct_order_items
        where order_status = 'delivered'
        group by product_category_name
        order by revenue desc
        limit 5
        """
    ).fetchall()
    table(["category", "units", "revenue"], top)

    title("RFM segments (delivered)")
    rfm = con.execute(
        """
        with ref as (
            select max(order_purchase_at) as d
            from marts.fct_orders where order_status = 'delivered'
        ),
        co as (
            select customer_key, max(order_purchase_at) as last_at,
                   count(*) as freq, sum(total_payment) as mon
            from marts.fct_orders where order_status = 'delivered'
            group by customer_key
        ),
        scored as (
            select *,
                date_diff('day', last_at, ref.d) as recency,
                ntile(4) over (order by last_at asc) as r,
                ntile(4) over (order by freq asc) as f
            from co cross join ref
        )
        select
            case
                when r = 4 and f >= 3 then 'Champions'
                when r >= 3 and f >= 2 then 'Loyal'
                when r <= 2 and f >= 3 then 'At Risk'
                when r = 1 then 'Lost'
                else 'Occasional'
            end as segment,
            count(*) as customers,
            round(sum(mon), 2) as revenue
        from scored
        group by segment
        order by revenue desc
        """
    ).fetchall()
    table(["segment", "customers", "revenue"], rfm)

    con.close()
    print("\nTip: `dbt docs serve --profiles-dir profiles` shows the lineage DAG.")


if __name__ == "__main__":
    main()
