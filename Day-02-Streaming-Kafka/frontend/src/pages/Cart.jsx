import { useState } from "react";
import { Link } from "react-router-dom";
import { money } from "../api.js";
import { useCart } from "../cart.jsx";
import {
  ArrowRightIcon,
  CartIcon,
  MinusIcon,
  PlusIcon,
  ShieldIcon,
  TrashIcon,
  TruckIcon,
} from "../icons.jsx";
import ProductImage from "../components/ProductImage.jsx";

export default function Cart() {
  const { cart, loading, updateItem, removeItem, clearCart } = useCart();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  async function setQuantity(item, quantity) {
    if (quantity < 1 || quantity > item.stock) return;
    setBusyId(item.id);
    setError("");
    try {
      await updateItem(item.id, quantity);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(item) {
    setBusyId(item.id);
    setError("");
    try {
      await removeItem(item.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleClear() {
    setError("");
    try {
      await clearCart();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="page-loading">Loading your cart...</div>;

  return (
    <section>
      <div className="page-intro">
        <div className="breadcrumbs">
          <Link to="/">Home</Link>
          <span>／</span>
          <span>Cart</span>
        </div>
        <div className="page-head catalog-head">
          <div>
            <p className="eyebrow">Your selection</p>
            <h1>Shopping cart</h1>
            <p className="muted">
              {cart.item_count > 0
                ? `${cart.item_count} item${cart.item_count === 1 ? "" : "s"} ready for checkout.`
                : "Your cart is waiting for something good."}
            </p>
          </div>
          {cart.items.length > 0 && (
            <button type="button" className="btn ghost btn-sm" onClick={handleClear}>
              Clear cart
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {cart.items.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon"><CartIcon size={28} /></span>
          <h2>Your cart is empty</h2>
          <p>Explore the collection and add a few considered pieces.</p>
          <Link className="btn" to="/products">
            Start shopping <ArrowRightIcon size={17} />
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="panel cart-list">
            <div className="cart-list-head">
              <span>Product</span>
              <span>Quantity</span>
              <span>Total</span>
            </div>
            {cart.items.map((item) => (
              <div className="cart-row" key={item.id}>
                <div className="cart-product">
                  <Link className="cart-thumb" to={`/products/${item.product_id}`}>
                    <ProductImage name={item.product_name} className="cart-thumb-image" />
                  </Link>
                  <div className="cart-product-info">
                    <Link to={`/products/${item.product_id}`}>{item.product_name}</Link>
                    <span>{item.category_name}</span>
                    <small>{money(item.unit_price)} each</small>
                    {!item.is_active && <small className="danger">Currently unavailable</small>}
                    <button
                      type="button"
                      className="link remove-link"
                      onClick={() => handleRemove(item)}
                      disabled={busyId === item.id}
                    >
                      <TrashIcon size={14} /> Remove
                    </button>
                  </div>
                </div>
                <div className="qty-control" aria-label={`Quantity for ${item.product_name}`}>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQuantity(item, item.quantity - 1)}
                    disabled={item.quantity <= 1 || busyId === item.id}
                    aria-label="Decrease quantity"
                  >
                    <MinusIcon size={15} />
                  </button>
                  <span>{item.quantity}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQuantity(item, item.quantity + 1)}
                    disabled={item.quantity >= item.stock || busyId === item.id}
                    aria-label="Increase quantity"
                  >
                    <PlusIcon size={15} />
                  </button>
                </div>
                <strong className="cart-line-total">{money(item.line_total)}</strong>
              </div>
            ))}
            <Link className="text-link cart-continue" to="/products">
              Continue shopping <ArrowRightIcon size={16} />
            </Link>
          </div>

          <aside className="panel cart-summary">
            <h2>Order summary</h2>
            <div className="summary-row">
              <span>Subtotal</span>
              <strong>{money(cart.subtotal)}</strong>
            </div>
            <div className="summary-row">
              <span>Shipping</span>
              <strong className="success-text">Free</strong>
            </div>
            <div className="summary-row muted-row">
              <span>Estimated tax</span>
              <span>Calculated at checkout</span>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <strong>{money(cart.total)}</strong>
            </div>
            <Link className="btn btn-lg full-width" to="/checkout">
              Proceed to checkout <ArrowRightIcon size={18} />
            </Link>
            <div className="summary-assurance">
              <span><ShieldIcon size={17} /> Secure checkout</span>
              <span><TruckIcon size={17} /> Free delivery</span>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
