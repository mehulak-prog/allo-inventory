import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { z } from "zod";

const ReserveSchema = z.object({
    productId: z.string(),
    warehouseId: z.string(),
    quantity: z.number().int().positive(),
    idempotencyKey: z.string().optional(),
});

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { productId, warehouseId, quantity, idempotencyKey } = ReserveSchema.parse(body);

        // Idempotency check
        if (idempotencyKey) {
            const cached = await redis.get(`idempotency:${idempotencyKey}`);
            if (cached) {
                return NextResponse.json(cached, { status: 200 });
            }
        }

        // Distributed lock key per product+warehouse
        const lockKey = `lock:${productId}:${warehouseId}`;
        const lockValue = crypto.randomUUID();
        const lockTTL = 10; // seconds

        // Acquire lock
        const acquired = await redis.set(lockKey, lockValue, {
            nx: true,
            ex: lockTTL,
        });

        if (!acquired) {
            return NextResponse.json(
                { error: "Another reservation is in progress. Please try again." },
                { status: 429 }
            );
        }

        try {
            // Check and reserve stock atomically
            const result = await prisma.$transaction(async (tx) => {
                const stock = await tx.stock.findUnique({
                    where: {
                        productId_warehouseId: { productId, warehouseId },
                    },
                });

                if (!stock) {
                    throw new Error("STOCK_NOT_FOUND");
                }

                const available = stock.total - stock.reserved;
                if (available < quantity) {
                    throw new Error("INSUFFICIENT_STOCK");
                }

                // Increment reserved
                await tx.stock.update({
                    where: {
                        productId_warehouseId: { productId, warehouseId },
                    },
                    data: {
                        reserved: { increment: quantity },
                    },
                });

                // Create reservation with 10 minute expiry
                const reservation = await tx.reservation.create({
                    data: {
                        productId,
                        warehouseId,
                        quantity,
                        status: "PENDING",
                        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
                        idempotencyKey: idempotencyKey ?? null,
                    },
                    include: {
                        product: true,
                        warehouse: true,
                    },
                });

                return reservation;
            });

            const response = {
                id: result.id,
                productId: result.productId,
                productName: result.product.name,
                warehouseId: result.warehouseId,
                warehouseName: result.warehouse.name,
                quantity: result.quantity,
                status: result.status,
                expiresAt: result.expiresAt,
                createdAt: result.createdAt,
            };

            // Store idempotency result
            if (idempotencyKey) {
                await redis.set(`idempotency:${idempotencyKey}`, response, { ex: 86400 });
            }

            return NextResponse.json(response, { status: 201 });
        } finally {
            // Release lock only if we still own it
            const currentLock = await redis.get(lockKey);
            if (currentLock === lockValue) {
                await redis.del(lockKey);
            }
        }
    } catch (error: any) {
        if (error.message === "INSUFFICIENT_STOCK") {
            return NextResponse.json(
                { error: "Not enough stock available" },
                { status: 409 }
            );
        }
        if (error.message === "STOCK_NOT_FOUND") {
            return NextResponse.json(
                { error: "Product not found in this warehouse" },
                { status: 404 }
            );
        }
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
        }
        console.error(error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}