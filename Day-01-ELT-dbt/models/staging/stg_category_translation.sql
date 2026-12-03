with source as (
    select * from {{ ref('raw_category_translation') }}
)

select
    lower(trim(product_category_name)) as product_category_name_pt,
    lower(trim(product_category_name_english)) as product_category_name
from source
