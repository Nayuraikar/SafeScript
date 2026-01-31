const { PrismaClient } = require('@prisma/client');
// Faker must be imported dynamically in CommonJS
// const { faker } = require('@faker-js/faker');
const bcrypt = require('bcryptjs');
const fs = require('fs');

const prisma = new PrismaClient();
const CREDENTIALS_FILE = 'user_credentials.csv';

// --- CONFIGURATION ---
const NUM_DOCTORS = 45;
const NUM_PATIENTS = 200;
const GLOBAL_PASSWORD = "password123";

// --- 20 REAL HOSPITALS ---
const HOSPITALS = [
  "Johns Hopkins Hospital", "Mayo Clinic", "Cleveland Clinic", "Massachusetts General",
  "UCLA Medical Center", "Cedars-Sinai", "New York-Presbyterian", "Mount Sinai",
  "UCSF Health", "Northwestern Memorial", "University of Michigan Health",
  "Stanford Health Care", "Brigham and Women's", "UPMC Presbyterian",
  "Mount Sinai Toronto", "Vanderbilt University Medical", "Duke University Hospital",
  "Houston Methodist", "Emory University Hospital", "City General"
];

const SPECIALTIES = [
  "Cardiology", "Oncology", "Neurology", "Pediatrics", "Internal Medicine",
  "Emergency Medicine", "Surgery", "Psychiatry", "Dermatology", "Endocrinology", "Gastroenterology"
];

const MEDICAL_REASONS = [
  "Completed full course",
  "Patient reported nausea and dizziness",
  "Ineffective at current dosage",
  "Allergic reaction (Rash)",
  "Switched to alternative medication",
  "Muscle pain side effect",
  "Kidney function concerns",
  "Interaction with new prescription",
  "Patient requested to stop",
  "Condition resolved"
];

// --- 🧪 EXTENSIVE DRUG DATABASE (50+ Active Ingredients) ---
const DRUG_DEFINITIONS = [
  // ANTIBIOTICS
  { name: "Amoxicillin", class: "Antibiotic", pathway: "Renal" },
  { name: "Clavulanic Acid", class: "Beta-Lactamase Inhibitor", pathway: "Liver" },
  { name: "Azithromycin", class: "Antibiotic", pathway: "Liver" },
  { name: "Ciprofloxacin", class: "Antibiotic", pathway: "Renal" },
  { name: "Doxycycline", class: "Antibiotic", pathway: "Liver" },

  // PAIN & INFLAMMATION
  { name: "Paracetamol", class: "Analgesic", pathway: "Liver" },
  { name: "Ibuprofen", class: "NSAID", pathway: "Renal" },
  { name: "Naproxen", class: "NSAID", pathway: "Renal" },
  { name: "Aspirin", class: "NSAID", pathway: "Renal" },
  { name: "Celecoxib", class: "NSAID", pathway: "CYP2C9" },
  { name: "Oxycodone", class: "Opioid", pathway: "CYP3A4" },
  { name: "Hydrocodone", class: "Opioid", pathway: "CYP2D6" },
  { name: "Tramadol", class: "Opioid", pathway: "CYP2D6" },

  // CARDIOVASCULAR
  { name: "Lisinopril", class: "ACE Inhibitor", pathway: "Renal" },
  { name: "Losartan", class: "ARB", pathway: "Liver" },
  { name: "Amlodipine", class: "Calcium Channel Blocker", pathway: "CYP3A4" },
  { name: "Metoprolol", class: "Beta Blocker", pathway: "CYP2D6" },
  { name: "Hydrochlorothiazide", class: "Diuretic", pathway: "Renal" },
  { name: "Furosemide", class: "Diuretic", pathway: "Renal" },
  { name: "Atorvastatin", class: "Statin", pathway: "CYP3A4" },
  { name: "Rosuvastatin", class: "Statin", pathway: "CYP2C9" },
  { name: "Simvastatin", class: "Statin", pathway: "CYP3A4" },
  { name: "Warfarin", class: "Anticoagulant", pathway: "CYP2C9" },
  { name: "Clopidogrel", class: "Antiplatelet", pathway: "CYP2C19" },

  // DIABETES & METABOLIC
  { name: "Metformin", class: "Antidiabetic", pathway: "Renal" },
  { name: "Glipizide", class: "Sulfonylurea", pathway: "CYP2C9" },
  { name: "Insulin Glargine", class: "Insulin", pathway: "None" },
  { name: "Levothyroxine", class: "Hormone", pathway: "Liver" },

  // PSYCHIATRY
  { name: "Sertraline", class: "SSRI", pathway: "CYP2C19" },
  { name: "Fluoxetine", class: "SSRI", pathway: "CYP2D6" },
  { name: "Escitalopram", class: "SSRI", pathway: "CYP2C19" },
  { name: "Alprazolam", class: "Benzodiazepine", pathway: "CYP3A4" },
  { name: "Lorazepam", class: "Benzodiazepine", pathway: "Liver" },

  // GASTROINTESTINAL
  { name: "Omeprazole", class: "PPI", pathway: "CYP2C19" },
  { name: "Pantoprazole", class: "PPI", pathway: "CYP2C19" },
  { name: "Ranitidine", class: "H2 Blocker", pathway: "Renal" },

  // RESPIRATORY & COLD (For Combo Meds)
  { name: "Diphenhydramine", class: "Antihistamine", pathway: "CYP2D6" },
  { name: "Loratadine", class: "Antihistamine", pathway: "CYP3A4" },
  { name: "Pseudoephedrine", class: "Decongestant", pathway: "Renal" },
  { name: "Phenylephrine", class: "Decongestant", pathway: "CYP3A4" },
  { name: "Dextromethorphan", class: "Antitussive", pathway: "CYP2D6" },
  { name: "Guaifenesin", class: "Expectorant", pathway: "Renal" },
  { name: "Doxylamine", class: "Antihistamine", pathway: "Liver" }
];

// --- 💊 COMPLEX MEDICINE CATALOG ---
const MEDICINE_CATALOG = [
  // COMPLEX COMBINATIONS (The interesting DBMS stuff)
  { name: "Augmentin 625mg", drugs: [{ n: "Amoxicillin", s: "500mg" }, { n: "Clavulanic Acid", s: "125mg" }] },
  { name: "Zestoretic", drugs: [{ n: "Lisinopril", s: "20mg" }, { n: "Hydrochlorothiazide", s: "12.5mg" }] },
  { name: "Percocet 5/325", drugs: [{ n: "Oxycodone", s: "5mg" }, { n: "Paracetamol", s: "325mg" }] },
  { name: "Vicodin 5/300", drugs: [{ n: "Hydrocodone", s: "5mg" }, { n: "Paracetamol", s: "300mg" }] },
  { name: "Excedrin Migraine", drugs: [{ n: "Paracetamol", s: "250mg" }, { n: "Aspirin", s: "250mg" }] }, // + Caffeine usually
  { name: "DayQuil Cold & Flu", drugs: [{ n: "Paracetamol", s: "325mg" }, { n: "Dextromethorphan", s: "10mg" }, { n: "Phenylephrine", s: "5mg" }] },
  { name: "NyQuil Severe", drugs: [{ n: "Paracetamol", s: "650mg" }, { n: "Dextromethorphan", s: "30mg" }, { n: "Doxylamine", s: "12.5mg" }] },
  { name: "Advil PM", drugs: [{ n: "Ibuprofen", s: "200mg" }, { n: "Diphenhydramine", s: "38mg" }] },
  { name: "Benadryl-D", drugs: [{ n: "Diphenhydramine", s: "25mg" }, { n: "Pseudoephedrine", s: "60mg" }] },

  // SINGLE INGREDIENT STANDARDS
  { name: "Amoxil 500mg", drugs: [{ n: "Amoxicillin", s: "500mg" }] },
  { name: "Z-Pak (Azithromycin)", drugs: [{ n: "Azithromycin", s: "250mg" }] },
  { name: "Cipro 500mg", drugs: [{ n: "Ciprofloxacin", s: "500mg" }] },
  { name: "Tylenol Extra Strength", drugs: [{ n: "Paracetamol", s: "500mg" }] },
  { name: "Advil 200mg", drugs: [{ n: "Ibuprofen", s: "200mg" }] },
  { name: "Aleve 220mg", drugs: [{ n: "Naproxen", s: "220mg" }] },
  { name: "Celebrex 200mg", drugs: [{ n: "Celecoxib", s: "200mg" }] },
  { name: "Zestril 10mg", drugs: [{ n: "Lisinopril", s: "10mg" }] },
  { name: "Cozaar 50mg", drugs: [{ n: "Losartan", s: "50mg" }] },
  { name: "Norvasc 5mg", drugs: [{ n: "Amlodipine", s: "5mg" }] },
  { name: "Lopressor 50mg", drugs: [{ n: "Metoprolol", s: "50mg" }] },
  { name: "Lasix 40mg", drugs: [{ n: "Furosemide", s: "40mg" }] },
  { name: "Lipitor 20mg", drugs: [{ n: "Atorvastatin", s: "20mg" }] },
  { name: "Crestor 10mg", drugs: [{ n: "Rosuvastatin", s: "10mg" }] },
  { name: "Zocor 40mg", drugs: [{ n: "Simvastatin", s: "40mg" }] },
  { name: "Coumadin 5mg", drugs: [{ n: "Warfarin", s: "5mg" }] },
  { name: "Plavix 75mg", drugs: [{ n: "Clopidogrel", s: "75mg" }] },
  { name: "Glucophage 500mg", drugs: [{ n: "Metformin", s: "500mg" }] },
  { name: "Lantus SoloStar", drugs: [{ n: "Insulin Glargine", s: "100 units" }] },
  { name: "Synthroid 100mcg", drugs: [{ n: "Levothyroxine", s: "100mcg" }] },
  { name: "Zoloft 50mg", drugs: [{ n: "Sertraline", s: "50mg" }] },
  { name: "Prozac 20mg", drugs: [{ n: "Fluoxetine", s: "20mg" }] },
  { name: "Lexapro 10mg", drugs: [{ n: "Escitalopram", s: "10mg" }] },
  { name: "Xanax 0.5mg", drugs: [{ n: "Alprazolam", s: "0.5mg" }] },
  { name: "Prilosec 20mg", drugs: [{ n: "Omeprazole", s: "20mg" }] },
  { name: "Claritin 10mg", drugs: [{ n: "Loratadine", s: "10mg" }] },
  { name: "Sudafed 30mg", drugs: [{ n: "Pseudoephedrine", s: "30mg" }] }
];

async function main() {
  const { faker } = await import('@faker-js/faker');
  console.log("🚀 Starting Massive Hospital Network Simulation...");

  // 1. CLEANUP
  console.log("🧹 Clearing old data...");
  // Order matters for Foreign Key constraints
  await prisma.emergencyOverride.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.alertLog.deleteMany();
  await prisma.allergy.deleteMany();
  await prisma.prescription.deleteMany();
  await prisma.medicineIngredient.deleteMany();
  await prisma.medicine.deleteMany();
  await prisma.drug.deleteMany();
  await prisma.careTeam.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.admin.deleteMany();

  const hashedPassword = await bcrypt.hash(GLOBAL_PASSWORD, 10);

  // 1.5 INIT CSV FILE
  const csvHeader = 'Type,Name/Role,Email,Password\n';
  fs.writeFileSync(CREDENTIALS_FILE, csvHeader);

  // 2. CREATE ADMIN
  await prisma.admin.create({
    data: {
      name: "System Administrator",
      email: "admin@safescript.com",
      password: hashedPassword,
      role: "SUPER_ADMIN"
    }
  });

  // LOG ADMIN
  fs.appendFileSync(CREDENTIALS_FILE, `Admin,SUPER_ADMIN,admin@safescript.com,${GLOBAL_PASSWORD}\n`);

  // 3. CREATE DRUGS & MEDICINES
  console.log("💊 Manufacturing Medicines (Complex & Simple)...");
  const drugMap = {};

  // Create Drugs
  for (const def of DRUG_DEFINITIONS) {
    const d = await prisma.drug.create({ data: { name: def.name, drugClass: def.class, metabolicPathway: def.pathway } });
    drugMap[def.name] = d.id;
  }

  // Create Medicines and Link Ingredients
  const medicineIds = [];
  for (const med of MEDICINE_CATALOG) {
    const m = await prisma.medicine.create({
      data: {
        name: med.name,
        ingredients: {
          create: med.drugs.map(d => ({
            drugId: drugMap[d.n],
            strength: d.s
          }))
        }
      }
    });
    medicineIds.push(m.id);
  }

  // 4. CREATE DOCTORS
  console.log(`👨‍⚕️ Hiring ${NUM_DOCTORS} Doctors...`);
  const doctorIds = [];

  // Dr. House (Admin Doctor)
  const house = await prisma.doctor.create({
    data: {
      name: "Dr. Gregory House",
      email: "house@jhh.edu",
      password: hashedPassword,
      specialty: "Diagnostic Medicine",
      hospital: "Johns Hopkins Hospital"
    }
  });
  doctorIds.push(house.id);
  // LOG HOUSE
  fs.appendFileSync(CREDENTIALS_FILE, `Doctor,"Dr. Gregory House (Diagnostic Medicine)",house@jhh.edu,${GLOBAL_PASSWORD}\n`);

  // Random Doctors
  for (let i = 0; i < NUM_DOCTORS - 1; i++) {
    const hospital = faker.helpers.arrayElement(HOSPITALS);
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${hospital.split(' ')[0].toLowerCase()}.edu`;

    const doc = await prisma.doctor.create({
      data: {
        name: `Dr. ${firstName} ${lastName}`,
        email: email,
        password: hashedPassword,
        specialty: faker.helpers.arrayElement(SPECIALTIES),
        hospital: hospital
      }
    });
    doctorIds.push(doc.id);

    // LOG DOCTOR
    const docSpecialty = doc.specialty;
    fs.appendFileSync(CREDENTIALS_FILE, `Doctor,"${doc.name} (${docSpecialty})",${doc.email},${GLOBAL_PASSWORD}\n`);
  }

  // 5. CREATE PATIENTS (The Population)
  console.log(`🏥 Admitting ${NUM_PATIENTS} Patients...`);

  for (let i = 0; i < NUM_PATIENTS; i++) {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@gmail.com`;
    const isAdmitted = Math.random() > 0.8;
    const hospital = isAdmitted ? faker.helpers.arrayElement(HOSPITALS) : "Home";

    // Generate Complex History with CROSS-HOSPITAL possibilities
    const prescriptionData = [];
    // 90% chance of having medication history (1-6 meds), 10% chance of none
    const hasHistory = Math.random() > 0.1;
    const numPrescriptions = hasHistory ? faker.number.int({ min: 1, max: 6 }) : 0;

    // 30% chance this patient visited multiple hospitals
    const isMultiHospitalPatient = Math.random() > 0.7;
    let assignedDoctors = [];

    if (isMultiHospitalPatient && numPrescriptions > 1) {
      // Pick doctors from 2-3 different hospitals
      const hospitalsUsed = new Set();
      while (assignedDoctors.length < Math.min(numPrescriptions, 3)) {
        const candidateDoctor = faker.helpers.arrayElement(doctorIds);
        const doctorHospital = faker.helpers.arrayElement(HOSPITALS); // Simulate different hospitals
        if (!hospitalsUsed.has(doctorHospital) || assignedDoctors.length === 0) {
          assignedDoctors.push(candidateDoctor);
          hospitalsUsed.add(doctorHospital);
        }
      }
    }

    for (let j = 0; j < numPrescriptions; j++) {
      const status = faker.helpers.arrayElement(["ACTIVE", "ACTIVE", "STOPPED", "COMPLETED"]); // Higher weight on Active
      const startDate = faker.date.past({ years: 2 });

      // Use cross-hospital doctor if available
      const prescribingDoctor = isMultiHospitalPatient && assignedDoctors.length > 0
        ? faker.helpers.arrayElement(assignedDoctors)
        : faker.helpers.arrayElement(doctorIds);

      prescriptionData.push({
        doctorId: prescribingDoctor,
        medicineId: faker.helpers.arrayElement(medicineIds),
        status: status,
        startDate: startDate,
        endDate: status === "ACTIVE" ? null : faker.date.between({ from: startDate, to: new Date() }),
        reason: status === "ACTIVE" ? "Standard treatment" : faker.helpers.arrayElement(MEDICAL_REASONS)
      });
    }

    // Generate Allergies (15% chance)
    const allergyData = [];
    if (Math.random() > 0.85) {
      const allergen = faker.helpers.arrayElement(["Penicillin", "Sulfa", "Peanuts", "Latex", "Opioids", "NSAIDs"]);
      allergyData.push({ substance: allergen, severity: "SEVERE" });
    }

    await prisma.patient.create({
      data: {
        name: `${firstName} ${lastName}`,
        email: email,
        password: hashedPassword,
        dateOfBirth: faker.date.birthdate({ min: 18, max: 90, mode: 'age' }),
        kidneyFunction: faker.helpers.arrayElement(["NORMAL", "NORMAL", "NORMAL", "LOW"]),
        liverFunction: faker.helpers.arrayElement(["NORMAL", "NORMAL", "LOW"]),
        admissionStatus: isAdmitted ? "ADMITTED" : "OUTPATIENT",
        currentLocation: hospital,
        prescriptions: { create: prescriptionData },
        allergies: { create: allergyData }
      }
    });

    // LOG PATIENT
    fs.appendFileSync(CREDENTIALS_FILE, `Patient,"${firstName} ${lastName}",${email},${GLOBAL_PASSWORD}\n`);
  }

  console.log("✅ SIMULATION COMPLETE.");
  console.log("-----------------------------------------");
  console.log("🔑 GLOBAL PASSWORD: password123");
  console.log("-----------------------------------------");
  console.log("👨‍⚕️ DOCTOR LOGIN: house@jhh.edu");
  console.log("👤 ADMIN LOGIN:  admin@safescript.com");
  console.log("🤒 PATIENT LOGIN: (Check database for random emails)");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });