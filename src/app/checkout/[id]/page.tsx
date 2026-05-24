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

export default function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
    const router = useRouter();
    const [reservationId, setReservationId] = useState<string>("");
    const [reservation, setReservation] = useState<Reservation | null>(null);
    const [timeLeft, setTimeLeft] = useState<number>(0);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState<"pending" | "confirmed" | "released" | "expired">("pending");

    useEffect(() => {
        params.then((p) => setReservationId(p.id));
    }, []);

    useEffect(() => {
        if (!reservationId) return;
        fetchReservation();
    }, [reservationId]);

    const fetchReservation = async () => {
        try {
            const res = await fetch(`/api/reservations/${reservationId}`);
            if (!res.ok) {
                setError("Reservation not found");
                return;
            }
            const data = await res.json();
            setReservation(data);
            setStatus(data.status.toLowerCase());
            const exp = new Date(data.expiresAt).getTime();
            const now = Date.now();
            setTimeLeft(Math.max(0, Math.floor((exp - now) / 1000)));
        } catch (e) {
            setError("Failed to load reservation");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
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
    }, [timeLeft, status]);

    const handleConfirm = async () => {
        setActionLoading(true);
        setError(null);
        try {
            const res = await fetch(`/api/reservations/${reservationId}/confirm`, {
                method: "POST",
            });
            const data = await res.json();
            if (res.status === 410) {
                setError("❌ Reservation has expired. Your hold was released.");
                setStatus("expired");
                return;
            }
            if (!res.ok) {
                setError(data.error || "Failed to confirm");
                return;
            }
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
            const res = await fetch(`/api/reservations/${reservationId}/release`, {
                method: "POST",
            });
            if (!res.ok) {
                const data = await res.json();
                setError(data.error || "Failed to cancel");
                return;
            }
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

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-950">
                <div className="text-white text-xl animate-pulse">Loading reservation...</div>
            </div>
        );
    }

    if (error && !reservation) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-950">
                <div className="text-red-400 text-xl">{error}</div>
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center px-4">
            <div className="w-full max-w-md">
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
                            <p className="text-gray-400 text-sm">Complete your purchase</p>
                        </div>
                    </div>

                    {reservation && (
                        <div className="bg-gray-800 rounded-xl p-4 mb-6">
                            <h2 className="font-semibold text-white">{reservation.productName}</h2>
                            <p className="text-gray-400 text-sm mt-1">Warehouse: {reservation.warehouseName}</p>
                            <p className="text-gray-400 text-sm">Quantity: {reservation.quantity}</p>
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
                            <p className="text-gray-400 mt-2">Your order has been placed successfully. Vamos! 🐐</p>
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
                            <h2 className="text-2xl font-bold text-gray-400">Reservation Cancelled</h2>
                            <p className="text-gray-500 mt-2">Your hold has been released. Stock is available again.</p>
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
                            <h2 className="text-2xl font-bold text-red-400">Reservation Expired</h2>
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