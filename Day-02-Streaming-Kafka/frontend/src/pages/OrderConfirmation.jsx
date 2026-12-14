import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, dateTime, money } from "../api.js";
import { ArrowRightIcon, CheckIcon, ChevronRightIcon, TruckIcon } from "../icons.jsx";
import OrderTimeline from "../components/OrderTimeline.jsx";
import ProductImage from "../components/ProductImage.jsx";
import { statusLabel } from "../orderStatus.js";

export default function OrderConfirmation() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api(`/api/orders/${id}`)
      .then((data) => {
        if (active) setOrder(data);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <div className="page-loading">Loading your order...</div>;
  if (error) return <div className="alert error">{error}</div>;
  if (!order) return <div className="empty-state">Order not found.</div>;

  return (
    <section>
      <div className="breadcrumbs">
        <Link to="/">Home</Link>
        <ChevronRightIcon size={14} />
        <Link to="/account">Account</Link>
        <ChevronRightIcon size={14} />
        <span>Order confirmation</span>
      </div>

      <div className="confirmation-hero">
        <span className="confirmation-icon"><CheckIcon size={30} /></span>
        <p className="eyebrow">Order confirmed</p>
        <h1>Thank you, {order.shipping_name.split(" ")[0]}.</h1>
        <p className="muted">
          Your order has been placed and is already moving through the live pipeline.
        </p>
        <div className="confirmation-reference">
          <span>Order number</span>
          <strong>{order.order_number}</strong>
        </div>
      </div>

      <div className="confirmation-layout">
        <div className="confirmation-main">
          <div className="panel confirmation-panel">
            <div className="panel-heading-row">
              <div>
                <h2>Order status</h2>
                <p className="muted">Placed {dateTime(order.created_at)}</p>
              </div>
              <span className={`status ${order.status.toLowerCase()}`}>
                {statusLabel(order.status)}
              </span>
            </div>
            <OrderTimeline status={order.status} />
            <div className="delivery-note">
              <TruckIcon size={19} />
              <div>
                <strong>Delivering to {order.shipping_name}</strong>
                <span>
                  {order.shipping_address}, {order.shipping_city}, {order.shipping_country}
                </span>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2>Items in this order</h2>
            <div className="confirmation-items">
              {order.items.map((item) => (
                <div className="confirmation-item" key={item.id}>
                  <ProductImage name={item.product_name} className="confirmation-thumb" />
                  <div>
                    <strong>{item.product_name}</strong>
                    <span>{item.category_name} · Qty {item.quantity}</span>
                  </div>
                  <strong>{money(item.line_total)}</strong>
                </div>
              ))}
            </div>
            <div className="summary-row">
              <span>Subtotal</span>
              <span>{money(order.subtotal)}</span>
            </div>
            <div className="summary-row">
              <span>Shipping</span>
              <span className="success-text">Free</span>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <strong>{money(order.total_amount)}</strong>
            </div>
          </div>
        </div>

        <aside className="panel confirmation-side">
          <h2>What happens next</h2>
          <p className="muted">
            You can follow every status change from your account. Order events are processed
            by Kafka and Spark in real time.
          </p>
          <Link className="btn full-width" to="/account">
            Track this order <ArrowRightIcon size={17} />
          </Link>
          <Link className="btn ghost full-width" to="/products">
            Continue shopping
          </Link>
          {order.notes && (
            <div className="order-note">
              <span>Delivery note</span>
              <p>{order.notes}</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
