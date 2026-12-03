with source as (
    select * from {{ ref('raw_products') }}
),

translation as (
    select * from {{ ref('stg_category_translation') }}
)

select
    source.product_id,
    lower(trim(source.product_category_name)) as product_category_name_pt,
    coalesce(
        translation.product_category_name,
        lower(trim(source.product_category_name))
    ) as product_category_name,
    cast(source.product_name_length as integer) as product_name_length,
    cast(source.product_description_length as integer) as product_description_length,
    cast(source.product_photos_qty as integer) as product_photos_qty,
    cast(source.product_weight_g as integer) as product_weight_g,
    cast(source.product_length_cm as integer) as product_length_cm,
    cast(source.product_height_cm as integer) as product_height_cm,
    cast(source.product_width_cm as integer) as product_width_cm
from source
left join translation
    on lower(trim(source.product_category_name)) = translation.product_category_name_pt
