import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, dateTime, money } from "../api.js";
import { useAuth } from "../auth.jsx";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LogOutIcon,
  PackageIcon,
  RefreshIcon,
} from "../icons.jsx";
import OrderTimeline from "../components/OrderTimeline.jsx";
import ProductImage from "../components/ProductImage.jsx";
import { canCancel, statusLabel } from "../orderStatus.js";

export default function Account() {
  const { user, logout } = useAuth();
  const [orders, setOrders] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingId, setLoadingId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setOrders(await api("/api/orders"));
      setExpanded(null);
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
    if (order.items) {
      setExpanded(order.id);
      return;
    }
    setLoadingId(order.id);
    setError("");
    try {
      const detail = await api(`/api/orders/${order.id}`);
      setOrders((rows) => rows.map((row) => (row.id === order.id ? detail : row)));
      setExpanded(order.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingId(null);
    }
  }

  async function cancel(order) {
    if (!window.confirm(`Cancel order ${order.order_number}?`)) return;
    setBusyId(order.id);
    setError("");
    try {
      await api(`/api/orders/${order.id}/cancel`, { method: "POST" });
      setExpanded(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const initials = (user?.full_name || "Account")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      })
    : "—";

  return (
    <section>
      <div className="page-intro">
        <div className="breadcrumbs">
          <Link to="/">Home</Link>
          <ChevronRightIcon size={14} />
          <span>Account</span>
        </div>
        <div className="page-head catalog-head">
          <div>
            <p className="eyebrow">Your account</p>
            <h1>Welcome back, {user?.full_name?.split(" ")[0] || "there"}.</h1>
            <p className="muted">Manage your profile and follow every order as it moves.</p>
          </div>
          <button type="button" className="btn ghost btn-sm" onClick={load} disabled={loading}>
            <RefreshIcon size={16} /> Refresh orders
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="account-layout">
        <aside className="panel profile-card">
          <span className="profile-avatar">{initials}</span>
          <h2>{user?.full_name}</h2>
          <span className="profile-email">{user?.email}</span>
          <span className="pill accent profile-role">{user?.role === "ADMIN" ? "Administrator" : "Customer"}</span>
          <div className="profile-details">
            <div>
              <span>Member since</span>
              <strong>{memberSince}</strong>
            </div>
            <div>
              <span>Orders placed</span>
              <strong>{orders.length}</strong>
            </div>
          </div>
          <Link className="btn ghost full-width" to="/products">
            Continue shopping
          </Link>
          <button type="button" className="link profile-signout" onClick={logout}>
            <LogOutIcon size={16} /> Sign out
          </button>
        </aside>

        <div className="account-orders">
          <div className="section-head compact-head">
            <div>
              <p className="eyebrow">Order history</p>
              <h2>Your orders</h2>
            </div>
            <span className="result-count">{orders.length} total</span>
          </div>

          {loading ? (
            <div className="page-loading">Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><PackageIcon size={28} /></span>
              <h2>No orders yet</h2>
              <p>Your future orders and their live tracking will appear here.</p>
              <Link className="btn" to="/products">
                Explore the collection <ArrowRightIcon size={17} />
              </Link>
            </div>
          ) : (
            <div className="order-list">
              {orders.map((order) => {
                const isOpen = expanded === order.id;
                return (
                  <article className="panel order-card" key={order.id}>
                    <button
                      type="button"
                      className="order-card-head"
                      onClick={() => toggle(order)}
                      aria-expanded={isOpen}
                    >
                      <div className="order-card-id">
                        <strong>{order.order_number}</strong>
                        <span>{dateTime(order.created_at)}</span>
                      </div>
                      <span className={`status ${order.status.toLowerCase()}`}>
                        {statusLabel(order.status)}
                      </span>
                      <span className="order-card-count">
                        {order.item_count} item{order.item_count === 1 ? "" : "s"}
                      </span>
                      <strong className="order-card-total">{money(order.total_amount)}</strong>
                      <span className={`order-chevron ${isOpen ? "open" : ""}`}>
                        {loadingId === order.id ? "…" : <ChevronDownIcon size={18} />}
                      </span>
                    </button>

                    {isOpen && order.items && (
                      <div className="order-card-body">
                        <div className="order-tracking">
                          <h3>Tracking</h3>
                          <OrderTimeline status={order.status} />
                        </div>

                        <div className="order-items">
                          {order.items.map((item) => (
                            <div className="order-item" key={item.id}>
                              <ProductImage name={item.product_name} className="order-item-thumb" />
                              <div>
                                <strong>{item.product_name}</strong>
                                <span>{item.category_name} · Qty {item.quantity} · {money(item.unit_price)}</span>
                              </div>
                              <strong>{money(item.line_total)}</strong>
                            </div>
                          ))}
                        </div>

                        <div className="order-card-meta">
                          <div>
                            <span>Delivering to</span>
                            <strong>{order.shipping_name}</strong>
                            <p>
                              {order.shipping_address}, {order.shipping_city},{" "}
                              {order.shipping_country}
                            </p>
                          </div>
                          <div>
                            <span>Order total</span>
                            <strong>{money(order.total_amount)}</strong>
                            <p>Free delivery included</p>
                          </div>
                          {order.notes && (
                            <div>
                              <span>Delivery note</span>
                              <p>{order.notes}</p>
                            </div>
                          )}
                        </div>

                        <div className="order-actions">
                          <Link className="text-link" to={`/order-confirmation/${order.id}`}>
                            View confirmation <ArrowRightIcon size={16} />
                          </Link>
                          {canCancel(order.status) && (
                            <button
                              type="button"
                              className="btn ghost btn-sm danger-outline"
                              onClick={() => cancel(order)}
                              disabled={busyId === order.id}
                            >
                              {busyId === order.id ? "Cancelling..." : "Cancel order"}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
