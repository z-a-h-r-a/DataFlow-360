# Design decisions & trade-offs - Day 01

| # | Decision | Alternatives considered | Rationale | Trade-off |
|---|----------|-------------------------|-----------|-----------|
| 1 | DuckDB as warehouse | PostgreSQL, BigQuery | Zero-infrastructure, single file, fast columnar OLAP; ideal for a daily, reproducible project | Not a multi-user server; requires swapping adapter for production |
| 2 | CSV seeds for the raw layer | External API / Kaggle download | Fully offline and deterministic (seed = 42), CI-friendly | Synthetic data, not real market signal |
| 3 | Olist-like schema | Custom random schema | Matches a well-known public dataset, easy to swap for the real one | Some fields simplified |
| 4 | L layered staging (views) | Direct source-to-mart | Clear contract, single place for casting/cleaning | A few extra models |
| 5 | Two fact tables (order & order-line) | Single wide fact | Correct aggregation at each grain, no fan-out | Slight duplication of order attributes |
| 6 | Surrogate integer keys | Natural keys in facts | BI-friendly, decoupled from source keys | Requires joins to dimensions |
| 7 | Custom `generate_schema_name` macro | Default `target_custom` prefix | Clean `raw` / `staging` / `marts` schemas | Non-default dbt behaviour to document |
| 8 | Singular business tests | Only generic tests | Catches reconciliation and temporal anomalies | More SQL to maintain |
| 9 | Materialise marts as tables | Views / incremental | Fast dashboard queries at this scale | Rebuild cost (negligible here) |
| 10 | Payments aggregated per order | Payment-line fact | Keeps `fct_orders` at order grain | Loses payment-method granularity in the fact |

## Validation strategy

1. **Generic tests**: uniqueness, not-null, accepted values, referential
   integrity (`relationships`), numeric bounds, composite uniqueness.
2. **Singular tests**: non-negative amounts, payment/item reconciliation,
   delivery-after-purchase, every order has items.
3. **Determinism**: a fixed random seed plus a pinned environment guarantee
   the same numbers on every machine.
