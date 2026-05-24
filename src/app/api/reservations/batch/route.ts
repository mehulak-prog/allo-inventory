import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { z } from "zod";

const BatchReserveSchema = z.object({
    items: z.array(z.object({
        productId: z.string(),
        warehouseId: z.string(),
        quantity: z.number().int().positive(),
        idempotencyKey: z.string().optional(),
    })).min(1),
});

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { items } = BatchReserveSchema.parse(body);

        const createdReservations: string[] = [];
        const results = [];

        for (const item of items) {
            const { productId, warehouseId, quantity, idempotencyKey } = item;

            // Idempotency check
            if (idempotencyKey) {
                const cached = await redis.get(`idempotency:${idempotencyKey}`);
                if (cached) {
                    results.push(cached);
                    continue;
                }
            }

            const lockKey = `lock:${productId}:${warehouseId}`;
            const lockValue = crypto.randomUUID();
            const lockTTL = 10;

            const acquired = await redis.set(lockKey, lockValue, { nx: true, ex: lockTTL });

            if (!acquired) {
                // Rollback all created reservations
                await rollbackReservations(createdReservations);
                return NextResponse.json(
                    { error: "Another reservation is in progress. Please try again." },
                    { status: 429 }
                );
            }

            try {
                const result = await prisma.$transaction(async (tx) => {
                    const stock = await tx.stock.findUnique({
                        where: { productId_warehouseId: { productId, warehouseId } },
                    });

                    if (!stock) throw new Error("STOCK_NOT_FOUND");

                    const available = stock.total - stock.reserved;
                    if (available < quantity) throw new Error("INSUFFICIENT_STOCK");

                    await tx.stock.update({
                        where: { productId_warehouseId: { productId, warehouseId } },
                        data: { reserved: { increment: quantity } },
                    });

                    return tx.reservation.create({
                        data: {
                            productId,
                            warehouseId,
                            quantity,
                            status: "PENDING",
                            expiresAt: new Date(Date.now() + 10 * 60 * 1000),
                            idempotencyKey: idempotencyKey ?? null,
                        },
                        include: { product: true, warehouse: true },
                    });
                });

                const reservationResponse = {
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

                createdReservations.push(result.id);
                results.push(reservationResponse);

                if (idempotencyKey) {
                    await redis.set(`idempotency:${idempotencyKey}`, reservationResponse, { ex: 86400 });
                }

            } catch (error: any) {
                // Rollback all previously created reservations
                await rollbackReservations(createdReservations);

                if (error.message === "INSUFFICIENT_STOCK") {
                    return NextResponse.json(
                        { error: `Not enough stock available for one or more items` },
                        { status: 409 }
                    );
                }
                if (error.message === "STOCK_NOT_FOUND") {
                    return NextResponse.json(
                        { error: "Product not found in warehouse" },
                        { status: 404 }
                    );
                }
                throw error;
            } finally {
                const currentLock = await redis.get(lockKey);
                if (currentLock === lockValue) {
                    await redis.del(lockKey);
                }
            }
        }

        return NextResponse.json(results, { status: 201 });

    } catch (error: any) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
        }
        console.error(error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}

async function rollbackReservations(reservationIds: string[]) {
    for (const id of reservationIds) {
        try {
            const reservation = await prisma.reservation.findUnique({ where: { id } });
            if (!reservation || reservation.status !== "PENDING") continue;

            await prisma.$transaction(async (tx) => {
                await tx.stock.update({
                    where: {
                        productId_warehouseId: {
                            productId: reservation.productId,
                            warehouseId: reservation.warehouseId,
                        },
                    },
                    data: { reserved: { decrement: reservation.quantity } },
                });
                await tx.reservation.update({
                    where: { id },
                    data: { status: "RELEASED" },
                });
            });
        } catch (e) {
            console.error(`Failed to rollback reservation ${id}`, e);
        }
    }
}