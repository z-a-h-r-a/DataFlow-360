import { useEffect, useState } from "react";
import { api, money } from "../../api.js";

const blank = {
  name: "",
  description: "",
  price: "0",
  stock: "0",
  category_id: "",
  image_url: "",
  is_active: true,
};

export default function Products() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [list, cats] = await Promise.all([
        api("/api/admin/products"),
        api("/api/categories"),
      ]);
      setProducts(list);
      setCategories(cats);
      if (!form.category_id && cats.length) {
        setForm((f) => ({ ...f, category_id: String(cats[0].id) }));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function edit(product) {
    setEditing(product.id);
    setForm({
      name: product.name,
      description: product.description || "",
      price: String(product.price),
      stock: String(product.stock),
      category_id: String(product.category_id),
      image_url: product.image_url || "",
      is_active: product.is_active,
    });
  }

  function reset() {
    setEditing(null);
    setForm({ ...blank, category_id: categories[0] ? String(categories[0].id) : "" });
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const body = {
      name: form.name,
      description: form.description,
      price: form.price,
      stock: Number(form.stock),
      category_id: Number(form.category_id),
      image_url: form.image_url || null,
      is_active: form.is_active,
    };
    try {
      if (editing) {
        await api(`/api/admin/products/${editing}`, { method: "PUT", body });
      } else {
        await api("/api/admin/products", { method: "POST", body });
      }
      reset();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(product) {
    try {
      await api(`/api/admin/products/${product.id}/status?is_active=${!product.is_active}`, {
        method: "PATCH",
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(product) {
    if (!window.confirm(`Delete ${product.name}?`)) return;
    try {
      await api(`/api/admin/products/${product.id}`, { method: "DELETE" });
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
          <h1>Products</h1>
        </div>
        <span className="muted">{products.length} total</span>
      </div>
      {error && <div className="alert error">{error}</div>}

      <div className="split">
        <form className="panel" onSubmit={submit}>
          <h2>{editing ? "Edit product" : "New product"}</h2>
          <label>Name<input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Description<textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <div className="form-row">
            <label>Price<input className="input" type="number" min="0.01" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
            <label>Stock<input className="input" type="number" min="0" required value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></label>
          </div>
          <label>
            Category
            <select className="input" required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Image URL<input className="input" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} /></label>
          <label className="check">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Active in storefront
          </label>
          <div className="row-actions">
            <button className="btn" disabled={busy}>{editing ? "Save changes" : "Create product"}</button>
            {editing && <button type="button" className="btn ghost" onClick={reset}>Cancel</button>}
          </div>
        </form>

        <div className="panel">
          <h2>Catalog</h2>
          <table>
            <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>State</th><th /></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{p.category?.name}</td>
                  <td>{money(p.price)}</td>
                  <td className={p.stock < 5 ? "danger" : ""}>{p.stock}</td>
                  <td><span className={`status ${p.is_active ? "active" : "inactive"}`}>{p.is_active ? "ACTIVE" : "HIDDEN"}</span></td>
                  <td className="row-actions">
                    <button className="link" onClick={() => edit(p)}>Edit</button>
                    <button className="link" onClick={() => toggle(p)}>{p.is_active ? "Hide" : "Show"}</button>
                    <button className="link danger" onClick={() => remove(p)}>Delete</button>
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
