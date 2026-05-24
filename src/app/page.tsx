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

export default function Home() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState<string | null>(null);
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

  const handleReserve = async (productId: string, warehouseId: string) => {
    const key = `${productId}-${warehouseId}`;
    setReserving(key);
    setError(null);

    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          warehouseId,
          quantity: 1,
          idempotencyKey: crypto.randomUUID(),
        }),
      });

      const data = await res.json();

      if (res.status === 409) {
        setError("❌ Not enough stock available for this item.");
        return;
      }

      if (!res.ok) {
        setError(data.error || "Failed to reserve item.");
        return;
      }

      router.push(`/checkout/${data.id}`);
    } catch (e) {
      setError("Something went wrong. Please try again.");
    } finally {
      setReserving(null);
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
      <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-red-800 py-8 px-6 shadow-lg">
        <div className="max-w-6xl mx-auto flex items-center gap-4">
          <span className="text-5xl">⚽</span>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">El Clásico Store</h1>
            <p className="text-blue-200 mt-1">Official Messi & Barcelona Collection</p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-10">
        {error && (
          <div className="mb-6 bg-red-900 border border-red-500 text-red-200 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => (
            <div
              key={product.id}
              className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden hover:border-blue-600 transition-all duration-200 shadow-xl"
            >
              {/* Product Image Placeholder */}
              <div className="bg-gradient-to-br from-blue-900 to-red-900 h-40 flex items-center justify-center">
                <span className="text-6xl">
                  {product.name.includes("Argentina") ? "🇦🇷" : "🔵🔴"}
                </span>
              </div>

              <div className="p-5">
                <h2 className="text-lg font-bold text-white">{product.name}</h2>
                <p className="text-gray-400 text-sm mt-1">{product.description}</p>

                <div className="mt-4 space-y-3">
                  {product.stock.map((s) => (
                    <div
                      key={s.warehouseId}
                      className="bg-gray-800 rounded-xl p-3 flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">{s.warehouseName}</p>
                        <p className="text-xs text-gray-400">{s.warehouseLocation}</p>
                        <p className="text-xs mt-1">
                          <span
                            className={
                              s.available > 0 ? "text-green-400" : "text-red-400"
                            }
                          >
                            {s.available > 0 ? `${s.available} available` : "Out of stock"}
                          </span>
                        </p>
                      </div>
                      <button
                        onClick={() => handleReserve(product.id, s.warehouseId)}
                        disabled={
                          s.available === 0 ||
                          reserving === `${product.id}-${s.warehouseId}`
                        }
                        className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors"
                      >
                        {reserving === `${product.id}-${s.warehouseId}`
                          ? "Reserving..."
                          : "Reserve"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}