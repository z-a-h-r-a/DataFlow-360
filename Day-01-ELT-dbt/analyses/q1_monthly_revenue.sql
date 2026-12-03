-- Q1: Monthly revenue trend on delivered orders, with month-over-month growth.
with monthly as (
    select
        d.year,
        d.month,
        d.month_name,
        count(*) as orders,
        sum(o.total_payment) as revenue,
        round(avg(o.total_payment), 2) as avg_order_value
    from {{ ref('fct_orders') }} as o
    inner join {{ ref('dim_dates') }} as d
        on o.date_key = d.date_key
    where o.order_status = 'delivered'
    group by d.year, d.month, d.month_name
)

select
    year,
    month,
    month_name,
    orders,
    round(revenue, 2) as revenue,
    avg_order_value,
    round(
        100.0 * (revenue - lag(revenue) over (order by year, month))
        / nullif(lag(revenue) over (order by year, month), 0),
        2
    ) as mom_growth_pct
from monthly
order by year, month
