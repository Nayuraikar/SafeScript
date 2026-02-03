const axios = require('axios');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const doctor = await prisma.doctor.findFirst();
    if (!doctor) {
        console.log("No doctor found.");
        return;
    }
    console.log(`Testing with Doctor ID: ${doctor.id} (Exp: ${doctor.yearsOfExperience})`);

    try {
        const res = await axios.post('http://localhost:3000/analyze-override', {
            doctorId: doctor.id,
            justification: "Patient is in critical condition and has a known allergy to the alternative medication. This is the only viable option for immediate survival.",
            patientCondition: "Life-threatening"
        });
        console.log("AI Result:", JSON.stringify(res.data, null, 2));
    } catch (e) {
        console.error(e.response?.data || e.message);
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
