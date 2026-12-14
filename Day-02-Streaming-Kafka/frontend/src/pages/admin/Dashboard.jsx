import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, dateTime, money } from "../../api.js";

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/dashboard").then(setData).catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <div className="page-loading">Loading dashboard...</div>;

  const stats = [
    ["Revenue", money(data.total_revenue)],
    ["Orders", data.total_orders],
    ["Customers", data.total_customers],
    ["Products", data.total_products],
    ["Pending", data.pending_orders],
    ["Low stock", data.low_stock_products],
  ];

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="eyebrow">Commerce admin</p>
          <h1>Store overview</h1>
        </div>
        <div className="row-actions">
          <Link className="btn ghost" to="/admin/products">Manage products</Link>
          <Link className="btn ghost" to="/admin/orders">Manage orders</Link>
          <Link className="btn" to="/monitoring">Live pipeline</Link>
        </div>
      </div>

      <div className="grid stats">
        {stats.map(([label, value]) => (
          <div className="panel stat" key={label}>
            <span className="muted">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="split">
        <div className="panel">
          <h2>Orders by status</h2>
          {data.orders_by_status.length === 0 && <p className="muted">No orders yet.</p>}
          {data.orders_by_status.map((row) => (
            <div className="bar-row" key={row.status}>
              <span className={`status ${row.status.toLowerCase()}`}>{row.status}</span>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: `${Math.min(100, (row.count / Math.max(1, data.total_orders)) * 100)}%`,
                  }}
                />
              </div>
              <strong>{row.count}</strong>
            </div>
          ))}
        </div>

        <div className="panel">
          <h2>Recent orders</h2>
          {data.recent_orders.length === 0 ? (
            <p className="muted">No orders yet.</p>
          ) : (
            <table>
              <thead>
                <tr><th>Order</th><th>Customer</th><th>Status</th><th>Total</th><th>Placed</th></tr>
              </thead>
              <tbody>
                {data.recent_orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.order_number}</td>
                    <td>{order.customer_name}</td>
                    <td><span className={`status ${order.status.toLowerCase()}`}>{order.status}</span></td>
                    <td>{money(order.total_amount)}</td>
                    <td>{dateTime(order.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
