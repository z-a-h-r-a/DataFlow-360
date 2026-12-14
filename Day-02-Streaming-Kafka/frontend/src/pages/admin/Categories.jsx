import { useEffect, useState } from "react";
import { api } from "../../api.js";

export default function Categories() {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setRows(await api("/api/categories"));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/categories", {
        method: "POST",
        body: { name, description: description || null },
      });
      setName("");
      setDescription("");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(category) {
    if (!window.confirm(`Delete ${category.name}?`)) return;
    try {
      await api(`/api/categories/${category.id}`, { method: "DELETE" });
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
          <h1>Categories</h1>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="split">
        <form className="panel" onSubmit={submit}>
          <h2>New category</h2>
          <label>Name<input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>Description<textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <button className="btn" disabled={busy}>Create category</button>
        </form>
        <div className="panel">
          <h2>All categories</h2>
          <table>
            <thead><tr><th>Name</th><th>Slug</th><th>Products</th><th /></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td className="muted">{row.slug}</td>
                  <td>{row.product_count}</td>
                  <td>
                    <button
                      className="link danger"
                      disabled={row.product_count > 0}
                      title={row.product_count > 0 ? "Reassign products first" : "Delete"}
                      onClick={() => remove(row)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
