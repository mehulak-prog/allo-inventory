import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const reservation = await prisma.reservation.findUnique({
            where: { id },
            include: { product: true, warehouse: true },
        });

        if (!reservation) {
            return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
        }

        // Lazy expiry check
        if (
            reservation.status === "PENDING" &&
            new Date() > reservation.expiresAt
        ) {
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

            return NextResponse.json({
                id: reservation.id,
                productName: reservation.product.name,
                warehouseName: reservation.warehouse.name,
                quantity: reservation.quantity,
                status: "RELEASED",
                expiresAt: reservation.expiresAt,
            });
        }

        return NextResponse.json({
            id: reservation.id,
            productName: reservation.product.name,
            warehouseName: reservation.warehouse.name,
            quantity: reservation.quantity,
            status: reservation.status,
            expiresAt: reservation.expiresAt,
        });
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}