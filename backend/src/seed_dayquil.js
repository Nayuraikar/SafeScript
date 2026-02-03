const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding Medicine Deconstructor Data (DayQuil)...");

  // 1. Ensure Ingredients (Drugs) Exist
  const ingredients = [
    {
      name: "Acetaminophen",
      drugClass: "Analgesic",
      metabolicPathway: "Liver",
      maxDailyDosage: "4000mg"
    },
    {
      name: "Dextromethorphan",
      drugClass: "Antitussive",
      metabolicPathway: "Liver",
      maxDailyDosage: "120mg"
    },
    {
      name: "Phenylephrine",
      drugClass: "Decongestant",
      metabolicPathway: "Kidney",
      maxDailyDosage: "60mg"
    }
  ];

  const createdIngredients = [];

  for (const ing of ingredients) {
    const drug = await prisma.drug.upsert({
      where: { name: ing.name },
      update: {},
      create: ing,
    });
    console.log(`   - Verified Ingredient: ${drug.name}`);
    createdIngredients.push(drug);
  }

  // 2. Create Medicine (DayQuil)
  const medicineName = "DayQuil Cold & Flu";
  
  // Check if it exists to avoid duplicates or re-seed
  let medicine = await prisma.medicine.findFirst({
    where: { name: medicineName }
  });

  if (!medicine) {
    medicine = await prisma.medicine.create({
      data: {
        name: medicineName
      }
    });
    console.log(`   - Created Medicine: ${medicine.name}`);
  } else {
    console.log(`   - Medicine exists: ${medicine.name}`);
  }

  // 3. Link Ingredients to Medicine
  // We'll upsert these connections to ensure they exist
  // Needs DrugId and MedicineId
  
  const links = [
    { drugName: "Acetaminophen", strength: "325mg" },
    { drugName: "Dextromethorphan", strength: "10mg" },
    { drugName: "Phenylephrine", strength: "5mg" }
  ];

  for (const link of links) {
    const drug = createdIngredients.find(d => d.name === link.drugName);
    if (!drug) continue;

    // Check if link exists
    const existingLink = await prisma.medicineIngredient.findFirst({
      where: {
        medicineId: medicine.id,
        drugId: drug.id
      }
    });

    if (!existingLink) {
      await prisma.medicineIngredient.create({
        data: {
          medicineId: medicine.id,
          drugId: drug.id,
          strength: link.strength
        }
      });
      console.log(`   - Linked ${link.drugName} to DayQuil`);
    } else {
      console.log(`   - Link already exists: ${link.drugName}`);
    }
  }

  console.log("✅ Seeding Complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
