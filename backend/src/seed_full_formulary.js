const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const complexMedicines = [
    {
        name: "Augmentin 875mg",
        ingredients: [
            { name: "Amoxicillin", class: "Antibiotic", pathway: "Renal", strength: "875mg", dosage: "2000mg" },
            { name: "Clavulanic Acid", class: "Beta-Lactamase Inhibitor", pathway: "Liver", strength: "125mg", dosage: "250mg" }
        ]
    },
    {
        name: "Percocet 5/325",
        ingredients: [
            { name: "Oxycodone", class: "Opioid", pathway: "Liver", strength: "5mg", dosage: "60mg" },
            { name: "Acetaminophen", class: "Analgesic", pathway: "Liver", strength: "325mg", dosage: "4000mg" }
        ]
    },
    {
        name: "Adderall XR 20mg",
        ingredients: [
            { name: "Amphetamine", class: "Stimulant", pathway: "Liver", strength: "15mg", dosage: "60mg" },
            { name: "Dextroamphetamine", class: "Stimulant", pathway: "Liver", strength: "5mg", dosage: "40mg" }
        ]
    },
    {
        name: "Advil Cold & Sinus",
        ingredients: [
            { name: "Ibuprofen", class: "NSAID", pathway: "Renal", strength: "200mg", dosage: "1200mg" },
            { name: "Pseudoephedrine", class: "Decongestant", pathway: "Renal", strength: "30mg", dosage: "240mg" }
        ]
    },
    {
        name: "Robitussin DM",
        ingredients: [
            { name: "Dextromethorphan", class: "Antitussive", pathway: "Liver", strength: "20mg", dosage: "120mg" },
            { name: "Guaifenesin", class: "Expectorant", pathway: "Renal", strength: "200mg", dosage: "2400mg" }
        ]
    },
    {
        name: "Sudafed PE",
        ingredients: [
            { name: "Phenylephrine", class: "Decongestant", pathway: "Kidney", strength: "10mg", dosage: "60mg" }
        ]
    },
    {
        name: "Excedrin Migraine",
        ingredients: [
            { name: "Acetaminophen", class: "Analgesic", pathway: "Liver", strength: "250mg", dosage: "4000mg" },
            { name: "Aspirin", class: "NSAID", pathway: "Renal", strength: "250mg", dosage: "4000mg" },
            { name: "Caffeine", class: "Stimulant", pathway: "Liver", strength: "65mg", dosage: "400mg" }
        ]
    },
    {
        name: "NyQuil Severe",
        ingredients: [
            { name: "Acetaminophen", class: "Analgesic", pathway: "Liver", strength: "650mg", dosage: "4000mg" },
            { name: "Dextromethorphan", class: "Antitussive", pathway: "Liver", strength: "20mg", dosage: "120mg" },
            { name: "Doxylamine", class: "Antihistamine", pathway: "Liver", strength: "12.5mg", dosage: "50mg" },
            { name: "Phenylephrine", class: "Decongestant", pathway: "Kidney", strength: "10mg", dosage: "60mg" }
        ]
    },
    {
        name: "Zestoretic",
        ingredients: [
            { name: "Lisinopril", class: "ACE Inhibitor", pathway: "Renal", strength: "20mg", dosage: "80mg" },
            { name: "Hydrochlorothiazide", class: "Diuretic", pathway: "Renal", strength: "12.5mg", dosage: "50mg" }
        ]
    },
    {
        name: "Vicodin 5/300",
        ingredients: [
            { name: "Hydrocodone", class: "Opioid", pathway: "Liver", strength: "5mg", dosage: "40mg" },
            { name: "Acetaminophen", class: "Analgesic", pathway: "Liver", strength: "300mg", dosage: "4000mg" }
        ]
    },
    {
        name: "Suboxone",
        ingredients: [
            { name: "Buprenorphine", class: "Opioid Partial Agonist", pathway: "Liver", strength: "8mg", dosage: "24mg" },
            { name: "Naloxone", class: "Opioid Antagonist", pathway: "Liver", strength: "2mg", dosage: "10mg" }
        ]
    },
    {
        name: "Mucinex D",
        ingredients: [
            { name: "Guaifenesin", class: "Expectorant", pathway: "Renal", strength: "600mg", dosage: "2400mg" },
            { name: "Pseudoephedrine", class: "Decongestant", pathway: "Renal", strength: "60mg", dosage: "240mg" }
        ]
    }
];

async function main() {
    console.log("🚀 Expanding Formulary with Complex Modules...");

    for (const med of complexMedicines) {
        // 1. Ensure Medicine Exists
        let medicine = await prisma.medicine.findFirst({ where: { name: med.name } });

        if (!medicine) {
            medicine = await prisma.medicine.create({ data: { name: med.name } });
            console.log(`\n📦 Created Medicine: ${med.name}`);
        } else {
            console.log(`\n📦 Medicine Exists: ${med.name}`);
        }

        // 2. Process Ingredients
        for (const ing of med.ingredients) {
            // Upsert Drug
            const drug = await prisma.drug.upsert({
                where: { name: ing.name },
                update: {
                    drugClass: ing.class,
                    metabolicPathway: ing.pathway
                },
                create: {
                    name: ing.name,
                    drugClass: ing.class,
                    metabolicPathway: ing.pathway,
                    maxDailyDosage: ing.dosage
                }
            });

            // Link
            const existingLink = await prisma.medicineIngredient.findFirst({
                where: { medicineId: medicine.id, drugId: drug.id }
            });

            if (!existingLink) {
                await prisma.medicineIngredient.create({
                    data: {
                        medicineId: medicine.id,
                        drugId: drug.id,
                        strength: ing.strength
                    }
                });
                console.log(`   + Linked ${ing.name} (${ing.strength})`);
            } else {
                // Update strength if needed, or just skip
                console.log(`   = Already linked: ${ing.name}`);
            }
        }
    }

    console.log("\n✅ Formulary Expansion Complete!");
}

main()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
