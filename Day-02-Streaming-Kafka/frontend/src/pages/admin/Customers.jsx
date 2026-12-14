import { useEffect, useState } from "react";
import { api, dateTime, money } from "../../api.js";

export default function Customers() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/customers").then(setRows).catch((err) => setError(err.message));
  }, []);

  return (
    <section>
      <div className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1>Customers</h1>
        </div>
        <span className="muted">{rows.length} customer(s)</span>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="panel">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Orders</th><th>Total spent</th><th>Joined</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.full_name}</td>
                <td>{row.email}</td>
                <td>{row.order_count}</td>
                <td>{money(row.total_spent)}</td>
                <td>{dateTime(row.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted">No customers yet.</p>}
      </div>
    </section>
  );
}
