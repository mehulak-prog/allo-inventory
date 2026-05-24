import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
    const warehouse1 = await prisma.warehouse.create({
        data: { name: "Camp Nou Store", location: "Barcelona, Spain" },
    });

    const warehouse2 = await prisma.warehouse.create({
        data: { name: "Buenos Aires Depot", location: "Buenos Aires, Argentina" },
    });

    const warehouse3 = await prisma.warehouse.create({
        data: { name: "Madrid Fulfillment", location: "Madrid, Spain" },
    });

    const products = [
        { name: "FC Barcelona Home Jersey 2024/25", description: "Official Barca home kit with Pedri #8" },
        { name: "Argentina World Cup Winners Jersey", description: "Official 2022 World Cup winner kit with Messi #10" },
        { name: "Messi Signed Ballon d'Or Replica", description: "Limited edition replica of Messi's 8th Ballon d'Or trophy" },
        { name: "Barcelona Away Jersey 2024/25", description: "Official away kit — limited stock" },
        { name: "Argentina Training Kit", description: "AFA official training jersey and shorts set" },
        { name: "Messi Inter Miami x Argentina Crossover Tee", description: "Limited collector's edition crossover tee" },
    ];

    for (const product of products) {
        const p = await prisma.product.create({ data: product });

        await prisma.stock.createMany({
            data: [
                { productId: p.id, warehouseId: warehouse1.id, total: 10, reserved: 0 },
                { productId: p.id, warehouseId: warehouse2.id, total: 5, reserved: 0 },
                { productId: p.id, warehouseId: warehouse3.id, total: 3, reserved: 0 },
            ],
        });
    }

    console.log("✅ Messi store seeded successfully 🐐");
}

main()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(async () => { await prisma.$disconnect(); });