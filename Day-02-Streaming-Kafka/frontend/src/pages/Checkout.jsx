import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { money } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useCart } from "../cart.jsx";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  CreditCardIcon,
  ShieldIcon,
  TruckIcon,
} from "../icons.jsx";
import ProductImage from "../components/ProductImage.jsx";

const EMPTY_FORM = {
  shipping_name: "",
  shipping_address: "",
  shipping_city: "",
  shipping_country: "",
  notes: "",
};

export default function Checkout() {
  const { user } = useAuth();
  const { cart, loading, checkout } = useCart();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setForm((current) => ({
      ...current,
      shipping_name: current.shipping_name || user?.full_name || "",
    }));
  }, [user]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const order = await checkout({
        ...form,
        notes: form.notes.trim() || null,
      });
      navigate(`/order-confirmation/${order.id}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (loading) return <div className="page-loading">Preparing checkout...</div>;

  if (cart.items.length === 0) {
    return (
      <section>
        <div className="breadcrumbs">
          <Link to="/">Home</Link>
          <ChevronRightIcon size={14} />
          <span>Checkout</span>
        </div>
        <div className="empty-state">
          <span className="empty-icon"><CreditCardIcon size={28} /></span>
          <h2>Nothing to check out yet</h2>
          <p>Add a few pieces to your cart before continuing.</p>
          <Link className="btn" to="/products">
            Browse products <ArrowRightIcon size={17} />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="page-intro">
        <div className="breadcrumbs">
          <Link to="/">Home</Link>
          <ChevronRightIcon size={14} />
          <Link to="/cart">Cart</Link>
          <ChevronRightIcon size={14} />
          <span>Checkout</span>
        </div>
        <div className="page-head catalog-head">
          <div>
            <p className="eyebrow">Almost there</p>
            <h1>Checkout</h1>
            <p className="muted">Add your delivery details and confirm the order.</p>
          </div>
          <Link className="text-link" to="/cart">Back to cart</Link>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <form className="checkout-layout" onSubmit={submit}>
        <div className="checkout-main">
          <div className="panel checkout-section">
            <div className="section-number">01</div>
            <div className="checkout-section-body">
              <h2>Delivery details</h2>
              <p className="muted">Where should we send your order?</p>
              <div className="form-grid">
                <label className="field full">
                  <span>Full name</span>
                  <input
                    className="input"
                    required
                    autoComplete="name"
                    value={form.shipping_name}
                    onChange={(event) => update("shipping_name", event.target.value)}
                  />
                </label>
                <label className="field full">
                  <span>Street address</span>
                  <input
                    className="input"
                    required
                    autoComplete="street-address"
                    value={form.shipping_address}
                    onChange={(event) => update("shipping_address", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>City</span>
                  <input
                    className="input"
                    required
                    autoComplete="address-level2"
                    value={form.shipping_city}
                    onChange={(event) => update("shipping_city", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Country</span>
                  <input
                    className="input"
                    required
                    autoComplete="country-name"
                    value={form.shipping_country}
                    onChange={(event) => update("shipping_country", event.target.value)}
                  />
                </label>
                <label className="field full">
                  <span>Delivery notes <small>optional</small></span>
                  <textarea
                    className="input"
                    rows={3}
                    placeholder="Apartment number, delivery instructions..."
                    value={form.notes}
                    onChange={(event) => update("notes", event.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="panel checkout-section">
            <div className="section-number">02</div>
            <div className="checkout-section-body">
              <h2>Payment</h2>
              <p className="muted">
                This demo store confirms your order without charging a card.
              </p>
              <div className="payment-card">
                <span><CreditCardIcon size={20} /></span>
                <div>
                  <strong>Demo checkout</strong>
                  <small>No payment details required</small>
                </div>
                <CheckIcon size={18} className="success-text" />
              </div>
            </div>
          </div>

          <div className="checkout-assurances">
            <span><ShieldIcon size={18} /> Secure order processing</span>
            <span><TruckIcon size={18} /> Free delivery on every order</span>
          </div>
        </div>

        <aside className="panel order-summary">
          <h2>Your order</h2>
          <div className="summary-items">
            {cart.items.map((item) => (
              <div className="summary-item" key={item.id}>
                <ProductImage name={item.product_name} className="summary-thumb" />
                <div>
                  <strong>{item.product_name}</strong>
                  <span>Qty {item.quantity} · {money(item.unit_price)}</span>
                </div>
                <strong>{money(item.line_total)}</strong>
              </div>
            ))}
          </div>
          <div className="summary-row">
            <span>Subtotal</span>
            <strong>{money(cart.subtotal)}</strong>
          </div>
          <div className="summary-row">
            <span>Shipping</span>
            <strong className="success-text">Free</strong>
          </div>
          <div className="summary-total">
            <span>Total</span>
            <strong>{money(cart.total)}</strong>
          </div>
          <button className="btn btn-lg full-width" disabled={busy}>
            {busy ? "Placing order..." : `Place order · ${money(cart.total)}`}
            {!busy && <ArrowRightIcon size={18} />}
          </button>
          <p className="summary-small-print">
            By placing this order you agree to the demo store terms.
          </p>
        </aside>
      </form>
    </section>
  );
}
