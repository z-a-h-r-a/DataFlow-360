with bounds as (
    select
        cast(min(order_purchase_at) as date) as min_date,
        cast(max(order_purchase_at) as date) as max_date
    from {{ ref('stg_orders') }}
),

days as (
    select cast(day_value as date) as date_day
    from bounds,
        generate_series(
            cast(bounds.min_date as timestamp),
            cast(bounds.max_date as timestamp),
            interval 1 day
        ) as series(day_value)
)

select
    cast(strftime(date_day, '%Y%m%d') as integer) as date_key,
    date_day,
    extract(year from date_day) as year,
    extract(quarter from date_day) as quarter,
    extract(month from date_day) as month,
    strftime(date_day, '%B') as month_name,
    extract(day from date_day) as day_of_month,
    extract(dow from date_day) as day_of_week,
    strftime(date_day, '%A') as day_name,
    case when extract(dow from date_day) in (0, 6) then true else false end as is_weekend
from days
