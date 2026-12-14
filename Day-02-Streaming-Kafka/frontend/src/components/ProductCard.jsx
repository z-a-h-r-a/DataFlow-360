import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { money } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useCart } from "../cart.jsx";
import { ArrowRightIcon, CartIcon, CheckIcon } from "../icons.jsx";
import ProductImage from "./ProductImage.jsx";

export default function ProductCard({ product, featured = false }) {
  const { user } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!added) return undefined;
    const timer = window.setTimeout(() => setAdded(false), 1800);
    return () => window.clearTimeout(timer);
  }, [added]);

  const stockLabel =
    product.stock <= 0
      ? "Sold out"
      : product.stock <= 5
        ? `Only ${product.stock} left`
        : "In stock";
  const stockClass =
    product.stock <= 0 ? "out-stock" : product.stock <= 5 ? "low-stock" : "in-stock";

  async function handleAdd(event) {
    event.preventDefault();
    if (!user) {
      navigate("/login", { state: { from: `/products/${product.id}` } });
      return;
    }
    setBusy(true);
    setError("");
    try {
      await addItem(product.id, 1);
      setAdded(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`product-card ${featured ? "featured" : ""}`}>
      <Link className="product-media" to={`/products/${product.id}`} aria-label={product.name}>
        <ProductImage product={product} className="product-card-image" />
        <span className="pill image-pill">{product.category?.name || "Uncategorized"}</span>
      </Link>
      <div className="product-body">
        <div className="product-title-row">
          <h3>
            <Link to={`/products/${product.id}`}>{product.name}</Link>
          </h3>
          <strong className="product-price">{money(product.price)}</strong>
        </div>
        <p className="product-description">{product.description}</p>
        <div className="product-foot">
          <span className={`stock ${stockClass}`}>{stockLabel}</span>
          <button
            className={`add-button ${added ? "added" : ""}`}
            type="button"
            disabled={busy || product.stock <= 0}
            onClick={handleAdd}
            aria-label={`Add ${product.name} to cart`}
          >
            {added ? <CheckIcon size={18} /> : <CartIcon size={18} />}
            <span>{added ? "Added" : product.stock <= 0 ? "Sold out" : "Add"}</span>
          </button>
        </div>
        {error && <p className="product-error">{error}</p>}
        <Link className="product-detail-link" to={`/products/${product.id}`}>
          View details <ArrowRightIcon size={14} />
        </Link>
      </div>
    </article>
  );
}
