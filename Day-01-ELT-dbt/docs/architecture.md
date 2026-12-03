# Architecture - Day 01 ELT

## 1. Layered data flow

```mermaid
flowchart LR
    subgraph RAW["raw (seeds)"]
        C[raw_customers]
        O[raw_orders]
        OI[raw_order_items]
        P[raw_payments]
        PR[raw_products]
        S[raw_sellers]
        T[raw_category_translation]
    end

    subgraph STG["staging (views)"]
        SC[stg_customers]
        SO[stg_orders]
        SOI[stg_order_items]
        SP[stg_payments]
        SPR[stg_products]
        SS[stg_sellers]
        ST[stg_category_translation]
    end

    subgraph MART["marts (tables)"]
        DC[dim_customers]
        DP[dim_products]
        DS[dim_sellers]
        DD[dim_dates]
        FO[fct_orders]
        FI[fct_order_items]
    end

    AN["analyses q1/q2/q3"]
    DOC["dbt docs + lineage"]

    C --> SC --> DC --> FO
    O --> SO --> FO
    OI --> SOI --> FI
    P --> SP --> FO
    PR --> SPR --> DP --> FI
    S --> SS --> DS --> FI
    SO --> DD
    SOI --> FI
    ST --> SPR
    FO --> AN
    FI --> AN
    FO --> DOC
    FI --> DOC
```

- **raw**: CSV seeds, loaded verbatim by `dbt seed` into the `raw` schema.
- **staging**: 1:1 views that cast types, normalise strings and enrich with the
  category translation. This is the only layer allowed to touch raw columns.
- **marts**: tested, materialised tables exposing a star schema to BI/analytics.
- **analyses**: three business queries (`analyses/q*.sql`), executed by
  `scripts/run_analyses.py` and exported to `outputs/`.

## 2. Star schema

```mermaid
erDiagram
    DIM_CUSTOMERS ||--o{ FCT_ORDERS : "places"
    DIM_DATES     ||--o{ FCT_ORDERS : "order_date"
    DIM_CUSTOMERS ||--o{ FCT_ORDER_ITEMS : "places"
    DIM_PRODUCTS  ||--o{ FCT_ORDER_ITEMS : "contains"
    DIM_SELLERS   ||--o{ FCT_ORDER_ITEMS : "sells"
    DIM_DATES     ||--o{ FCT_ORDER_ITEMS : "order_date"

    DIM_CUSTOMERS {
        bigint customer_key PK
        varchar customer_id
        varchar customer_unique_id
        varchar customer_city
        varchar customer_state
    }
    DIM_PRODUCTS {
        bigint product_key PK
        varchar product_id
        varchar product_category_name
        bigint product_volume_cm3
    }
    DIM_SELLERS {
        bigint seller_key PK
        varchar seller_id
        varchar seller_state
    }
    DIM_DATES {
        int date_key PK
        date date_day
        int year
        int month
    }
    FCT_ORDERS {
        varchar order_id PK
        bigint customer_key FK
        int date_key FK
        decimal total_payment
        decimal total_price
        int delivery_days
        boolean delivered_on_time
    }
    FCT_ORDER_ITEMS {
        varchar order_id PK
        int order_item_id PK
        bigint customer_key FK
        bigint product_key FK
        bigint seller_key FK
        int date_key FK
        decimal price
        decimal freight_value
    }
```

## 3. Why this design

- **Two fact tables at two grains.** `fct_orders` (order grain) answers
  revenue / payment / delivery questions; `fct_order_items` (order-line grain)
  answers product / seller / category questions. Keeping both avoids fan-out
  when aggregating payments against items.
- **Surrogate keys** (`*_key`) insulate facts from changes in natural keys and
  make the star schema explicit for BI tools.
- **Conformed `dim_dates`** enables consistent time slicing across facts.
- **Staging as views** keeps raw lineage transparent and cheap; marts are
  tables for query performance.
- **Payment vs. item reconciliation** is enforced by a singular test to guard
  against silent pipeline regressions.
