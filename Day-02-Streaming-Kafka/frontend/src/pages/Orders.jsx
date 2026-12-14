import { useEffect, useState } from "react";
import { api, dateTime, money } from "../api.js";

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    try {
      setOrders(await api("/api/orders"));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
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
      const detail = await api(`/api/orders/${order.id}`);
      setOrders((rows) => rows.map((row) => (row.id === order.id ? detail : row)));
      setExpanded(order.id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function cancel(order) {
    try {
      await api(`/api/orders/${order.id}/cancel`, { method: "POST" });
      setExpanded(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="page-loading">Loading orders...</div>;

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="eyebrow">Account</p>
          <h1>My orders</h1>
        </div>
        <button className="btn ghost" onClick={load}>Refresh</button>
      </div>
      {error && <div className="alert error">{error}</div>}
      {orders.length === 0 ? (
        <div className="empty">No orders yet.</div>
      ) : (
        <div className="stack">
          {orders.map((order) => (
            <article className="panel" key={order.id}>
              <div className="order-head" onClick={() => toggle(order)}>
                <div>
                  <strong>{order.order_number}</strong>
                  <small className="muted">{dateTime(order.created_at)}</small>
                </div>
                <span className={`status ${order.status.toLowerCase()}`}>{order.status}</span>
                <strong>{money(order.total_amount)}</strong>
                <span className="muted">{order.item_count} item(s)</span>
                <span className="muted">{expanded === order.id ? "▲" : "▼"}</span>
              </div>
              {expanded === order.id && (
                <div className="order-detail">
                  <table>
                    <thead>
                      <tr><th>Product</th><th>Category</th><th>Qty</th><th>Unit</th><th>Total</th></tr>
                    </thead>
                    <tbody>
                      {(order.items || []).map((item) => (
                        <tr key={item.id}>
                          <td>{item.product_name}</td>
                          <td>{item.category_name}</td>
                          <td>{item.quantity}</td>
                          <td>{money(item.unit_price)}</td>
                          <td>{money(item.line_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="muted">
                    Ship to {order.shipping_name}, {order.shipping_address}, {order.shipping_city},{" "}
                    {order.shipping_country}
                  </p>
                  {order.status === "PENDING" && (
                    <button className="btn danger" onClick={() => cancel(order)}>Cancel order</button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
