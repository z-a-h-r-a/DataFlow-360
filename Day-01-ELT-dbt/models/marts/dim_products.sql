with products as (
    select * from {{ ref('stg_products') }}
)

select
    row_number() over (order by product_id) as product_key,
    product_id,
    product_category_name,
    product_category_name_pt,
    product_weight_g,
    product_length_cm,
    product_height_cm,
    product_width_cm,
    product_length_cm * product_height_cm * product_width_cm as product_volume_cm3
from products
