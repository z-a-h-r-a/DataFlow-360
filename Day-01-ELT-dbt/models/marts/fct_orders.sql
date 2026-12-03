with orders as (
    select * from {{ ref('stg_orders') }}
),

items as (
    select
        order_id,
        count(*) as items_count,
        count(distinct product_id) as distinct_products,
        count(distinct seller_id) as distinct_sellers,
        sum(price) as total_price,
        sum(freight_value) as total_freight
    from {{ ref('stg_order_items') }}
    group by order_id
),

payments as (
    select
        order_id,
        sum(payment_value) as total_payment,
        max(payment_installments) as max_installments,
        string_agg(distinct payment_type, ', ') as payment_types
    from {{ ref('stg_payments') }}
    group by order_id
),

customers as (
    select customer_id, customer_key from {{ ref('dim_customers') }}
),

dates as (
    select date_day, date_key from {{ ref('dim_dates') }}
)

select
    o.order_id,
    c.customer_key,
    d.date_key,
    o.order_status,
    o.order_purchase_at,
    o.order_delivered_customer_at,
    o.order_estimated_delivery_at,
    coalesce(i.items_count, 0) as items_count,
    coalesce(i.distinct_products, 0) as distinct_products,
    coalesce(i.distinct_sellers, 0) as distinct_sellers,
    coalesce(i.total_price, 0) as total_price,
    coalesce(i.total_freight, 0) as total_freight,
    coalesce(p.total_payment, 0) as total_payment,
    p.max_installments,
    coalesce(p.payment_types, 'unknown') as payment_types,
    date_diff('day', o.order_purchase_at, o.order_delivered_customer_at) as delivery_days,
    date_diff('day', o.order_purchase_at, o.order_estimated_delivery_at) as estimated_delivery_days,
    case
        when o.order_delivered_customer_at is not null
            and o.order_estimated_delivery_at is not null
            then o.order_delivered_customer_at <= o.order_estimated_delivery_at
        else null
    end as delivered_on_time
from orders as o
left join items as i on o.order_id = i.order_id
left join payments as p on o.order_id = p.order_id
left join customers as c on o.customer_id = c.customer_id
left join dates as d on cast(o.order_purchase_at as date) = d.date_day
