"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Reservation {
    id: string;
    productName: string;
    warehouseName: string;
    quantity: number;
    status: string;
    expiresAt: string;
}

export default function CheckoutPage() {
    const router = useRouter();
    const [reservations, setReservations] = useState<Reservation[]>([]);
    const [timeLeft, setTimeLeft] = useState<number>(-1);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState<"pending" | "confirmed" | "released" | "expired">("pending");
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        const stored = sessionStorage.getItem("reservations");
        if (!stored) {
            router.push("/");
            return;
        }
        const data: Reservation[] = JSON.parse(stored);
        setReservations(data);

        const earliest = Math.min(...data.map((r) => new Date(r.expiresAt).getTime()));
        const now = Date.now();
        const secs = Math.max(0, Math.floor((earliest - now) / 1000));
        setTimeLeft(secs);
        setLoaded(true);
    }, []);

    useEffect(() => {
        if (!loaded) return;
        if (status !== "pending") return;
        if (timeLeft <= 0) {
            setStatus("expired");
            return;
        }
        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    setStatus("expired");
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [timeLeft, status, loaded]);

    const handleConfirm = async () => {
        setActionLoading(true);
        setError(null);
        try {
            const results = await Promise.all(
                reservations.map((r) =>
                    fetch(`/api/reservations/${r.id}/confirm`, { method: "POST" }).then((res) =>
                        res.json().then((data) => ({ ok: res.ok, status: res.status, data }))
                    )
                )
            );

            const expired = results.find((r) => r.status === 410);
            if (expired) {
                setError("❌ One or more reservations have expired.");
                setStatus("expired");
                return;
            }

            const failed = results.find((r) => !r.ok);
            if (failed) {
                setError(failed.data.error || "Failed to confirm one or more items.");
                return;
            }

            sessionStorage.removeItem("reservations");
            setStatus("confirmed");
        } catch (e) {
            setError("Something went wrong.");
        } finally {
            setActionLoading(false);
        }
    };

    const handleCancel = async () => {
        setActionLoading(true);
        setError(null);
        try {
            await Promise.all(
                reservations.map((r) =>
                    fetch(`/api/reservations/${r.id}/release`, { method: "POST" })
                )
            );
            sessionStorage.removeItem("reservations");
            setStatus("released");
        } catch (e) {
            setError("Something went wrong.");
        } finally {
            setActionLoading(false);
        }
    };

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, "0");
        const s = (seconds % 60).toString().padStart(2, "0");
        return `${m}:${s}`;
    };

    if (!loaded) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-950">
                <div className="text-white text-xl animate-pulse">Loading your cart...</div>
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center px-4">
            <div className="w-full max-w-lg">
                <button
                    onClick={() => router.push("/")}
                    className="text-blue-400 hover:text-blue-300 text-sm mb-6 flex items-center gap-1"
                >
                    ← Back to Store
                </button>

                <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-2xl">
                    <div className="flex items-center gap-3 mb-6">
                        <span className="text-4xl">⚽</span>
                        <div>
                            <h1 className="text-xl font-bold">Checkout</h1>
                            <p className="text-gray-400 text-sm">Review and confirm your order</p>
                        </div>
                    </div>

                    {reservations.length > 0 && status === "pending" && (
                        <div className="bg-gray-800 rounded-xl p-4 mb-6 space-y-2">
                            <h2 className="text-sm font-bold text-gray-400 uppercase mb-3">Order Summary</h2>
                            {reservations.map((r) => (
                                <div key={r.id} className="flex justify-between items-center">
                                    <div>
                                        <p className="text-white text-sm font-semibold">{r.productName}</p>
                                        <p className="text-gray-400 text-xs">{r.warehouseName}</p>
                                    </div>
                                    <span className="text-white text-sm font-bold">x{r.quantity}</span>
                                </div>
                            ))}
                            <div className="border-t border-gray-700 pt-2 mt-2">
                                <p className="text-gray-400 text-xs">
                                    Total items: {reservations.reduce((sum, r) => sum + r.quantity, 0)}
                                </p>
                            </div>
                        </div>
                    )}

                    {status === "pending" && (
                        <>
                            <div className="text-center mb-6">
                                <p className="text-gray-400 text-sm mb-1">Time remaining to complete purchase</p>
                                <div className={`text-5xl font-mono font-bold ${timeLeft < 60 ? "text-red-400 animate-pulse" : "text-green-400"}`}>
                                    {formatTime(timeLeft)}
                                </div>
                            </div>

                            {error && (
                                <div className="mb-4 bg-red-900 border border-red-500 text-red-200 px-4 py-3 rounded-lg text-sm">
                                    {error}
                                </div>
                            )}

                            <div className="flex gap-3">
                                <button
                                    onClick={handleConfirm}
                                    disabled={actionLoading}
                                    className="flex-1 bg-green-600 hover:bg-green-500 disabled:bg-gray-700 text-white font-bold py-3 rounded-xl transition-colors"
                                >
                                    {actionLoading ? "Processing..." : "✅ Confirm Purchase"}
                                </button>
                                <button
                                    onClick={handleCancel}
                                    disabled={actionLoading}
                                    className="flex-1 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 text-white font-bold py-3 rounded-xl transition-colors"
                                >
                                    ❌ Cancel
                                </button>
                            </div>
                        </>
                    )}

                    {status === "confirmed" && (
                        <div className="text-center py-6">
                            <div className="text-6xl mb-4">🎉</div>
                            <h2 className="text-2xl font-bold text-green-400">Purchase Confirmed!</h2>
                            <p className="text-gray-400 mt-2">Your order has been placed. Vamos! 🐐</p>
                            <button
                                onClick={() => router.push("/")}
                                className="mt-6 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                            >
                                Continue Shopping
                            </button>
                        </div>
                    )}

                    {status === "released" && (
                        <div className="text-center py-6">
                            <div className="text-6xl mb-4">😔</div>
                            <h2 className="text-2xl font-bold text-gray-400">Order Cancelled</h2>
                            <p className="text-gray-500 mt-2">All holds released. Stock is available again.</p>
                            <button
                                onClick={() => router.push("/")}
                                className="mt-6 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                            >
                                Back to Store
                            </button>
                        </div>
                    )}

                    {status === "expired" && (
                        <div className="text-center py-6">
                            <div className="text-6xl mb-4">⏰</div>
                            <h2 className="text-2xl font-bold text-red-400">Reservations Expired</h2>
                            <p className="text-gray-500 mt-2">Your 10-minute hold has ended. Please try again.</p>
                            <button
                                onClick={() => router.push("/")}
                                className="mt-6 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl transition-colors"
                            >
                                Back to Store
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}