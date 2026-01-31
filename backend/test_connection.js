// test_connection.js
async function testSystem() {
  const BASE_URL = 'http://localhost:3000';

  console.log("🔍 1. Fetching Sarah's ID...");
  const patientsResponse = await fetch(`${BASE_URL}/patients`);
  const patients = await patientsResponse.json();
  const sarah = patients.find(p => p.name.includes("Sarah"));

  if (!sarah) {
    console.error("❌ Could not find Sarah! Did you seed the database?");
    return;
  }
  console.log(`   ✅ Found Sarah (ID: ${sarah.id})`);

  // We need a valid Doctor ID. Sarah already has a prescription, let's grab the doctor from there.
  const doctorId = sarah.prescriptions[0].doctorId;
  console.log(`   ✅ Found a valid Doctor (ID: ${doctorId})`);

  console.log("\n🔍 2. Fetching Drug ID for 'Simvastatin'...");
  const drugsResponse = await fetch(`${BASE_URL}/drugs`);
  const drugs = await drugsResponse.json();
  const simvastatin = drugs.find(d => d.name === "Simvastatin");

  if (!simvastatin) {
    console.error("❌ Could not find Simvastatin!");
    return;
  }
  console.log(`   ✅ Found Simvastatin (ID: ${simvastatin.id})`);

  console.log("\n🚀 3. SENDING PRESCRIPTION REQUEST...");
  console.log("   (This should trigger the AI Warning because Sarah takes Isotretinoin)");

  const prescriptionResponse = await fetch(`${BASE_URL}/prescribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      patientId: sarah.id,
      doctorId: doctorId,
      drugId: simvastatin.id
    })
  });

  const result = await prescriptionResponse.json();

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("🚦 RESULT FROM SERVER:");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(JSON.stringify(result, null, 2));
}

testSystem();