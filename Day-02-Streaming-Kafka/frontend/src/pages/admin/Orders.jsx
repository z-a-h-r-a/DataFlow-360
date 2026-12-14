import { useEffect, useState } from "react";
import { api, dateTime, money } from "../../api.js";

const transitions = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      setOrders(await api("/api/admin/orders"));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggle(order) {
    if (expanded === order.id) {
      setExpanded(null);
      return;
    }
    try {
      const detail = await api(`/api/admin/orders/${order.id}`);
      setOrders((rows) => rows.map((row) => (row.id === order.id ? detail : row)));
      setExpanded(order.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function setStatus(order, status) {
    try {
      await api(`/api/admin/orders/${order.id}/status`, {
        method: "PATCH",
        body: { status },
      });
      setExpanded(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1>Orders</h1>
        </div>
        <button className="btn ghost" onClick={load}>Refresh</button>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="stack">
        {orders.map((order) => (
          <article className="panel" key={order.id}>
            <div className="order-head" onClick={() => toggle(order)}>
              <div>
                <strong>{order.order_number}</strong>
                <small className="muted">{order.customer_name} · {order.customer_email}</small>
              </div>
              <span className={`status ${order.status.toLowerCase()}`}>{order.status}</span>
              <strong>{money(order.total_amount)}</strong>
              <span className="muted">{dateTime(order.created_at)}</span>
              <span className="muted">{expanded === order.id ? "▲" : "▼"}</span>
            </div>
            {expanded === order.id && (
              <div className="order-detail">
                <table>
                  <thead><tr><th>Product</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
                  <tbody>
                    {(order.items || []).map((item) => (
                      <tr key={item.id}>
                        <td>{item.product_name}</td>
                        <td>{item.quantity}</td>
                        <td>{money(item.unit_price)}</td>
                        <td>{money(item.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="muted">
                  Ship to {order.shipping_name}, {order.shipping_address}, {order.shipping_city}, {order.shipping_country}
                </p>
                <div className="row-actions">
                  {(transitions[order.status] || []).map((status) => (
                    <button
                      key={status}
                      className={`btn ${status === "CANCELLED" ? "danger" : ""}`}
                      onClick={() => setStatus(order, status)}
                    >
                      Mark {status.toLowerCase()}
                    </button>
                  ))}
                  {(transitions[order.status] || []).length === 0 && (
                    <span className="muted">No further transitions.</span>
                  )}
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
