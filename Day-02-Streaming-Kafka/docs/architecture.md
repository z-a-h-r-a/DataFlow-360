# StreamPulse Architecture

## Goals

StreamPulse demonstrates an end-to-end event-driven e-commerce system with a
real streaming analytics layer. The important properties are:

- Business state and outbox rows commit atomically.
- Kafka publication is retried and monitored.
- Streaming validation, rejection, watermarking, deduplication, and window
  aggregation are observable from the same application.
- Delivery is **at-least-once**, not exactly-once.
- Every dashboard number is derived from PostgreSQL/Kafka/Spark telemetry.

## System Context

```text
+-------------------+        HTTPS/JSON         +------------------+
| React SPA         | ------------------------> | FastAPI backend  |
| shop/admin/monitor| <------------------------ | JWT + SQLAlchemy |
+-------------------+                           +---------+--------+
                                                          |
                                    +---------------------+---------------------+
                                    |                                           |
                                    v                                           v
                          +-------------------+                       +-------------------+
                          | PostgreSQL        |                       | Outbox worker     |
                          | app + telemetry   |                       | poll + publish    |
                          +---------+---------+                       +---------+---------+
                                    ^                                           |
                                    |                                           v
                                    |                                 +-------------------+
                                    |                                 | Kafka (KRaft)     |
                                    |                                 | orders            |
                                    |                                 | order-status-...  |
                                    |                                 +----+---------+----+
                                    |                                      |         |
                                    |                                      v         v
                                    |                           +----------+   +----------+
                                    |                           | consumer |   | Spark    |
                                    |                           | monitor  |   | streaming|
                                    |                           +----+-----+   +----+-----+
                                    |                                |              |
                                    +--------------------------------+--------------+
                                                       telemetry / analytics
```

## Services

| Service | Responsibility |
|---|---|
| `backend` | REST API, auth, catalog, cart, checkout, admin, analytics, monitoring, migrations, seed |
| `outbox-worker` | Polls `outbox_events`, publishes to Kafka, marks `PUBLISHED` or schedules retry |
| `event-consumer` | Dedicated consumer group `streampulse-monitor`; stores observed Kafka messages and heartbeat |
| `spark` | Validates events, archives Parquet, computes windows, writes analytics tables, heartbeats queries |
| `frontend` | Single React SPA, nginx reverse proxy for `/api` and `/media` |
| `postgres` | Source of truth plus outbox, Kafka observation, Spark/query telemetry, analytics |
| `kafka` | Single KRaft broker, topics `orders`, `order-status-events`, `rejected-events` |
| `kafka-init` | Creates topics once at startup |

## Checkout and Outbox Sequence

```text
Client          Backend                    PostgreSQL              Outbox worker        Kafka
  |               |                            |                       |                 |
  | POST /orders  |                            |                       |                 |
  |-------------->| BEGIN                      |                       |                 |
  |               | create order + items       |                       |                 |
  |               | insert outbox ORDER_CREATED|                       |                 |
  |               | COMMIT                     |                       |                 |
  |<-- 201 -------|                            |                       |                 |
  |               |                            |                       | poll pending    |
  |               |                            |<----------------------|                 |
  |               |                            |                       | produce key=id  |
  |               |                            |                       |---------------->|
  |               |                            |  status=PUBLISHED     |                 |
  |               |                            |<----------------------|                 |
```

The producer uses `enable.idempotence=true`, `acks=all`, retries, and bounded
in-flight requests. This prevents duplicates caused by producer retries within a
session, but a crash between Kafka acknowledgement and the outbox status commit
can still cause republication. Consumers must therefore deduplicate by
`event_id`.

Admin order status changes use the same transaction: update the order, append a
status-history row, and insert the corresponding outbox event. Allowed
transitions are defined in `backend/app/models/order.py`.

## Database Model

Core application tables:

- `users`
- `categories`
- `products`
- `carts`, `cart_items`
- `orders`, `order_items`, `order_status_history`
- `outbox_events`

Streaming and monitoring tables:

- `kafka_messages`: one row per observed Kafka topic/partition/offset.
- `processed_events`: deduplicated accepted event ids.
- `late_events`: events older than the watermark.
- `rejected_events`: invalid JSON, missing ids, unknown event types, invalid amounts.
- `streaming_window_agg`: tumbling/sliding aggregates per window and category.
- `streaming_event_type_counts`: event counts by type.
- `spark_query_status`: query status, batch id, last update.
- `spark_batch_metrics`: rows processed per query per batch.
- `service_heartbeats`: worker/consumer liveness.
- `monitoring_events`: human-readable pipeline activity log.

The quality endpoint reports `invalid_events` as
`min(total_received, max(observed malformed envelopes, Spark rejections))` so
overlapping rejection reasons are not double-counted and the value never exceeds
the received count. `late_events` is a subset of valid processed events that
arrived after the watermark and were excluded from windows.

Alembic owns schema creation. The backend container runs `alembic upgrade head`
when `RUN_MIGRATIONS=1`; workers do not run migrations.

## Kafka Topics

| Topic | Producer | Payload |
|---|---|---|
| `orders` | backend outbox | `ORDER_CREATED` |
| `order-status-events` | backend outbox | `ORDER_CONFIRMED`, `ORDER_PROCESSING`, `ORDER_SHIPPED`, `ORDER_DELIVERED`, `ORDER_CANCELLED` |
| `rejected-events` | reserved | created for downstream consumers; rejection details are written to PostgreSQL |

Messages are keyed by `event_id`, serialized as compact JSON, and carry
`schema_version=1`. Partition count is defined by `kafka-init`; with a single
broker and small volume, ordering is mostly per partition rather than a strict
global order.

## Spark Pipeline

Sources:

- `orders`
- `order-status-events`
- `startingOffsets=earliest`
- JSON values parsed with the explicit `EVENT_SCHEMA`.

Stages:

1. Parse the Kafka envelope and the JSON object.
2. Mark invalid JSON with a Python UDF (`json.loads` returning an object).
3. Validate required fields, known event type, and positive `total_amount`.
4. Split valid and invalid records.
5. Deduplicate valid records by `event_id` using a 30-second event-time watermark.
6. Archive accepted events as Parquet and into `processed_events`.
7. Track events older than the watermark in `late_events`.
8. Compute 1-minute tumbling aggregates.
9. Compute 1-minute/30-second sliding aggregates.
10. Count events by type.
11. Upsert window aggregates and event-type counts into PostgreSQL.
12. Write query status and per-batch metrics every batch.

Output modes:

- Archive and rejection queries: `append`.
- Window aggregates and event-type counts: `update`, so the dashboard reflects
  live windows and does not wait for a window to close. The PostgreSQL writers
  use upserts keyed by window/type. Parquet output for these queries contains
  update snapshots.

Checkpointing:

- One checkpoint directory per query under `/app/checkpoints`.
- Spark commit log and offsets are preserved across restarts.
- Changing output mode or stateful operator shape may require clearing checkpoints
  in development, which reprocesses Kafka from the earliest offset.

Telemetry:

- `spark_query_status` is updated for every query.
- `spark_batch_metrics` records `num_input_rows` per query per batch.
- The monitoring API sums these metrics instead of storing a separate counter.

## Delivery and Data Quality Semantics

- Guarantee: at-least-once. A message can be observed more than once.
- Deduplication: accepted events are unique by `event_id` within the watermark
  horizon. Older duplicates already persisted are ignored by primary-key/unique
  constraints.
- Late data: events older than `max(event_time) - 30 seconds` are recorded in
  `late_events` and excluded from windows.
- Invalid data: recorded in `rejected_events` with one of the four reasons.
- Window results are not exactly-once: an update-mode window row can be emitted
  multiple times as the aggregate changes; PostgreSQL upserts make the final
  table state deterministic for the latest window values.

## Monitoring and Backpressure

Monitoring requests are database reads only; the API does not query Kafka or
Spark synchronously except for the Kafka offset lookup. The Spark UI is exposed
separately. The monitoring consumer persists each observed message by
`(topic, partition, offset)` with `ON CONFLICT DO NOTHING`, making re-consumption
idempotent.

At higher throughput the next steps would be:

- Partition Kafka topics and scale consumers.
- Replace the single Spark driver with a cluster and checkpoint storage in S3/HDFS.
- Add a schema registry and Avro/Protobuf.
- Use a dedicated analytics store or lakehouse table format.
- Add dead-letter topic routing and replay tooling.
- Add authentication/authorization to monitoring analytics endpoints if exposed.

## Security Notes

- Passwords are hashed with bcrypt through passlib.
- JWTs use HS256 and a configurable secret; the default demo secret must be
  changed for any shared environment.
- CORS origins are restricted through `.env`.
- Demo credentials are seeded only when the database is empty.
- The API serves uploaded media from a mounted directory; validate file types
  and size limits before adapting this for production.
