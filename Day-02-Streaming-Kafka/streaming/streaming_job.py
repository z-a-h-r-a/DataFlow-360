"""StreamPulse Spark Structured Streaming job.

Reads business events from Kafka, validates them, removes duplicates with a
watermark, writes an immutable Parquet archive, computes tumbling (1 minute)
and sliding (1 minute / 30 seconds) window aggregates, tracks event-type
counts, records rejected + late events, and publishes real query telemetry back
to PostgreSQL for the monitoring dashboard.
"""

import json
import logging
import os
import signal
import sys
import threading
import time
from datetime import datetime, timezone

import psycopg2
from psycopg2.extras import Json, execute_values
from pyspark.sql import SparkSession
from pyspark.sql import functions as F
from pyspark.sql.types import (
    BooleanType,
    DoubleType,
    IntegerType,
    LongType,
    StringType,
    StructField,
    StructType,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
log = logging.getLogger("streampulse.spark")

KAFKA = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "kafka:9092")
ORDERS_TOPIC = os.environ.get("KAFKA_TOPIC_ORDERS", "orders")
STATUS_TOPIC = os.environ.get("KAFKA_TOPIC_ORDER_STATUS", "order-status-events")
TOPICS = "%s,%s" % (ORDERS_TOPIC, STATUS_TOPIC)
OUTPUT_DIR = os.environ.get("SPARK_WAREHOUSE_DIR", "/app/outputs")
CHECKPOINT_DIR = os.environ.get("SPARK_CHECKPOINT_DIR", "/app/checkpoints")
WATERMARK = os.environ.get("SPARK_WATERMARK", "30 seconds")
DATABASE_DSN = os.environ.get(
    "DATABASE_URL", "postgresql+psycopg://streampulse:streampulse@postgres:5432/streampulse"
).replace("postgresql+psycopg://", "postgresql://")

KNOWN_TYPES = {
    "ORDER_CREATED",
    "ORDER_CONFIRMED",
    "ORDER_PROCESSING",
    "ORDER_SHIPPED",
    "ORDER_DELIVERED",
    "ORDER_CANCELLED",
}

stop_event = threading.Event()

EVENT_SCHEMA = StructType(
    [
        StructField("event_id", StringType()),
        StructField("event_type", StringType()),
        StructField("order_id", LongType()),
        StructField("order_number", StringType()),
        StructField("customer_id", LongType()),
        StructField("total_amount", DoubleType()),
        StructField("category", StringType()),
        StructField("status", StringType()),
        StructField("currency", StringType()),
        StructField("item_count", IntegerType()),
        StructField("event_time", StringType()),
        StructField("source", StringType()),
        StructField("schema_version", IntegerType()),
    ]
)


@F.udf(BooleanType())
def is_json_object(value):
    if not value:
        return False
    try:
        return isinstance(json.loads(value), dict)
    except Exception:  # noqa: BLE001
        return False


def utcnow():
    return datetime.now(timezone.utc)


def db_connect():
    return psycopg2.connect(DATABASE_DSN, connect_timeout=10)


def heartbeat(status, detail):
    try:
        conn = db_connect()
        try:
            cur = conn.cursor()
            cur.execute(
                """
                INSERT INTO service_heartbeats (name, status, detail, updated_at)
                VALUES ('spark', %s, %s, %s)
                ON CONFLICT (name) DO UPDATE SET
                    status = EXCLUDED.status,
                    detail = EXCLUDED.detail,
                    updated_at = EXCLUDED.updated_at
                """,
                (status, detail, utcnow()),
            )
            conn.commit()
        finally:
            conn.close()
    except Exception as exc:  # noqa: BLE001
        log.warning("heartbeat failed: %s", exc)


def record_batch(query_name, batch_id, input_rows, state="RUNNING", error=None):
    try:
        conn = db_connect()
        try:
            cur = conn.cursor()
            cur.execute(
                """
                INSERT INTO spark_batch_metrics
                    (query_name, batch_id, app_id, batch_time, num_input_rows,
                     num_processed_rows, processing_rate, batch_duration_ms, state, error, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    query_name,
                    batch_id,
                    os.environ.get("SPARK_APP_ID"),
                    utcnow(),
                    input_rows,
                    input_rows,
                    0.0,
                    0,
                    state,
                    error,
                    utcnow(),
                ),
            )
            conn.commit()
        finally:
            conn.close()
    except Exception as exc:  # noqa: BLE001
        log.warning("record_batch failed: %s", exc)


def write_parquet(batch_df, name):
    if batch_df.rdd.isEmpty():
        return 0
    path = os.path.join(OUTPUT_DIR, name)
    batch_df.write.mode("append").parquet(path)
    return batch_df.count()


def rejection_reason(row):
    if row["is_valid_json"] is False:
        return "invalid_json"
    if not row["event_id"]:
        return "missing_event_id"
    if row["event_type"] not in KNOWN_TYPES:
        return "unknown_event_type"
    if row["order_id"] is None or row["customer_id"] is None:
        return "missing_fields"
    if row["total_amount"] is None or row["total_amount"] <= 0:
        return "invalid_amount"
    if row["event_time"] is None:
        return "invalid_timestamp"
    return "missing_fields"


def archive_batch(batch_df, batch_id):
    if batch_df.rdd.isEmpty():
        record_batch("orders_archive", batch_id, 0)
        return
    write_parquet(batch_df.select(
        "event_id", "event_type", "order_id", "order_number", "customer_id",
        "total_amount", "category", "status", "currency", "item_count",
        "event_time", "source", "schema_version", "topic", "partition", "offset",
    ), "orders_events")

    rows = batch_df.collect()
    record_batch("orders_archive", batch_id, len(rows))
    now = utcnow()
    max_event_time = max((r["event_time"] for r in rows if r["event_time"]), default=None)
    watermark_ts = max_event_time.timestamp() - 30 if max_event_time else None

    processed = []
    late = []
    for row in rows:
        processed.append((row["event_id"], "spark", now))
        if watermark_ts is not None and row["event_time"].timestamp() < watermark_ts:
            late.append(
                (
                    row["event_id"],
                    row["event_type"],
                    row["event_time"],
                    round(watermark_ts - row["event_time"].timestamp(), 2),
                    now,
                )
            )

    conn = db_connect()
    try:
        cur = conn.cursor()
        if processed:
            execute_values(
                cur,
                "INSERT INTO processed_events (event_id, source, processed_at) VALUES %s "
                "ON CONFLICT (event_id) DO NOTHING",
                processed,
            )
        if late:
            execute_values(
                cur,
                "INSERT INTO late_events (event_id, event_type, event_time, lateness_seconds, detected_at) "
                "VALUES %s",
                late,
            )
        conn.commit()
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        log.exception("archive_batch failed: %s", exc)
    finally:
        conn.close()


def rejected_batch(batch_df, batch_id):
    if batch_df.rdd.isEmpty():
        record_batch("rejected_events", batch_id, 0)
        return
    rows = batch_df.collect()
    record_batch("rejected_events", batch_id, len(rows))
    now = utcnow()
    values = []
    for row in rows:
        payload_obj = None
        if row["payload"]:
            try:
                payload_obj = json.loads(row["payload"])
            except Exception:  # noqa: BLE001
                payload_obj = None
        values.append(
            (
                row["event_id"],
                row["event_type"],
                row["topic"],
                rejection_reason(row),
                Json(payload_obj) if payload_obj is not None else None,
                now,
            )
        )
    conn = db_connect()
    try:
        cur = conn.cursor()
        execute_values(
            cur,
            "INSERT INTO rejected_events (event_id, event_type, topic, reason, payload, rejected_at) "
            "VALUES %s",
            values,
        )
        conn.commit()
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        log.exception("rejected_batch failed: %s", exc)
    finally:
        conn.close()


def window_batch(batch_df, batch_id, window_type):
    if batch_df.rdd.isEmpty():
        record_batch("%s_windows" % window_type, batch_id, 0)
        return
    write_parquet(batch_df, "%s_windows" % window_type)
    rows = batch_df.collect()
    record_batch("%s_windows" % window_type, batch_id, len(rows))
    values = []
    for row in rows:
        window = row["window"]
        if window is None:
            continue
        values.append(
            (
                window_type,
                window["start"],
                window["end"],
                row["category"] or "uncategorized",
                int(row["order_count"] or 0),
                round(float(row["total_revenue"] or 0), 2),
                round(float(row["avg_order_amount"] or 0), 2),
                utcnow(),
            )
        )
    if not values:
        return
    conn = db_connect()
    try:
        cur = conn.cursor()
        execute_values(
            cur,
            """
            INSERT INTO streaming_window_agg
                (window_type, window_start, window_end, category, order_count,
                 total_revenue, avg_order_amount, updated_at)
            VALUES %s
            ON CONFLICT (window_type, window_start, window_end, category)
            DO UPDATE SET
                order_count = EXCLUDED.order_count,
                total_revenue = EXCLUDED.total_revenue,
                avg_order_amount = EXCLUDED.avg_order_amount,
                updated_at = EXCLUDED.updated_at
            """,
            values,
        )
        conn.commit()
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        log.exception("window_batch failed: %s", exc)
    finally:
        conn.close()


def event_type_batch(batch_df, batch_id):
    if batch_df.rdd.isEmpty():
        record_batch("event_type_counts", batch_id, 0)
        return
    write_parquet(batch_df, "event_type_counts")
    rows = batch_df.collect()
    record_batch("event_type_counts", batch_id, len(rows))
    values = []
    for row in rows:
        window = row["window"]
        if window is None:
            continue
        values.append(
            (
                window["start"],
                window["end"],
                row["event_type"],
                int(row["event_count"] or 0),
                utcnow(),
            )
        )
    if not values:
        return
    conn = db_connect()
    try:
        cur = conn.cursor()
        execute_values(
            cur,
            """
            INSERT INTO streaming_event_type_counts
                (window_start, window_end, event_type, event_count, updated_at)
            VALUES %s
            ON CONFLICT (window_start, window_end, event_type)
            DO UPDATE SET event_count = EXCLUDED.event_count, updated_at = EXCLUDED.updated_at
            """,
            values,
        )
        conn.commit()
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        log.exception("event_type_batch failed: %s", exc)
    finally:
        conn.close()


def aggregate_windows(df, window_type, duration, slide=None):
    def window_expr():
        if slide:
            return F.window("event_time", duration, slide)
        return F.window("event_time", duration)

    enriched = df.withColumn(
        "category", F.coalesce(F.col("category"), F.lit("uncategorized"))
    )
    per_category = enriched.groupBy(window_expr().alias("window"), "category").agg(
        F.count("*").alias("order_count"),
        F.sum("total_amount").alias("total_revenue"),
        F.avg("total_amount").alias("avg_order_amount"),
    )
    overall = enriched.groupBy(window_expr().alias("window")).agg(
        F.count("*").alias("order_count"),
        F.sum("total_amount").alias("total_revenue"),
        F.avg("total_amount").alias("avg_order_amount"),
    ).withColumn("category", F.lit("all"))
    return per_category.unionByName(overall)


def update_query_status(cur, query_name, status, app_id, progress, error=None):
    if progress:
        batch_id = int(progress.get("batchId", 0))
        input_rows = int(progress.get("numInputRows", 0))
        processed_rows = input_rows
        rate = float(progress.get("processedRowsPerSecond", 0.0))
        duration_ms = float(sum((progress.get("durationMs") or {}).values()))
        batch_time = utcnow()
    else:
        batch_id, input_rows, processed_rows, rate, duration_ms, batch_time = 0, 0, 0, 0.0, 0.0, None

    cur.execute(
        """
        INSERT INTO spark_query_status
            (query_name, status, app_id, last_batch_id, last_batch_time, input_rows,
             processed_rows, processing_rate, avg_batch_duration_ms, error, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (query_name) DO UPDATE SET
            status = EXCLUDED.status,
            app_id = EXCLUDED.app_id,
            last_batch_id = EXCLUDED.last_batch_id,
            last_batch_time = EXCLUDED.last_batch_time,
            input_rows = EXCLUDED.input_rows,
            processed_rows = EXCLUDED.processed_rows,
            processing_rate = EXCLUDED.processing_rate,
            avg_batch_duration_ms = EXCLUDED.avg_batch_duration_ms,
            error = EXCLUDED.error,
            updated_at = EXCLUDED.updated_at
        """,
        (
            query_name,
            status,
            app_id,
            batch_id,
            batch_time,
            input_rows,
            processed_rows,
            rate,
            duration_ms,
            error,
            utcnow(),
        ),
    )
    return batch_id, input_rows, processed_rows, rate, duration_ms, batch_time


def monitor_loop(queries, app_id):
    while not stop_event.is_set():
        try:
            conn = db_connect()
            try:
                cur = conn.cursor()
                for query in queries:
                    name = query.name
                    progress = query.lastProgress
                    error = None
                    status = "RUNNING"
                    if query.exception():
                        status = "ERROR"
                        error = str(query.exception())[:1000]
                    update_query_status(cur, name, status, app_id, progress, error)
                conn.commit()
            finally:
                conn.close()
            heartbeat("RUNNING", "%d active queries" % len(queries))
        except Exception as exc:  # noqa: BLE001
            log.warning("monitor loop error: %s", exc)
        stop_event.wait(10)


def build_spark():
    spark = (
        SparkSession.builder.appName("streampulse-streaming")
        .config("spark.sql.shuffle.partitions", "4")
        .config("spark.sql.streaming.stateStore.stateSchemaCheck", "false")
        .config("spark.ui.port", os.environ.get("SPARK_UI_PORT", "4040"))
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("WARN")
    return spark


def main():
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_args: stop_event.set())

    spark = build_spark()
    app_id = spark.sparkContext.applicationId
    os.environ["SPARK_APP_ID"] = app_id
    log.info("Starting StreamPulse Spark job app=%s topics=%s", app_id, TOPICS)

    raw = (
        spark.readStream.format("kafka")
        .option("kafka.bootstrap.servers", KAFKA)
        .option("subscribe", TOPICS)
        .option("startingOffsets", "earliest")
        .option("failOnDataLoss", "false")
        .load()
    )

    value_col = F.col("value").cast("string")
    payload = F.from_json(value_col, EVENT_SCHEMA)
    parsed = (
        raw.select(
            payload.alias("d"),
            value_col.alias("raw_value"),
            F.col("topic"),
            F.col("partition"),
            F.col("offset"),
            F.col("timestamp").alias("kafka_time"),
        )
        .select(
            "d.*",
            "topic",
            "partition",
            "offset",
            "kafka_time",
            is_json_object("raw_value").alias("is_valid_json"),
            F.col("raw_value").alias("payload"),
        )
        .withColumn("event_time", F.to_timestamp("event_time"))
    )

    is_valid = (
        F.col("is_valid_json")
        & F.col("event_id").isNotNull()
        & (F.length("event_id") > 0)
        & F.col("event_type").isin(*sorted(KNOWN_TYPES))
        & F.col("order_id").isNotNull()
        & F.col("customer_id").isNotNull()
        & F.col("total_amount").isNotNull()
        & (F.col("total_amount") > 0)
        & F.col("event_time").isNotNull()
    )
    valid = parsed.filter(is_valid)
    invalid = parsed.filter(~is_valid)
    deduped = valid.withWatermark("event_time", WATERMARK).dropDuplicates(["event_id"])
    orders = deduped.filter(F.col("event_type") == "ORDER_CREATED")

    queries = []

    queries.append(
        deduped.writeStream.foreachBatch(archive_batch)
        .outputMode("append")
        .option("checkpointLocation", os.path.join(CHECKPOINT_DIR, "orders_archive"))
        .queryName("orders_archive")
        .start()
    )
    queries.append(
        invalid.writeStream.foreachBatch(rejected_batch)
        .outputMode("append")
        .option("checkpointLocation", os.path.join(CHECKPOINT_DIR, "rejected_events"))
        .queryName("rejected_events")
        .start()
    )

    tumbling = aggregate_windows(orders, "tumbling", "1 minute")
    queries.append(
        tumbling.writeStream.foreachBatch(
            lambda df, batch_id: window_batch(df, batch_id, "tumbling")
        )
        .outputMode("update")
        .option("checkpointLocation", os.path.join(CHECKPOINT_DIR, "tumbling_windows"))
        .queryName("tumbling_windows")
        .start()
    )

    sliding = aggregate_windows(orders, "sliding", "1 minute", "30 seconds")
    queries.append(
        sliding.writeStream.foreachBatch(
            lambda df, batch_id: window_batch(df, batch_id, "sliding")
        )
        .outputMode("update")
        .option("checkpointLocation", os.path.join(CHECKPOINT_DIR, "sliding_windows"))
        .queryName("sliding_windows")
        .start()
    )

    type_counts = deduped.groupBy(
        F.window("event_time", "1 minute").alias("window"), "event_type"
    ).agg(F.count("*").alias("event_count"))
    queries.append(
        type_counts.writeStream.foreachBatch(event_type_batch)
        .outputMode("update")
        .option("checkpointLocation", os.path.join(CHECKPOINT_DIR, "event_type_counts"))
        .queryName("event_type_counts")
        .start()
    )

    heartbeat("RUNNING", "%d active queries" % len(queries))
    monitor = threading.Thread(target=monitor_loop, args=(queries, app_id), daemon=True)
    monitor.start()

    try:
        while not stop_event.is_set():
            time.sleep(2)
    finally:
        log.info("Stopping Spark queries...")
        for query in queries:
            try:
                query.stop()
            except Exception:  # noqa: BLE001
                pass
        try:
            conn = db_connect()
            try:
                cur = conn.cursor()
                cur.execute(
                    "UPDATE spark_query_status SET status = 'STOPPED', updated_at = %s",
                    (utcnow(),),
                )
                conn.commit()
            finally:
                conn.close()
        except Exception:  # noqa: BLE001
            pass
        heartbeat("STOPPED", "shutdown")
        spark.stop()


if __name__ == "__main__":
    main()
