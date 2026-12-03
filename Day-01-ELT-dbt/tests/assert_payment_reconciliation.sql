with reconciled as (
    select
        order_id,
        total_price,
        total_freight,
        total_payment,
        abs(total_payment - (total_price + total_freight)) as gap
    from {{ ref('fct_orders') }}
    where total_payment > 0
)

select *
from reconciled
where gap > 0.05
