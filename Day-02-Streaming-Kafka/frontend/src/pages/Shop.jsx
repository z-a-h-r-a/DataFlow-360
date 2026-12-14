import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import {
  ArrowRightIcon,
  CheckIcon,
  ShieldIcon,
  TruckIcon,
  ZapIcon,
} from "../icons.jsx";
import ProductCard from "../components/ProductCard.jsx";
import ProductImage from "../components/ProductImage.jsx";

export default function Shop() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [catalog, categoryList, best] = await Promise.all([
          api("/api/products?page=1&page_size=48&sort=newest"),
          api("/api/categories"),
          api("/api/products/best-sellers?limit=4"),
        ]);
        if (!active) return;
        setProducts(catalog.items);
        setTotal(catalog.total);
        setCategories(categoryList);
        setBestSellers(best);
        setError("");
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
  }, []);

  if (loading) return <div className="page-loading">Loading the collection...</div>;
  if (error) return <div className="alert error">{error}</div>;

  const heroProducts = products.slice(0, 4);
  const featured = products.slice(0, 4);

  function categoryProduct(category) {
    return products.find((product) => product.category?.id === category.id);
  }

  return (
    <>
      <section className="home-hero">
        <div className="hero-copy">
          <p className="eyebrow">The everyday edit</p>
          <h1>Good design for the way you live.</h1>
          <p className="hero-lead">
            Thoughtfully selected essentials across technology, home, style and more.
            Every order joins a live event pipeline, so the store moves as fast as you do.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-lg" to="/products">
              Shop the collection <ArrowRightIcon size={18} />
            </Link>
            <Link className="btn btn-lg ghost" to="/categories">
              Browse categories
            </Link>
          </div>
          <div className="hero-assurances">
            <span><CheckIcon size={16} /> Curated essentials</span>
            <span><CheckIcon size={16} /> Real-time order tracking</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Featured products">
          <div className="hero-grid">
            {heroProducts.map((product) => (
              <Link
                className="hero-tile"
                key={product.id}
                to={`/products/${product.id}`}
                aria-label={product.name}
              >
                <ProductImage product={product} eager />
              </Link>
            ))}
          </div>
          <div className="hero-float-card">
            <span className="hero-float-icon"><ZapIcon size={19} /></span>
            <div>
              <strong>{total} pieces, one considered collection</strong>
              <span>Across {categories.length} categories</span>
            </div>
          </div>
        </div>
      </section>

      <section className="value-strip" aria-label="Store benefits">
        <div>
          <TruckIcon size={22} />
          <div>
            <strong>Complimentary shipping</strong>
            <span>On every order, no minimum</span>
          </div>
        </div>
        <div>
          <ShieldIcon size={22} />
          <div>
            <strong>Secure checkout</strong>
            <span>Your details stay protected</span>
          </div>
        </div>
        <div>
          <ZapIcon size={22} />
          <div>
            <strong>Live order updates</strong>
            <span>Powered by Kafka and Spark</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Shop by category</p>
            <h2>Find your next favorite.</h2>
          </div>
          <Link className="text-link" to="/categories">
            View all categories <ArrowRightIcon size={16} />
          </Link>
        </div>
        <div className="category-grid">
          {categories.slice(0, 6).map((category) => {
            const product = categoryProduct(category);
            return (
              <Link
                className="category-card"
                key={category.id}
                to={`/products?category=${category.id}`}
              >
                <ProductImage
                  product={product}
                  name={category.name}
                  className="category-card-image"
                />
                <div className="category-card-body">
                  <div>
                    <h3>{category.name}</h3>
                    <p>{category.description}</p>
                  </div>
                  <span>{category.product_count} products</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">New arrivals</p>
            <h2>Freshly added to the edit.</h2>
          </div>
          <Link className="text-link" to="/products?sort=newest">
            Shop all products <ArrowRightIcon size={16} />
          </Link>
        </div>
        <div className="product-grid">
          {featured.map((product) => (
            <ProductCard product={product} key={product.id} />
          ))}
        </div>
      </section>

      <section className="section best-sellers-section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Most wanted</p>
            <h2>Best sellers.</h2>
          </div>
          <Link className="text-link" to="/products">
            Continue shopping <ArrowRightIcon size={16} />
          </Link>
        </div>
        {bestSellers.length > 0 ? (
          <div className="product-grid">
            {bestSellers.map((product) => (
              <ProductCard product={product} key={product.id} />
            ))}
          </div>
        ) : (
          <div className="empty-state compact">
            <span className="empty-icon"><ZapIcon size={22} /></span>
            <h3>Best sellers are on the way.</h3>
            <p>This list fills up as real orders arrive through the store.</p>
          </div>
        )}
      </section>
    </>
  );
}
