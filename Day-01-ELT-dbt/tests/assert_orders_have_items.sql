select *
from {{ ref('fct_orders') }}
where items_count = 0
