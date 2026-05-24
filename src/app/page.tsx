"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Stock {
  warehouseId: string;
  warehouseName: string;
  warehouseLocation: string;
  total: number;
  reserved: number;
  available: number;
}

interface Product {
  id: string;
  name: string;
  description: string;
  stock: Stock[];
}

interface CartItem {
  productId: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  quantity: number;
}

export default function Home() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const res = await fetch("/api/products");
      const data = await res.json();
      setProducts(data);
    } catch (e) {
      setError("Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  const addToCart = (product: Product, stock: Stock) => {
    setCart((prev) => {
      const existing = prev.find(
        (i) => i.productId === product.id && i.warehouseId === stock.warehouseId
      );
      if (existing) {
        if (existing.quantity >= stock.available) return prev;
        return prev.map((i) =>
          i.productId === product.id && i.warehouseId === stock.warehouseId
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          warehouseId: stock.warehouseId,
          warehouseName: stock.warehouseName,
          quantity: 1,
        },
      ];
    });
  };

  const removeFromCart = (productId: string, warehouseId: string) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId && i.warehouseId === warehouseId
            ? { ...i, quantity: i.quantity - 1 }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const getCartQty = (productId: string, warehouseId: string) =>
    cart.find((i) => i.productId === productId && i.warehouseId === warehouseId)?.quantity ?? 0;

  const totalItems = cart.reduce((sum, i) => sum + i.quantity, 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setCheckingOut(true);
    setError(null);

    try {
      const res = await fetch("/api/reservations/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.productId,
            warehouseId: item.warehouseId,
            quantity: item.quantity,
            idempotencyKey: crypto.randomUUID(),
          })),
        }),
      });

      const data = await res.json();

      if (res.status === 409) {
        setError("❌ Not enough stock for one or more items in your cart.");
        return;
      }

      if (!res.ok) {
        setError(data.error || "Failed to reserve items.");
        return;
      }

      // Store reservations in sessionStorage and redirect
      sessionStorage.setItem("reservations", JSON.stringify(data));
      router.push("/checkout");
    } catch (e) {
      setError("Something went wrong. Please try again.");
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950">
        <div className="text-white text-xl animate-pulse">Loading store...</div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-red-800 py-8 px-6 shadow-lg sticky top-0 z-10">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-5xl">⚽</span>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">El Clásico Store</h1>
              <p className="text-blue-200 mt-1">Official Messi & Barcelona Collection</p>
            </div>
          </div>

          {/* Cart Button */}
          {totalItems > 0 && (
            <button
              onClick={handleCheckout}
              disabled={checkingOut}
              className="relative bg-yellow-500 hover:bg-yellow-400 disabled:bg-yellow-700 text-black font-bold px-6 py-3 rounded-xl transition-colors flex items-center gap-2"
            >
              🛒 Checkout
              <span className="bg-black text-yellow-400 text-xs font-bold px-2 py-0.5 rounded-full">
                {totalItems}
              </span>
              {checkingOut && <span className="animate-spin">⏳</span>}
            </button>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-10">
        {error && (
          <div className="mb-6 bg-red-900 border border-red-500 text-red-200 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        {/* Cart Summary */}
        {cart.length > 0 && (
          <div className="mb-8 bg-gray-900 border border-yellow-600 rounded-2xl p-4">
            <h2 className="text-yellow-400 font-bold mb-3">🛒 Your Cart</h2>
            <div className="space-y-2">
              {cart.map((item) => (
                <div
                  key={`${item.productId}-${item.warehouseId}`}
                  className="flex items-center justify-between bg-gray-800 rounded-lg px-4 py-2"
                >
                  <div>
                    <p className="text-white text-sm font-semibold">{item.productName}</p>
                    <p className="text-gray-400 text-xs">{item.warehouseName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => removeFromCart(item.productId, item.warehouseId)}
                      className="bg-gray-700 hover:bg-gray-600 text-white w-7 h-7 rounded-full font-bold"
                    >
                      −
                    </button>
                    <span className="text-white font-bold w-4 text-center">{item.quantity}</span>
                    <button
                      onClick={() => {
                        const product = products.find((p) => p.id === item.productId);
                        const stock = product?.stock.find((s) => s.warehouseId === item.warehouseId);
                        if (product && stock) addToCart(product, stock);
                      }}
                      className="bg-gray-700 hover:bg-gray-600 text-white w-7 h-7 rounded-full font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              onClick={handleCheckout}
              disabled={checkingOut}
              className="mt-4 w-full bg-yellow-500 hover:bg-yellow-400 disabled:bg-yellow-700 text-black font-bold py-3 rounded-xl transition-colors"
            >
              {checkingOut ? "Reserving items..." : `Checkout (${totalItems} items)`}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => (
            <div
              key={product.id}
              className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden hover:border-blue-600 transition-all duration-200 shadow-xl"
            >
              <div className="bg-gradient-to-br from-blue-900 to-red-900 h-40 flex items-center justify-center">
                <span className="text-6xl">
                  {product.name.includes("Argentina") ? "🇦🇷" : "🔵🔴"}
                </span>
              </div>

              <div className="p-5">
                <h2 className="text-lg font-bold text-white">{product.name}</h2>
                <p className="text-gray-400 text-sm mt-1">{product.description}</p>

                <div className="mt-4 space-y-3">
                  {product.stock.map((s) => {
                    const qty = getCartQty(product.id, s.warehouseId);
                    const remainingAvailable = s.available - qty;
                    return (
                      <div
                        key={s.warehouseId}
                        className="bg-gray-800 rounded-xl p-3"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-semibold text-white">{s.warehouseName}</p>
                            <p className="text-xs text-gray-400">{s.warehouseLocation}</p>
                            <p className="text-xs mt-1">
                              <span className={remainingAvailable > 0 ? "text-green-400" : "text-red-400"}>
                                {remainingAvailable > 0 ? `${remainingAvailable} available` : "Out of stock"}
                              </span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {qty > 0 ? (
                              <>
                                <button
                                  onClick={() => removeFromCart(product.id, s.warehouseId)}
                                  className="bg-gray-700 hover:bg-gray-600 text-white w-8 h-8 rounded-full font-bold"
                                >
                                  −
                                </button>
                                <span className="text-white font-bold w-4 text-center">{qty}</span>
                                <button
                                  onClick={() => addToCart(product, s)}
                                  disabled={remainingAvailable <= 0}
                                  className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white w-8 h-8 rounded-full font-bold"
                                >
                                  +
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => addToCart(product, s)}
                                disabled={s.available === 0}
                                className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors"
                              >
                                Add
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}