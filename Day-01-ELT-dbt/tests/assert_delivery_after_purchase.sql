select *
from {{ ref('fct_orders') }}
where order_delivered_customer_at is not null
  and order_delivered_customer_at < order_purchase_at
