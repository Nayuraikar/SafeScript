const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function benchmark() {
    console.log("🏎️  Starting Query Benchmark (Stress Test)...");

    // Warmup
    await prisma.prescription.findFirst();

    const ITERATIONS = 20;
    const medicineName = "Aspirin"; // Targeted search

    // 1. Find the Medicine ID
    const meds = await prisma.medicine.findMany({
        where: { ingredients: { some: { drug: { name: medicineName } } } }
    });

    // We'll search for prescriptions containing medicines that have "Aspirin"
    // This involves joins which should be slow without indices
    const medIds = meds.map(m => m.id);

    let totalTime = 0;

    console.log(`\n🔍 Searching for patients taking '${medicineName}' (${medIds.length} formulations)...`);

    for (let i = 0; i < ITERATIONS; i++) {
        const start = performance.now();

        const results = await prisma.prescription.findMany({
            where: {
                status: "ACTIVE",
                medicineId: { in: medIds } // Unoptimized IN clause on FK
            },
            include: {
                patient: true // Join Patient
            }
        });

        const duration = performance.now() - start;
        totalTime += duration;
        // process.stdout.write(`.${Math.round(duration)}ms `);
    }

    const avg = totalTime / ITERATIONS;
    console.log(`\n\n📊 RESULTS (Avg of ${ITERATIONS} runs):`);
    console.log(`⏱️  Average Query Time: ${avg.toFixed(3)} ms`);
    console.log(`📉 Total Time: ${totalTime.toFixed(2)} ms`);
}

benchmark()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
