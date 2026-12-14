# StreamPulse - Real-Time E-Commerce + Kafka + Spark

## 1. Overview

StreamPulse is Day 2 of the 30 Days / 30 Projects challenge: a Docker-only
e-commerce application whose order traffic flows through a transactional
outbox, Kafka, and Spark Structured Streaming. A single React SPA provides the
shop, admin console, and a data-engineering monitoring dashboard backed by real
PostgreSQL telemetry.

The pipeline is designed around **at-least-once delivery**. It does not claim
exactly-once semantics: duplicates are removed downstream with event-id
deduplication and a 30-second watermark, while events that arrive too late are
recorded separately.

**Limitations:** single-node KRaft Kafka, Spark `local[2]`, local Parquet output,
JWT access tokens without refresh tokens, and demo-grade security defaults. This
is a learning/reference implementation, not a production deployment.

## 2. Architecture

```text
Browser (React SPA)
        |
        v
FastAPI backend -------- PostgreSQL (orders, outbox_events, telemetry)
        |                              ^
        | transaction                  |
        v                              |
   outbox_events                       |
        |                              |
        v                              |
      Kafka  ------------------------> Spark Structured Streaming
  orders, order-status-events               |
        |                                   +--> PostgreSQL analytics tables
        +--> event-consumer                 +--> Parquet under ./outputs
                                            +--> Spark UI (:8082)
```

The backend writes business data and an outbox row in the same database
transaction. `outbox-worker` publishes pending rows to Kafka and marks them
`PUBLISHED`. Kafka messages are archived by Spark, validated, deduplicated, and
aggregated into tumbling and sliding windows. The monitoring API reads the
resulting telemetry directly from PostgreSQL.

```text
Day-02-Streaming-Kafka/
  backend/        FastAPI app, SQLAlchemy models, Alembic, pytest suite
  frontend/       Vite + React SPA, nginx production image
  streaming/      PySpark Structured Streaming job and Spark image
  producer/       REST traffic simulator for realistic load
  docs/           Architecture details
  outputs/        Parquet archive and window snapshots (runtime)
  docker-compose.yml
  .env.example
```

## 3. Features

- JWT authentication with customer and admin roles.
- Product catalog, categories, cart, checkout, order history, cancellation.
- Admin dashboard, product/category management, order status workflow, customers.
- Transactional outbox pattern; no event is published unless the database commit succeeds.
- Kafka topics `orders`, `order-status-events`, and `rejected-events`.
- Spark validation, deduplication, watermarking, late-event tracking, and rejection reasons.
- Tumbling windows: 1 minute. Sliding windows: 1 minute with 30-second slide.
- Event-type counts including `ORDER_CREATED`, `ORDER_CONFIRMED`,
  `ORDER_PROCESSING`, `ORDER_SHIPPED`, `ORDER_DELIVERED`, `ORDER_CANCELLED`.
- Real monitoring: Kafka consumer-group offsets, lag, Spark batch metrics, quality
  counters, recent events, and Parquet storage information.
- Single-page frontend with shop, admin, and monitoring route areas.
- Docker Compose startup with healthchecks and automatic migrations/seeding.

## 4. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, nginx |
| API | FastAPI 0.115, Pydantic 2, SQLAlchemy 2, Alembic |
| Auth | PyJWT, passlib, bcrypt |
| Database | PostgreSQL 16.4 |
| Messaging | Apache Kafka 3.8.0 (KRaft), confluent-kafka |
| Streaming | Apache Spark 3.5.3, PySpark, Kafka connector |
| Storage | PostgreSQL + Parquet |
| Runtime | Docker Compose |
| Tests | pytest, FastAPI TestClient, isolated SQLite database |

## 5. Quick Start

Prerequisites: Docker Desktop (or Docker Engine with Compose v2). Python on the
host is only needed to run the optional traffic simulator.

```powershell
cd Day-02-Streaming-Kafka
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

First startup can take several minutes while images build and Kafka/Spark start.
The backend applies Alembic migrations and seeds the demo catalog/admin on first
run.

Open:

- Shop: <http://localhost:8088>
- Admin: <http://localhost:8088/admin>
- Monitoring: <http://localhost:8088/monitoring>
- API docs: <http://localhost:8000/docs>
- Spark UI: <http://localhost:8082>
- Backend health: <http://localhost:8000/api/monitoring/health>

Smoke test:

```powershell
Invoke-RestMethod http://localhost:8000/api/monitoring/health
Invoke-RestMethod "http://localhost:8088/api/products?page_size=1"
```

Stop the stack without deleting data:

```powershell
docker compose down
```

Reset everything, including database, Kafka, media, and Spark checkpoints:

```powershell
docker compose down -v
```

## 6. Services and Ports

| Service | Purpose | Host port |
|---|---|---|
| `frontend` | nginx-served React SPA, proxies `/api` and `/media` | `8088` |
| `backend` | FastAPI API, migrations, demo seed | `8000` |
| `outbox-worker` | Publishes committed outbox rows to Kafka | none |
| `event-consumer` | Consumes Kafka events, updates monitoring/event cache | none |
| `postgres` | Application database and analytics telemetry | `5432` |
| `kafka` | Single-node KRaft broker | `29092` (host), `9092` (internal) |
| `spark` | Structured Streaming job + Spark UI | `8082` |
| `kafka-init` | One-shot topic creation | none |

Compose volumes persist PostgreSQL, Kafka, media, and Spark checkpoints. Parquet
files are bind-mounted from `./outputs`.

Port overrides live in `.env`: `BACKEND_PORT`, `FRONTEND_PORT`, `POSTGRES_PORT`,
and `SPARK_UI_PORT`. If `8081` is busy, keep `SPARK_UI_PORT=8082`.

## 7. Demo Accounts

Seeded on an empty database when `SEED_DEMO_DATA=true`:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@streampulse.io` | `Admin12345!` |
| Customer | `customer@streampulse.io` | `Customer12345!` |

Change these credentials and `JWT_SECRET` before using the stack outside a local
demo.

## 8. API Reference

All protected endpoints use `Authorization: Bearer <token>`. Interactive
documentation is available at `/docs`.

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Users | `GET /api/users/me`, `PUT /api/users/me` |
| Categories | `GET /api/categories`, `GET /api/categories/{id}`, `GET /api/categories/{id}/products` |
| Products | `GET /api/products`, `GET /api/products/{id}` |
| Cart | `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/{item_id}`, `DELETE /api/cart/items/{item_id}`, `DELETE /api/cart` |
| Orders | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}/cancel` |
| Admin | `/api/admin/dashboard`, `/api/admin/products`, `/api/admin/orders`, `/api/admin/orders/{id}/status`, `/api/admin/customers` |
| Analytics | `/api/analytics/business`, `/api/analytics/windows`, `/api/analytics/event-types` |
| Monitoring | `/api/monitoring/health`, `/overview`, `/kafka`, `/spark`, `/quality`, `/storage`, `/events`, `/rejections`, `/services`, `/counts` |

Order status workflow:

```text
PENDING -> CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED
    |           |             |
    +-----------+-------------+--> CANCELLED
```

Each successful admin status transition emits an outbox event such as
`ORDER_CONFIRMED`, `ORDER_PROCESSING`, `ORDER_SHIPPED`, `ORDER_DELIVERED`, or
`ORDER_CANCELLED`.

## 9. Event Contract and Streaming

Topics:

- `orders`: `ORDER_CREATED`.
- `order-status-events`: order lifecycle events.
- `rejected-events`: created by `kafka-init`; rejection details are also stored in
  PostgreSQL `rejected_events`.

Event envelope:

```json
{
  "event_id": "uuid",
  "event_type": "ORDER_CREATED",
  "order_id": 1,
  "order_number": "SP-20261204-ABCDEF",
  "customer_id": 1,
  "total_amount": 27.0,
  "category": "Beauty",
  "status": "PENDING",
  "currency": "USD",
  "item_count": 1,
  "event_time": "2026-12-04T13:00:00Z",
  "source": "streampulse-api",
  "schema_version": 1
}
```

Spark behavior:

- Reads both business topics with `startingOffsets=earliest`.
- Parses JSON with a strict schema and records rejection reasons:
  `invalid_json`, `missing_event_id`, `unknown_event_type`, and `invalid_amount`.
- Deduplicates by `event_id` using a 30-second watermark.
- Records events older than the watermark in `late_events`.
- Computes 1-minute tumbling and 1-minute/30-second sliding aggregates per category.
- Writes an immutable Parquet archive for accepted events.
- Uses `update` output mode for window aggregates so the dashboard reflects live
  windows without waiting for a window to close; PostgreSQL upserts make repeated
  updates idempotent. Window Parquet files contain update snapshots.
- Publishes query status and batch metrics to PostgreSQL for monitoring.

Runtime outputs:

- `./outputs/orders_events`
- `./outputs/tumbling_windows`
- `./outputs/sliding_windows`
- `./outputs/event_type_counts`

## 10. Monitoring and Verification

The SPA monitoring page polls real backend endpoints:

- Kafka: broker count, topic offsets, published/consumed counts, consumer-group
  lag, and consumer-group discovery for `streampulse-monitor`.
- Spark: five streaming queries, batch ids, processed input rows, batch metrics.
- Quality: processed, late, and rejected event counts with recent rejection reasons.
- Storage: Parquet output sizes and file counts.
- Services: database, Kafka, Spark, and API health.
- Events: recent Kafka/monitoring events.

Useful verification commands:

```powershell
docker compose ps
docker compose logs -f spark
docker compose exec postgres psql -U streampulse -d streampulse -c "SELECT query_name,status,last_batch_id FROM spark_query_status;"
docker compose exec postgres psql -U streampulse -d streampulse -c "SELECT window_type,category,order_count,total_revenue FROM streaming_window_agg ORDER BY window_type,category;"
docker compose exec postgres psql -U streampulse -d streampulse -c "SELECT event_type,event_count FROM streaming_event_type_counts;"
docker compose exec postgres psql -U streampulse -d streampulse -c "SELECT reason,count(*) FROM rejected_events GROUP BY reason;"
```

## 11. Testing, Traffic Simulation, and Troubleshooting

Backend tests use an isolated SQLite database and do not touch the running
PostgreSQL data:

```powershell
docker compose run --rm --no-deps --entrypoint pytest backend -q
```

Verified suite: **12 tests passed**, covering health, auth, catalog, RBAC, cart,
checkout/outbox creation, order lifecycle + status events, empty checkout, and
monitoring.

Frontend and image builds:

```powershell
docker compose build frontend spark backend
```

Generate realistic traffic through the public API:

```powershell
python producer/traffic_simulator.py --base-url http://localhost:8088 --customers 5 --orders 50 --interval 1.0
```

The simulator reports orders per second and creates customers, carts, checkouts,
and admin status transitions. Use `--orders 0` to run until stopped and
`--no-status` to skip lifecycle updates.

Benchmark baseline: 25 orders at `--interval 0` measured **6.79 orders/s** on
Windows Docker Desktop. This is an end-to-end HTTP rate including JWT auth,
database transactions, outbox writes, and admin status updates, not Kafka-only
producer throughput. Absolute numbers depend on host resources.

Troubleshooting:

- `ports are not available`: another process owns a host port. Change the matching
  `.env` value (`SPARK_UI_PORT`, `FRONTEND_PORT`, `BACKEND_PORT`, `POSTGRES_PORT`).
- Spark queries running but windows look stale: generate new traffic. The job now
  uses update mode, but a completely idle stream produces no new batches.
- Code changes to the streaming job are not reflected: rebuild/restart with
  `docker compose up -d --build spark`.
- Checkpoint format/output-mode changes: stop Spark, clear the checkpoint volume,
  and restart. This reprocesses Kafka from the earliest offset.
- Backend unhealthy after edits: inspect `docker compose logs backend`, and confirm
  migrations succeeded with `docker compose run --rm backend alembic current`.
- Frontend container healthcheck fails: nginx must bind and be probed via
  `http://127.0.0.1/`, not an IPv6 `localhost` resolution.
- Full reset: `docker compose down -v`, then `docker compose up -d --build`.
