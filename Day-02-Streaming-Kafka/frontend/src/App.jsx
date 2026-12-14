import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import { useAuth } from "./auth.jsx";
import Shop from "./pages/Shop.jsx";
import Catalog from "./pages/Catalog.jsx";
import Categories from "./pages/Categories.jsx";
import ProductDetail from "./pages/ProductDetail.jsx";
import Cart from "./pages/Cart.jsx";
import Checkout from "./pages/Checkout.jsx";
import OrderConfirmation from "./pages/OrderConfirmation.jsx";
import Account from "./pages/Account.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/admin/Dashboard.jsx";
import Products from "./pages/admin/Products.jsx";
import AdminOrders from "./pages/admin/Orders.jsx";
import Customers from "./pages/admin/Customers.jsx";
import AdminCategories from "./pages/admin/Categories.jsx";
import Monitoring from "./pages/monitoring/Monitoring.jsx";

function Guard({ children, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-loading">Loading...</div>;
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (admin && user.role !== "ADMIN") return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Shop />} />
        <Route path="/products" element={<Catalog />} />
        <Route path="/products/:id" element={<ProductDetail />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/cart" element={<Guard><Cart /></Guard>} />
        <Route path="/checkout" element={<Guard><Checkout /></Guard>} />
        <Route
          path="/order-confirmation/:id"
          element={<Guard><OrderConfirmation /></Guard>}
        />
        <Route path="/account" element={<Guard><Account /></Guard>} />
        <Route path="/orders" element={<Navigate to="/account" replace />} />
        <Route path="/admin" element={<Guard admin><Dashboard /></Guard>} />
        <Route path="/admin/products" element={<Guard admin><Products /></Guard>} />
        <Route path="/admin/orders" element={<Guard admin><AdminOrders /></Guard>} />
        <Route path="/admin/customers" element={<Guard admin><Customers /></Guard>} />
        <Route path="/admin/categories" element={<Guard admin><AdminCategories /></Guard>} />
        <Route path="/monitoring" element={<Guard admin><Monitoring /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
