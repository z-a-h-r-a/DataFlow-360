with items as (
    select * from {{ ref('stg_order_items') }}
),

orders as (
    select
        order_id,
        customer_id,
        order_status,
        order_purchase_at
    from {{ ref('stg_orders') }}
),

customers as (
    select customer_id, customer_key from {{ ref('dim_customers') }}
),

products as (
    select product_id, product_key, product_category_name from {{ ref('dim_products') }}
),

sellers as (
    select seller_id, seller_key from {{ ref('dim_sellers') }}
),

dates as (
    select date_day, date_key from {{ ref('dim_dates') }}
)

select
    i.order_id,
    i.order_item_id,
    c.customer_key,
    p.product_key,
    p.product_category_name,
    s.seller_key,
    d.date_key,
    o.order_status,
    o.order_purchase_at,
    i.price,
    i.freight_value,
    i.price + i.freight_value as item_total_value
from items as i
left join orders as o on i.order_id = o.order_id
left join customers as c on o.customer_id = c.customer_id
left join products as p on i.product_id = p.product_id
left join sellers as s on i.seller_id = s.seller_id
left join dates as d on cast(o.order_purchase_at as date) = d.date_day
