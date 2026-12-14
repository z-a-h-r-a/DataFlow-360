import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  GridIcon,
  SearchIcon,
} from "../icons.jsx";
import ProductCard from "../components/ProductCard.jsx";

const SORT_OPTIONS = [
  ["newest", "Newest"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["name", "Name: A to Z"],
];

export default function Catalog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const search = searchParams.get("search") || "";
  const categoryId = searchParams.get("category") || "";
  const sort = searchParams.get("sort") || "newest";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = 9;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const activeCategory = categories.find((category) => String(category.id) === categoryId);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize), sort });
    if (search) params.set("search", search);
    if (categoryId) params.set("category_id", categoryId);
    Promise.all([
      api(`/api/products?${params.toString()}`),
      api("/api/categories"),
    ])
      .then(([catalog, categoryList]) => {
        if (!active) return;
        setProducts(catalog.items);
        setTotal(catalog.total);
        setCategories(categoryList);
        setError("");
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [search, categoryId, sort, page]);

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.set("page", "1");
    setSearchParams(next);
  }

  function clearFilters() {
    setSearchParams(new URLSearchParams());
  }

  const categoryCount = categories.reduce((sum, category) => sum + category.product_count, 0);
  const firstResult = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastResult = Math.min(page * pageSize, total);
  const hasFilters = Boolean(search || categoryId || sort !== "newest");

  return (
    <section>
      <div className="page-intro">
        <div className="breadcrumbs">
          <Link to="/">Home</Link>
          <ChevronRightIcon size={14} />
          <span>Products</span>
        </div>
        <div className="page-head catalog-head">
          <div>
            <p className="eyebrow">The collection</p>
            <h1>{activeCategory ? activeCategory.name : "All products"}</h1>
            <p className="muted">
              {activeCategory
                ? activeCategory.description
                : "Considered pieces for work, home and everything in between."}
            </p>
          </div>
          <span className="result-count">{total} products</span>
        </div>
      </div>

      <div className="catalog-layout">
        <aside className="filter-panel" aria-label="Product filters">
          <div className="filter-heading">
            <span><GridIcon size={17} /> Categories</span>
            {hasFilters && (
              <button type="button" className="link" onClick={clearFilters}>
                Clear
              </button>
            )}
          </div>
          <div className="filter-list">
            <button
              type="button"
              className={`filter-link ${!categoryId ? "active" : ""}`}
              onClick={() => updateParam("category", "")}
            >
              <span>All products</span>
              <span>{categoryCount}</span>
            </button>
            {categories.map((category) => (
              <button
                type="button"
                key={category.id}
                className={`filter-link ${categoryId === String(category.id) ? "active" : ""}`}
                onClick={() => updateParam("category", String(category.id))}
              >
                <span>{category.name}</span>
                <span>{category.product_count}</span>
              </button>
            ))}
          </div>
          <div className="filter-note">
            <strong>Free shipping</strong>
            <span>Included with every order.</span>
          </div>
        </aside>

        <div className="catalog-main">
          <div className="catalog-toolbar">
            <div className="catalog-search">
              <SearchIcon size={18} />
              <input
                type="search"
                value={search}
                onChange={(event) => updateParam("search", event.target.value)}
                placeholder="Search the collection..."
                aria-label="Search products"
              />
            </div>
            <label className="sort-control">
              <span>Sort</span>
              <select
                value={sort}
                onChange={(event) => updateParam("sort", event.target.value)}
                aria-label="Sort products"
              >
                {SORT_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          </div>

          {error && <div className="alert error">{error}</div>}

          {loading ? (
            <div className="page-loading">Loading products...</div>
          ) : products.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><SearchIcon size={24} /></span>
              <h2>No products found</h2>
              <p>Try a different search or category to find what you are looking for.</p>
              <button type="button" className="btn" onClick={clearFilters}>
                Reset filters
              </button>
            </div>
          ) : (
            <>
              <div className="result-summary">
                Showing {firstResult}–{lastResult} of {total}
              </div>
              <div className="product-grid catalog-grid">
                {products.map((product) => (
                  <ProductCard product={product} key={product.id} />
                ))}
              </div>
              <div className="pagination">
                <button
                  type="button"
                  className="btn ghost"
                  disabled={page <= 1}
                  onClick={() => updateParam("page", String(page - 1))}
                >
                  <ChevronLeftIcon size={17} /> Previous
                </button>
                <span>Page {page} of {pages}</span>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={page >= pages}
                  onClick={() => updateParam("page", String(page + 1))}
                >
                  Next <ChevronRightIcon size={17} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
