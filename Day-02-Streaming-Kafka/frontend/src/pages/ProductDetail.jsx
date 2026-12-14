import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, money } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useCart } from "../cart.jsx";
import {
  ArrowRightIcon,
  CartIcon,
  CheckIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
  ShieldIcon,
  TruckIcon,
} from "../icons.jsx";
import ProductCard from "../components/ProductCard.jsx";
import ProductImage from "../components/ProductImage.jsx";

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setQuantity(1);
    setNotice("");
    async function load() {
      try {
        const loaded = await api(`/api/products/${id}`);
        if (!active) return;
        setProduct(loaded);
        const params = new URLSearchParams({ page_size: "5", sort: "name" });
        if (loaded.category?.id) params.set("category_id", String(loaded.category.id));
        const catalog = await api(`/api/products?${params.toString()}`);
        if (!active) return;
        setRelated(catalog.items.filter((item) => item.id !== loaded.id).slice(0, 4));
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleAdd() {
    if (!user) {
      navigate("/login", { state: { from: `/products/${id}` } });
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await addItem(product.id, quantity);
      setNotice(`${quantity} × ${product.name} added to your cart.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page-loading">Loading product...</div>;
  if (error && !product) return <div className="alert error">{error}</div>;
  if (!product) return <div className="empty-state">Product not found.</div>;

  const stockLabel =
    product.stock <= 0
      ? "Sold out"
      : product.stock <= 5
        ? `Only ${product.stock} left in stock`
        : "In stock and ready to ship";
  const stockClass =
    product.stock <= 0 ? "out-stock" : product.stock <= 5 ? "low-stock" : "in-stock";
  const sku = `SP-${String(product.id).padStart(4, "0")}`;

  return (
    <section>
      <div className="breadcrumbs">
        <Link to="/">Home</Link>
        <ChevronRightIcon size={14} />
        <Link to="/products">Products</Link>
        {product.category && (
          <>
            <ChevronRightIcon size={14} />
            <Link to={`/products?category=${product.category.id}`}>
              {product.category.name}
            </Link>
          </>
        )}
        <ChevronRightIcon size={14} />
        <span>{product.name}</span>
      </div>

      <div className="product-detail">
        <div className="detail-media">
          <ProductImage product={product} eager />
          <div className="detail-media-badge">
            <ShieldIcon size={17} /> Quality checked
          </div>
        </div>

        <div className="detail-copy">
          <Link className="pill accent" to={`/products?category=${product.category?.id || ""}`}>
            {product.category?.name || "Uncategorized"}
          </Link>
          <h1>{product.name}</h1>
          <div className="detail-price">{money(product.price)}</div>
          <p className="detail-description">{product.description}</p>
          <span className={`stock detail-stock ${stockClass}`}>{stockLabel}</span>

          <div className="detail-meta">
            <div>
              <span>Category</span>
              <strong>{product.category?.name || "Uncategorized"}</strong>
            </div>
            <div>
              <span>Reference</span>
              <strong>{sku}</strong>
            </div>
            <div>
              <span>Availability</span>
              <strong>{product.stock} units</strong>
            </div>
            <div>
              <span>Shipping</span>
              <strong>Complimentary</strong>
            </div>
          </div>

          <div className="purchase-panel">
            <div className="quantity-block">
              <span>Quantity</span>
              <div className="qty-control">
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <MinusIcon size={16} />
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => setQuantity((value) => Math.min(product.stock, value + 1))}
                  disabled={quantity >= product.stock || product.stock <= 0}
                  aria-label="Increase quantity"
                >
                  <PlusIcon size={16} />
                </button>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-lg add-to-cart-large"
              disabled={busy || product.stock <= 0}
              onClick={handleAdd}
            >
              <CartIcon size={19} />
              {busy ? "Adding..." : product.stock <= 0 ? "Sold out" : "Add to cart"}
            </button>
          </div>

          {notice && <div className="notice success"><CheckIcon size={17} /> {notice}</div>}
          {error && <div className="alert error">{error}</div>}

          <ul className="detail-facts">
            <li><TruckIcon size={19} /><span><strong>Free delivery</strong> on every order, with tracking from confirmation to delivery.</span></li>
            <li><ShieldIcon size={19} /><span><strong>Easy returns</strong> within 30 days of delivery on unused items.</span></li>
            <li><CheckIcon size={19} /><span><strong>Real-time updates</strong> powered by the StreamPulse event pipeline.</span></li>
          </ul>

          {notice && (
            <Link className="text-link" to="/cart">
              View your cart <ArrowRightIcon size={16} />
            </Link>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="section related-section">
          <div className="section-head">
            <div>
              <p className="eyebrow">Complete the edit</p>
              <h2>You may also like.</h2>
            </div>
            {product.category && (
              <Link className="text-link" to={`/products?category=${product.category.id}`}>
                More in {product.category.name} <ArrowRightIcon size={16} />
              </Link>
            )}
          </div>
          <div className="product-grid">
            {related.map((item) => (
              <ProductCard product={item} key={item.id} />
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
