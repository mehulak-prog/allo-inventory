import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const reservation = await prisma.reservation.findUnique({
            where: { id },
        });

        if (!reservation) {
            return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
        }

        if (reservation.status !== "PENDING") {
            return NextResponse.json(
                { error: `Reservation is already ${reservation.status.toLowerCase()}` },
                { status: 400 }
            );
        }

        // Check expiry
        if (new Date() > reservation.expiresAt) {
            // Release the stock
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

            return NextResponse.json(
                { error: "Reservation has expired" },
                { status: 410 }
            );
        }

        // Confirm the reservation
        const updated = await prisma.$transaction(async (tx) => {
            await tx.stock.update({
                where: {
                    productId_warehouseId: {
                        productId: reservation.productId,
                        warehouseId: reservation.warehouseId,
                    },
                },
                data: {
                    reserved: { decrement: reservation.quantity },
                    total: { decrement: reservation.quantity },
                },
            });

            return tx.reservation.update({
                where: { id },
                data: { status: "CONFIRMED" },
                include: { product: true, warehouse: true },
            });
        });

        return NextResponse.json({
            id: updated.id,
            status: updated.status,
            productName: updated.product.name,
            warehouseName: updated.warehouse.name,
            quantity: updated.quantity,
            confirmedAt: updated.updatedAt,
        });
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}