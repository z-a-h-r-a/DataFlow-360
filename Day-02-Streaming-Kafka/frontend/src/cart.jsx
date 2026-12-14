import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import { useAuth } from "./auth.jsx";

const EMPTY_CART = { items: [], item_count: 0, subtotal: 0, total: 0 };
const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setCart(EMPTY_CART);
      setLoading(false);
      return EMPTY_CART;
    }
    setLoading(true);
    try {
      const data = await api("/api/cart");
      setCart(data);
      return data;
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) {
        if (active) {
          setCart(EMPTY_CART);
          setLoading(false);
        }
        return;
      }
      if (active) setLoading(true);
      try {
        const data = await api("/api/cart");
        if (active) setCart(data);
      } catch {
        if (active) setCart(EMPTY_CART);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user]);

  const addItem = useCallback(async (productId, quantity = 1) => {
    const data = await api("/api/cart/items", {
      method: "POST",
      body: { product_id: productId, quantity },
    });
    setCart(data);
    return data;
  }, []);

  const updateItem = useCallback(async (itemId, quantity) => {
    const data = await api(`/api/cart/items/${itemId}`, {
      method: "PATCH",
      body: { quantity },
    });
    setCart(data);
    return data;
  }, []);

  const removeItem = useCallback(async (itemId) => {
    const data = await api(`/api/cart/items/${itemId}`, { method: "DELETE" });
    setCart(data);
    return data;
  }, []);

  const clearCart = useCallback(async () => {
    const data = await api("/api/cart", { method: "DELETE" });
    setCart(data);
    return data;
  }, []);

  const checkout = useCallback(async (payload) => {
    const order = await api("/api/orders", { method: "POST", body: payload });
    setCart(EMPTY_CART);
    return order;
  }, []);

  const value = useMemo(
    () => ({
      cart,
      itemCount: cart.item_count,
      loading,
      refresh,
      addItem,
      updateItem,
      removeItem,
      clearCart,
      checkout,
    }),
    [cart, loading, refresh, addItem, updateItem, removeItem, clearCart, checkout]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
