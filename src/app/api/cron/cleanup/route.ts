import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
    try {
        // Find all expired pending reservations
        const expiredReservations = await prisma.reservation.findMany({
            where: {
                status: "PENDING",
                expiresAt: { lt: new Date() },
            },
        });

        if (expiredReservations.length === 0) {
            return NextResponse.json({ message: "No expired reservations found" });
        }

        // Release each expired reservation
        await prisma.$transaction(async (tx) => {
            for (const reservation of expiredReservations) {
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
                    where: { id: reservation.id },
                    data: { status: "RELEASED" },
                });
            }
        });

        return NextResponse.json({
            message: `Released ${expiredReservations.length} expired reservations`,
        });
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
    }
}