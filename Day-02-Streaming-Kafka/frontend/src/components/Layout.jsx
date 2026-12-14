import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { useCart } from "../cart.jsx";
import {
  CartIcon,
  ChevronDownIcon,
  LogOutIcon,
  PulseMark,
  SearchIcon,
  UserIcon,
} from "../icons.jsx";

function Brand() {
  return (
    <Link to="/" className="brand" aria-label="StreamPulse home">
      <span className="brand-mark">
        <PulseMark size={23} />
      </span>
      <span className="brand-copy">
        <strong>StreamPulse</strong>
        <small>Real-time commerce</small>
      </span>
    </Link>
  );
}

export default function Layout({ children }) {
  const { user, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState("");
  const profileRef = useRef(null);

  useEffect(() => {
    if (location.pathname === "/products") {
      setSearch(new URLSearchParams(location.search).get("search") || "");
    }
  }, [location.pathname, location.search]);

  function closeProfile() {
    if (profileRef.current) profileRef.current.open = false;
  }

  function submitSearch(event) {
    event.preventDefault();
    const value = search.trim();
    navigate(value ? `/products?search=${encodeURIComponent(value)}` : "/products");
  }

  function handleLogout() {
    closeProfile();
    logout();
    navigate("/");
  }

  const initials = (user?.full_name || "Account")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="topbar">
          <Brand />
          <nav className="primary-nav" aria-label="Main navigation">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/products">Products</NavLink>
            <NavLink to="/categories">Categories</NavLink>
            {isAdmin && <NavLink to="/admin">Admin</NavLink>}
            {isAdmin && <NavLink to="/monitoring">Monitoring</NavLink>}
          </nav>

          <form className="nav-search" role="search" onSubmit={submitSearch}>
            <SearchIcon size={18} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products..."
              aria-label="Search products"
            />
          </form>

          <div className="header-actions">
            <Link className="icon-link" to="/cart" aria-label={`Cart with ${itemCount} items`}>
              <CartIcon size={20} />
              {itemCount > 0 && <span className="cart-count">{itemCount > 99 ? "99+" : itemCount}</span>}
            </Link>

            {user ? (
              <details className="profile-menu" ref={profileRef}>
                <summary aria-label="Open account menu">
                  <span className="avatar">{initials}</span>
                  <span className="profile-name">{user.full_name}</span>
                  <ChevronDownIcon size={16} />
                </summary>
                <div className="profile-panel">
                  <div className="profile-panel-head">
                    <strong>{user.full_name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <Link to="/account" onClick={closeProfile}>
                    <UserIcon size={17} /> My account
                  </Link>
                  <Link to="/account" onClick={closeProfile}>
                    <CartIcon size={17} /> My orders
                  </Link>
                  {isAdmin && (
                    <Link to="/admin" onClick={closeProfile}>
                      <PulseMark size={17} /> Admin dashboard
                    </Link>
                  )}
                  <button type="button" onClick={handleLogout}>
                    <LogOutIcon size={17} /> Sign out
                  </button>
                </div>
              </details>
            ) : (
              <div className="guest-actions">
                <Link className="text-button" to="/login">Sign in</Link>
                <Link className="btn btn-sm" to="/register">Create account</Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="content">{children}</main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Brand />
            <p>
              A considered collection of everyday essentials, backed by a live streaming
              commerce pipeline.
            </p>
            <span className="footer-note">
              <PulseMark size={15} /> FastAPI, Kafka and Spark Structured Streaming
            </span>
          </div>
          <div className="footer-column">
            <h3>Explore</h3>
            <Link to="/products">All products</Link>
            <Link to="/categories">Categories</Link>
            <Link to="/cart">Shopping cart</Link>
          </div>
          <div className="footer-column">
            <h3>Account</h3>
            {user ? (
              <>
                <Link to="/account">My account</Link>
                <Link to="/account">Order history</Link>
                <button type="button" className="footer-link" onClick={handleLogout}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login">Sign in</Link>
                <Link to="/register">Create account</Link>
                <Link to="/account">Track an order</Link>
              </>
            )}
          </div>
          <div className="footer-column">
            <h3>Platform</h3>
            <a href="http://localhost:8000/docs" target="_blank" rel="noreferrer">
              API documentation
            </a>
            {isAdmin ? (
              <>
                <Link to="/admin">Store admin</Link>
                <Link to="/monitoring">Live pipeline</Link>
              </>
            ) : (
              <Link to="/products">Browse collection</Link>
            )}
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} StreamPulse. Built for learning.</span>
          <span>Orders are processed by a real-time event pipeline.</span>
        </div>
      </footer>
    </div>
  );
}
