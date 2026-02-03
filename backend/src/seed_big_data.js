const { PrismaClient } = require('@prisma/client');
const { faker } = require('@faker-js/faker');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const AuditLog = require('./models/AuditLog');
const connectDB = require('./config/mongo'); // Ensure this connects to Mongo

const prisma = new PrismaClient();

// CONFIGURATION
const COUNTS = {
    PATIENTS: 5000,
    DOCTORS: 100,
    PRESCRIPTIONS: 20000,
    AUDIT_LOGS: 50000
};

const BATCH_SIZE = 100; // For Prisma createMany

async function main() {
    console.log(`🚀 Starting BIG DATA Seeding Protocol...`);
    console.log(`🎯 Targets: ${COUNTS.PATIENTS} Patients, ${COUNTS.DOCTORS} Doctors, ${COUNTS.PRESCRIPTIONS} Rx, ${COUNTS.AUDIT_LOGS} Logs`);

    // Connect to Mongo
    await connectDB();

    // 0. CLEANUP (Optional - comment out if you want to append)
    // console.log("🧹 Cleaning up old simulation data...");
    // await prisma.prescription.deleteMany({});
    // await prisma.patient.deleteMany({ where: { email: { endsWith: '@sim.com' } } });
    // await prisma.doctor.deleteMany({ where: { email: { endsWith: '@sim.com' } } });

    // 1. GENERATE DOCTORS
    console.log("\n👨‍⚕️ Generating Doctors...");
    const doctors = [];
    const specialties = ["Cardiology", "Oncology", "Emergency Medicine", "General Practice", "Neurology", "Psychiatry"];
    const hospitals = ["Johns Hopkins", "Mayo Clinic", "Cleveland Clinic", "Mass General", "UCLA Health"];
    const commonPassword = await bcrypt.hash("password123", 10);

    for (let i = 0; i < COUNTS.DOCTORS; i++) {
        doctors.push({
            name: faker.person.fullName({ prefix: 'Dr.' }),
            email: `doctor_${i}_${faker.string.alphanumeric(5)}@hospital.org`,
            password: commonPassword,
            specialty: faker.helpers.arrayElement(specialties),
            hospital: faker.helpers.arrayElement(hospitals),
            yearsOfExperience: faker.number.int({ min: 1, max: 40 }),
            emergencyContact: faker.phone.number()
        });
    }

    // Bulk Insert Doctors (Sequential loop to avoid SQLite lock/createMany issues)
    for (const doc of doctors) {
        await prisma.doctor.create({ data: doc });
    }
    console.log(`✅ Indexed ${doctors.length} Doctors.`);

    // Fetch back IDs for relationships
    const allDoctors = await prisma.doctor.findMany({ select: { id: true, email: true, name: true } });

    // 2. GENERATE PATIENTS
    console.log("\n🏥 Generating Patients...");
    const patients = [];
    const conditions = ["NORMAL", "LOW", "FAILURE", "CIRRHOSIS", "FATTY"];

    for (let i = 0; i < COUNTS.PATIENTS; i++) {
        patients.push({
            name: faker.person.fullName(),
            email: `patient_${i}_${faker.string.alphanumeric(5)}@sim.com`, // Guaranteed unique logic
            password: commonPassword,
            dateOfBirth: faker.date.birthdate({ min: 18, max: 90, mode: 'age' }),
            kidneyFunction: faker.helpers.arrayElement(["NORMAL", "NORMAL", "NORMAL", "LOW", "FAILURE"]), // Weighted to normal
            liverFunction: faker.helpers.arrayElement(["NORMAL", "NORMAL", "FATTY", "CIRRHOSIS"]),
            admissionStatus: faker.helpers.arrayElement(["OUTPATIENT", "OUTPATIENT", "ADMITTED"]),
            currentLocation: `${faker.number.int({ min: 1, max: 10 })}W-${faker.number.int({ min: 100, max: 999 })}`
        });
    }

    // Process in Batches using $transaction
    for (let i = 0; i < patients.length; i += BATCH_SIZE) {
        const batch = patients.slice(i, i + BATCH_SIZE);
        await prisma.$transaction(
            batch.map(p => prisma.patient.create({ data: p }))
        );
        process.stdout.write(`\r✅ Inserted ${Math.min(i + BATCH_SIZE, patients.length)}/${COUNTS.PATIENTS} Patients...`);
    }
    console.log("\n✅ Patients Complete.");

    const allPatients = await prisma.patient.findMany({ select: { id: true, email: true, name: true } });
    const allMedicines = await prisma.medicine.findMany({ select: { id: true } });

    if (allMedicines.length === 0) {
        throw new Error("❌ No medicines found! Run seed_full_formulary.js first.");
    }

    // 3. GENERATE PRESCRIPTIONS (History)
    console.log("\n💊 Generating Prescription History...");
    const prescriptions = [];

    for (let i = 0; i < COUNTS.PRESCRIPTIONS; i++) {
        const status = faker.helpers.arrayElement(["ACTIVE", "COMPLETED", "STOPPED", "ACTIVE"]);
        const startDate = faker.date.past({ years: 2 });
        const duration = faker.number.int({ min: 7, max: 90 });
        const endDate = status === "ACTIVE" ? null : new Date(startDate.getTime() + (duration * 24 * 60 * 60 * 1000));

        prescriptions.push({
            doctorId: faker.helpers.arrayElement(allDoctors).id,
            patientId: faker.helpers.arrayElement(allPatients).id,
            medicineId: faker.helpers.arrayElement(allMedicines).id,
            status: status,
            startDate: startDate,
            endDate: endDate,
            reason: faker.lorem.sentence(),
            dosage: "1 tab",
            frequency: "Daily",
            duration: duration
        });
    }

    for (let i = 0; i < prescriptions.length; i += BATCH_SIZE) {
        const batch = prescriptions.slice(i, i + BATCH_SIZE);
        await prisma.$transaction(
            batch.map(rx => prisma.prescription.create({ data: rx }))
        );
        process.stdout.write(`\r✅ Prescribed ${Math.min(i + BATCH_SIZE, prescriptions.length)}/${COUNTS.PRESCRIPTIONS} Rx...`);
    }
    console.log("\n✅ Prescriptions Complete.");

    // 4. GENERATE AUDIT LOGS (NoSQL)
    console.log("\n📜 Generating MongoDB Audit Logs...");
    const logs = [];
    const risks = ["SAFE", "WARNING", "BLOCK", "SAFE", "SAFE"];

    for (let i = 0; i < COUNTS.AUDIT_LOGS; i++) {
        const doc = faker.helpers.arrayElement(allDoctors);
        const pat = faker.helpers.arrayElement(allPatients);
        const status = faker.helpers.arrayElement(risks);

        logs.push({
            timestamp: faker.date.recent({ days: 60 }),
            doctorId: doc.id,
            patientId: pat.id,
            medicineId: faker.helpers.arrayElement(allMedicines).id,
            status: status,
            payload: {
                input: { dosage: "Standard" },
                analysis: { riskScore: faker.number.int({ min: 0, max: 100 }) },
                forced: status === "WARNING"
            },
            metadata: {
                clientIp: faker.internet.ipv4(),
                userAgent: faker.internet.userAgent()
            }
        });
    }

    // Mongoose insertMany is efficient
    try {
        // Chunk it for Mongo too (limit BSON size)
        const MONGO_BATCH = 1000;
        for (let i = 0; i < logs.length; i += MONGO_BATCH) {
            const batch = logs.slice(i, i + MONGO_BATCH);
            await AuditLog.insertMany(batch);
            process.stdout.write(`\r✅ Logged ${Math.min(i + MONGO_BATCH, logs.length)}/${COUNTS.AUDIT_LOGS} Events...`);
        }
        console.log("\n✅ Audit Logs Complete.");
    } catch (e) {
        console.error("\n❌ Mongo Error:", e.message);
    }

    // 5. EXPORT CREDENTIALS TO CSV
    console.log("\n🔓 Generating 'user_cred.csv'...");
    const csvHeader = "Type,Name,Email,Password,Role/Condition\n";
    let csvContent = csvHeader;

    // Add 5 Doctors
    allDoctors.slice(0, 5).forEach(d => {
        csvContent += `Doctor,${d.name},${d.email},password123,Specialty: ${d.specialty}\n`;
    });

    // Add 5 Patients
    allPatients.slice(0, 5).forEach(p => {
        csvContent += `Patient,${p.name},${p.email},password123,ID: ${p.id}\n`;
    });

    fs.writeFileSync('../../user_cred.csv', csvContent); // Root directory
    console.log("✅ Created user_cred.csv in project root.");

}

main()
    .catch(e => console.error(e))
    .finally(async () => {
        await prisma.$disconnect();
        mongoose.connection.close();
    });
