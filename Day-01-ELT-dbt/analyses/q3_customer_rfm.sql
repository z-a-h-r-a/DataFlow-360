-- Q3: RFM segmentation of customers on delivered orders.
with reference as (
    select max(order_purchase_at) as reference_date
    from {{ ref('fct_orders') }}
    where order_status = 'delivered'
),

customer_orders as (
    select
        o.customer_key,
        max(o.order_purchase_at) as last_order_at,
        count(*) as frequency,
        sum(o.total_payment) as monetary
    from {{ ref('fct_orders') }} as o
    where o.order_status = 'delivered'
    group by o.customer_key
),

scored as (
    select
        customer_key,
        frequency,
        monetary,
        date_diff('day', last_order_at, reference.reference_date) as recency_days,
        ntile(4) over (order by last_order_at asc) as r_score,
        ntile(4) over (order by frequency asc) as f_score,
        ntile(4) over (order by monetary asc) as m_score
    from customer_orders
    cross join reference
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
    round(avg(frequency), 2) as avg_frequency,
    round(avg(monetary), 2) as avg_monetary,
    round(sum(monetary), 2) as total_revenue
from scored
group by segment
order by total_revenue desc
