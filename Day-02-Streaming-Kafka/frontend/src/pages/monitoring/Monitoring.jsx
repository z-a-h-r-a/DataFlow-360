import { useCallback, useEffect, useState } from "react";
import { api, dateTime, money } from "../../api.js";

function StatusDot({ status }) {
  const ok = ["RUNNING", "ACTIVE", "STOPPED"].includes(status);
  const bad = ["ERROR", "STALE", "MISSING"].includes(status);
  return <span className={`dot ${ok ? "ok" : bad ? "bad" : "idle"}`} title={status} />;
}

export default function Monitoring() {
  const [overview, setOverview] = useState(null);
  const [quality, setQuality] = useState(null);
  const [events, setEvents] = useState([]);
  const [services, setServices] = useState([]);
  const [business, setBusiness] = useState(null);
  const [tumbling, setTumbling] = useState(null);
  const [sliding, setSliding] = useState(null);
  const [types, setTypes] = useState(null);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    try {
      const [ov, q, ev, sv, biz, tum, sli, ty] = await Promise.all([
        api("/api/monitoring/overview"),
        api("/api/monitoring/quality"),
        api("/api/monitoring/events?limit=20"),
        api("/api/monitoring/services"),
        api("/api/analytics/business"),
        api("/api/analytics/windows?window_type=tumbling&limit=30"),
        api("/api/analytics/windows?window_type=sliding&limit=30"),
        api("/api/analytics/event-types"),
      ]);
      setOverview(ov);
      setQuality(q);
      setEvents(ev);
      setServices(sv);
      setBusiness(biz);
      setTumbling(tum);
      setSliding(sli);
      setTypes(ty);
      setUpdatedAt(new Date());
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  if (error && !overview) return <div className="alert error">{error}</div>;
  if (!overview) return <div className="page-loading">Connecting to pipeline...</div>;

  const kafka = overview.kafka;
  const spark = overview.spark;
  const storage = overview.storage;

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="eyebrow">Live operations</p>
          <h1>Pipeline monitoring</h1>
          <p className="muted">Auto-refreshing every 5s · last update {updatedAt?.toLocaleTimeString()}</p>
        </div>
        <button className="btn ghost" onClick={load}>Refresh now</button>
      </div>
      {error && <div className="alert error">{error}</div>}

      <div className="grid components">
        {overview.components.map((c) => (
          <div className="panel component" key={c.key}>
            <div className="component-head">
              <StatusDot status={c.status} />
              <strong>{c.label}</strong>
            </div>
            <span className={`status ${c.status.toLowerCase()}`}>{c.status}</span>
            <small className="muted">{c.detail}</small>
          </div>
        ))}
      </div>

      {business && (
        <div className="grid stats">
          <div className="panel stat"><span className="muted">Revenue</span><strong>{money(business.total_revenue)}</strong></div>
          <div className="panel stat"><span className="muted">Orders</span><strong>{business.total_orders}</strong></div>
          <div className="panel stat"><span className="muted">Avg order value</span><strong>{money(business.avg_order_value)}</strong></div>
          <div className="panel stat"><span className="muted">Orders / min</span><strong>{business.orders_per_minute}</strong></div>
          <div className="panel stat"><span className="muted">Revenue / min</span><strong>{money(business.revenue_per_minute)}</strong></div>
        </div>
      )}

      <div className="split">
        <div className="panel">
          <h2>Kafka</h2>
          <div className="kv">
            <span>Brokers</span><strong>{kafka.broker_count}</strong>
            <span>Published</span><strong>{kafka.messages_published}</strong>
            <span>Consumed</span><strong>{kafka.messages_consumed}</strong>
            <span>Consumer lag</span><strong className={kafka.consumer_lag > 0 ? "danger" : ""}>{kafka.consumer_lag}</strong>
            <span>Group</span><strong>{kafka.consumer_group} {kafka.consumer_group_found ? "✓" : "✗"}</strong>
          </div>
          <table>
            <thead><tr><th>Topic</th><th>Partitions</th><th>Messages</th></tr></thead>
            <tbody>
              {kafka.topics.map((t) => (
                <tr key={t.name}>
                  <td>{t.name}</td>
                  <td>{t.partitions}</td>
                  <td>{t.messages}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <h2>Spark Structured Streaming</h2>
          <div className="kv">
            <span>Status</span><strong>{spark.status}</strong>
            <span>Queries</span><strong>{spark.query_count}</strong>
            <span>Input rows</span><strong>{spark.total_input_rows}</strong>
            <span>Processed rows</span><strong>{spark.total_processed_rows}</strong>
            <span>Parquet files</span><strong>{storage.parquet_files}</strong>
          </div>
          {spark.queries.length > 0 ? (
            <table>
              <thead><tr><th>Query</th><th>Status</th><th>Batch</th><th>Rate</th></tr></thead>
              <tbody>
                {spark.queries.map((q) => (
                  <tr key={q.query_name}>
                    <td>{q.query_name}</td>
                    <td>{q.status}</td>
                    <td>{q.last_batch_id ?? "-"}</td>
                    <td>{q.processing_rate ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">Spark job not running yet. Start the streaming service to populate windows and Parquet output.</p>
          )}
        </div>
      </div>

      <div className="split">
        <div className="panel">
          <h2>Data quality</h2>
          {quality && (
            <>
              <div className="kv">
                <span>Received</span><strong>{quality.total_events_received}</strong>
                <span>Valid</span><strong>{quality.valid_events}</strong>
                <span>Invalid</span><strong className={quality.invalid_events ? "danger" : ""}>{quality.invalid_events}</strong>
                <span>Duplicates</span><strong>{quality.duplicate_event_ids}</strong>
                <span>Late events</span><strong>{quality.late_arriving_events}</strong>
                <span>Processed</span><strong>{quality.processed_events}</strong>
                <span>Validity rate</span><strong>{quality.validity_rate}%</strong>
              </div>
              <div className="chips">
                {(quality.rejection_reasons || []).map((r) => (
                  <span className="chip" key={r.reason}>{r.reason}: {r.count}</span>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="panel">
          <h2>Tumbling windows (1m)</h2>
          {tumbling && tumbling.totals.length > 0 ? (
            <table>
              <thead><tr><th>Window start</th><th>Orders</th><th>Revenue</th><th>Avg</th></tr></thead>
              <tbody>
                {tumbling.totals.slice(-8).reverse().map((w) => (
                  <tr key={w.window_start}>
                    <td>{dateTime(w.window_start)}</td>
                    <td>{w.orders}</td>
                    <td>{money(w.revenue)}</td>
                    <td>{money(w.avg_order_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted">No tumbling windows yet.</p>}
          <h3>Sliding windows (1m / 30s)</h3>
          {sliding && sliding.totals.length > 0 ? (
            <div className="chips">
              {sliding.totals.slice(-10).reverse().map((w) => (
                <span className="chip" key={w.window_start}>{new Date(w.window_start).toLocaleTimeString()} · {w.orders} orders · {money(w.revenue)}</span>
              ))}
            </div>
          ) : <p className="muted">No sliding windows yet.</p>}
        </div>
      </div>

      <div className="split">
        <div className="panel">
          <h2>Event type counts</h2>
          {types && types.by_type.length > 0 ? (
            <div className="chips">
              {types.by_type.map((t) => (
                <span className="chip" key={t.event_type}>{t.event_type}: {t.count}</span>
              ))}
            </div>
          ) : <p className="muted">No event counts yet.</p>}
        </div>
        <div className="panel">
          <h2>Service heartbeats</h2>
          <table>
            <thead><tr><th>Service</th><th>Status</th><th>Detail</th><th>Age</th></tr></thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td>
                  <td>{s.status}</td>
                  <td className="muted">{s.detail || "-"}</td>
                  <td>{s.age_seconds != null ? `${s.age_seconds}s` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {services.length === 0 && <p className="muted">No heartbeats recorded.</p>}
        </div>
      </div>

      <div className="panel">
        <h2>Latest Kafka messages</h2>
        <table>
          <thead><tr><th>Topic</th><th>Partition</th><th>Offset</th><th>Type</th><th>Event ID</th><th>Valid</th><th>Consumed</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td>{e.topic}</td>
                <td>{e.partition}</td>
                <td>{e.offset}</td>
                <td>{e.event_type || "-"}</td>
                <td className="mono">{e.event_id || "-"}</td>
                <td>{e.is_valid_json && e.has_required_fields ? "yes" : <span className="danger">no</span>}</td>
                <td>{dateTime(e.consumed_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
