import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { ArrowRightIcon, ChevronRightIcon, GridIcon } from "../icons.jsx";
import ProductImage from "../components/ProductImage.jsx";

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      api("/api/categories"),
      api("/api/products?page=1&page_size=100&sort=name"),
    ])
      .then(([categoryList, catalog]) => {
        if (!active) return;
        setCategories(categoryList);
        setProducts(catalog.items);
        setError("");
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="page-loading">Loading categories...</div>;

  return (
    <section>
      <div className="page-intro">
        <div className="breadcrumbs">
          <Link to="/">Home</Link>
          <ChevronRightIcon size={14} />
          <span>Categories</span>
        </div>
        <div className="page-head catalog-head">
          <div>
            <p className="eyebrow">Browse the edit</p>
            <h1>Shop by category.</h1>
            <p className="muted">
              Six considered departments, each filled with useful, well-made pieces.
            </p>
          </div>
          <span className="result-count">{categories.length} categories</span>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="category-page-grid">
        {categories.map((category) => {
          const categoryProducts = products.filter(
            (product) => product.category?.id === category.id
          );
          return (
            <article className="category-feature-card" key={category.id}>
              <Link
                className="category-feature-media"
                to={`/products?category=${category.id}`}
                aria-label={`Shop ${category.name}`}
              >
                <ProductImage
                  product={categoryProducts[0]}
                  name={category.name}
                  className="category-feature-image"
                />
                <span className="category-feature-count">
                  {category.product_count} products
                </span>
              </Link>
              <div className="category-feature-body">
                <span className="category-icon"><GridIcon size={18} /></span>
                <div>
                  <h2>{category.name}</h2>
                  <p>{category.description}</p>
                </div>
                <div className="category-feature-links">
                  {categoryProducts.slice(0, 3).map((product) => (
                    <Link key={product.id} to={`/products/${product.id}`}>
                      {product.name}
                    </Link>
                  ))}
                </div>
                <Link className="text-link" to={`/products?category=${category.id}`}>
                  Shop {category.name} <ArrowRightIcon size={16} />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
