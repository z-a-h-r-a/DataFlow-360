-- Q2: Top 10 product categories by revenue on delivered orders.
select
    product_category_name,
    count(distinct order_id) as orders,
    count(*) as units_sold,
    round(sum(item_total_value), 2) as revenue,
    round(avg(price), 2) as avg_item_price,
    round(sum(freight_value), 2) as freight_revenue
from {{ ref('fct_order_items') }}
where order_status = 'delivered'
group by product_category_name
order by revenue desc
limit 10
