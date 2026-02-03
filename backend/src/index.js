const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const axios = require('axios');
const { exec } = require('child_process');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { startScheduler, retrainModel } = require('./scheduler');
const connectDB = require('./config/mongo');
const AuditLog = require('./models/AuditLog');

const app = express();
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

// Initialize AI retraining scheduler
startScheduler();
// Initialize MongoDB
connectDB();

// ---------------------------------------------------------
// 📚 INTERACTION DATABASE (Critical Known Rules)
// ---------------------------------------------------------
// Real-world medical interactions for safety checking
const KNOWN_INTERACTIONS = [
  // === Blood Pressure Medications ===
  {
    drugA: "Phenylephrine",
    drugB: "Lisinopril",
    risk: "MODERATE",
    reason: "Decongestant can raise blood pressure and reduce effectiveness of BP medication."
  },
  {
    drugA: "Phenylephrine",
    drugB: "Atorvastatin",
    risk: "MODERATE",
    reason: "Both can increase blood pressure. Monitor closely."
  },
  {
    drugA: "Phenylephrine",
    drugB: "Warfarin",
    risk: "MODERATE",
    reason: "Decongestants may reduce the effect of blood thinners."
  },

  // === SSRI Antidepressants ===
  {
    drugA: "Dextromethorphan",
    drugB: "Escitalopram",
    risk: "MODERATE",
    reason: "Risk of serotonin syndrome. Monitor for confusion, agitation, rapid heart rate."
  },
  {
    drugA: "Dextromethorphan",
    drugB: "Sertraline",
    risk: "MODERATE",
    reason: "Risk of serotonin syndrome. Avoid combination if possible."
  },
  {
    drugA: "Tramadol",
    drugB: "Escitalopram",
    risk: "SEVERE",
    reason: "HIGH RISK: Serotonin syndrome. Consider alternative pain relief."
  },

  // === NSAIDs (Naproxen/Aleve, Ibuprofen) ===
  {
    drugA: "Naproxen",
    drugB: "Warfarin",
    risk: "SEVERE",
    reason: "Increased bleeding risk. Monitor INR closely."
  },
  {
    drugA: "Naproxen",
    drugB: "Lisinopril",
    risk: "MODERATE",
    reason: "NSAIDs can reduce effectiveness of blood pressure medications."
  },
  {
    drugA: "Ibuprofen",
    drugB: "Warfarin",
    risk: "SEVERE",
    reason: "Increased bleeding risk. Use with extreme caution."
  },
  {
    drugA: "Ibuprofen",
    drugB: "Aspirin",
    risk: "MODERATE",
    reason: "Increased GI bleeding risk. Consider alternative."
  },

  // === Liver Metabolism ===
  {
    drugA: "Acetaminophen",
    drugB: "Isotretinoin",
    risk: "MINOR",
    reason: "Both metabolized by liver. Avoid alcohol."
  },
  {
    drugA: "Paracetamol",
    drugB: "Isotretinoin",
    risk: "MINOR",
    reason: "Both metabolized by liver. Monitor liver function."
  },

  // === Sedatives & CNS Depressants ===
  {
    drugA: "Hydrocodone",
    drugB: "Alprazolam",
    risk: "SEVERE",
    reason: "Dangerous combination. Respiratory depression risk."
  },
  {
    drugA: "Oxycodone",
    drugB: "Lorazepam",
    risk: "SEVERE",
    reason: "Increased sedation and respiratory depression."
  },
  {
    drugA: "Codeine",
    drugB: "Diphenhydramine",
    risk: "MODERATE",
    reason: "Increased drowsiness and sedation."
  },

  // === Anticoagulants ===
  {
    drugA: "Warfarin",
    drugB: "Aspirin",
    risk: "SEVERE",
    reason: "Significantly increased bleeding risk."
  },
  {
    drugA: "Warfarin",
    drugB: "Clopidogrel",
    risk: "SEVERE",
    reason: "Major bleeding risk. Requires specialist monitoring."
  },

  // === Diabetes Medications ===
  {
    drugA: "Insulin",
    drugB: "Metformin",
    risk: "MODERATE",
    reason: "Risk of hypoglycemia. Monitor blood sugar closely."
  },
  {
    drugA: "Glipizide",
    drugB: "Metformin",
    risk: "MODERATE",
    reason: "Combined hypoglycemic effect. Monitor glucose levels."
  }
];

// ---------------------------------------------------------
// 1. THE "MATRIX CHECK" PRESCRIPTION ROUTE
// ---------------------------------------------------------
app.post('/prescribe', async (req, res) => {
  const { doctorId, patientId, medicineId, checkOnly } = req.body;

  try {
    // 1. FETCH DATA
    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      include: {
        allergies: true,
        prescriptions: {
          where: { status: "ACTIVE" }, // Only check active meds
          include: {
            medicine: { include: { ingredients: { include: { drug: true } } } }
          }
        }
      }
    });

    const newMedicine = await prisma.medicine.findUnique({
      where: { id: medicineId },
      include: { ingredients: { include: { drug: true } } }
    });

    if (!patient || !newMedicine) return res.status(404).json({ error: "Not found" });

    // 2. INITIALIZE ANALYSIS
    let globalStatus = "SAFE_CHECK";
    let analysisReport = []; // Stores the per-ingredient breakdown

    // --- 🧪 INITIALIZE REPORT WITH INGREDIENTS ---
    for (const ingredient of newMedicine.ingredients) {
      analysisReport.push({
        name: ingredient.drug.name,
        status: "SAFE",
        interactions: []
      });
    }

    // --- 🛑 ALLERGY CHECK ---
    for (const ingredient of newMedicine.ingredients) {
      const drug = ingredient.drug;
      const reportItem = analysisReport.find(i => i.name === drug.name);

      for (const allergy of patient.allergies) {
        if (allergy.substance.toLowerCase().includes(drug.name.toLowerCase()) ||
          allergy.substance.toLowerCase().includes(drug.drugClass.toLowerCase())) {

          reportItem.status = "WARNING";
          reportItem.interactions.push({
            conflict: "Allergy",
            risk: "CRITICAL",
            source: "Allergy Database",
            reason: `Patient has a known allergy to ${allergy.substance}.`,
            confidence: 100
          });
          globalStatus = "WARNING";
        }
      }
    }

    // --- 🧪 THE MATRIX CHECK (Ingredient-specific Checks & AI) ---
    for (const newIng of newMedicine.ingredients) {
      const newDrug = newIng.drug;
      const ingredientResult = analysisReport.find(i => i.name === newDrug.name);

      // A. COMPLIANCE CHECK: Organ Function (Once per Ingredient)
      // Check if THIS new drug clashes with patient's known physiology

      // Kidney Check
      if (patient.kidneyFunction !== "NORMAL" && newDrug.metabolicPathway === "Renal") {
        ingredientResult.status = "WARNING";
        ingredientResult.interactions.push({
          conflict: "Renal Function",
          risk: "MODERATE",
          source: "Clinical Protocol",
          reason: `Patient has ${patient.kidneyFunction} kidney function, but ${newDrug.name} requires separate Renal clearance.`,
          confidence: 100
        });
        globalStatus = "WARNING";
      }

      // Liver Check
      if (patient.liverFunction !== "NORMAL" && newDrug.metabolicPathway === "Liver") {
        ingredientResult.status = "WARNING";
        ingredientResult.interactions.push({
          conflict: "Liver Function",
          risk: "MODERATE",
          source: "Clinical Protocol",
          reason: `Patient has ${patient.liverFunction} liver function, but ${newDrug.name} requires Liver metabolism.`,
          confidence: 100
        });
        globalStatus = "WARNING";
      }

      // B. INTERACTION CHECK: Loop Through Active Regimen
      for (const prescription of patient.prescriptions) {

        // Loop 3: Each Ingredient in the ACTIVE Prescription
        for (const currentIng of prescription.medicine.ingredients) {
          const currentDrug = currentIng.drug;

          // A. CHECK DATABASE (Deterministic)
          const knownRule = KNOWN_INTERACTIONS.find(r =>
            (r.drugA === newDrug.name && r.drugB === currentDrug.name) ||
            (r.drugB === newDrug.name && r.drugA === currentDrug.name)
          );

          if (knownRule) {
            if (knownRule.risk === "SEVERE") {
              ingredientResult.status = "CRITICAL";
            } else {
              ingredientResult.status = knownRule.risk === "MINOR" ? "MINOR" : "WARNING";
            }
            ingredientResult.interactions.push({
              conflict: currentDrug.name,
              risk: knownRule.risk,
              source: "Database",
              reason: knownRule.reason,
              confidence: 100
            });
            globalStatus = "WARNING";
          }

          // B. CHECK DETAILED MEDICAL CONDITIONS (Logic + AI)
          else {
            // 2. REAL AI Check (Pathway Overload & Clinical Context)
            try {
              // Map database labels to AI expected labels
              const aiLiver = patient.liverFunction === "LOW" ? "FATTY" :
                (patient.liverFunction === "NORMAL" ? "NORMAL" : "CIRRHOSIS");
              const aiKidney = patient.kidneyFunction === "LOW" ? "LOW" :
                (patient.kidneyFunction === "NORMAL" ? "NORMAL" : "FAILURE");

              const aiPayload = {
                age: Math.floor((new Date() - new Date(patient.dateOfBirth)) / (365.25 * 24 * 60 * 60 * 1000)),
                kidney: aiKidney,
                liver: aiLiver,
                admitted: patient.admissionStatus === "ADMITTED" ? "Admitted" : "Outpatient",
                drugA_class: newDrug.drugClass,
                pathwayA: newDrug.metabolicPathway,
                doseA: "MEDIUM", // Default for now
                drugB_class: currentDrug.drugClass,
                pathwayB: currentDrug.metabolicPathway,
                doseB: "MEDIUM"
              };

              const aiRes = await axios.post('http://localhost:8000/predict', aiPayload);
              const aiData = aiRes.data;

              if (aiData.prediction !== "SAFE" && aiData.prediction !== "UNKNOWN") {
                ingredientResult.status = aiData.prediction === "SEVERE" ? "CRITICAL" : "MINOR";
                ingredientResult.interactions.push({
                  conflict: currentDrug.name,
                  risk: aiData.prediction,
                  source: "AI Service",
                  reason: aiData.reason,
                  confidence: aiData.confidence
                });
                globalStatus = "WARNING";
              }
            } catch (aiErr) {
              console.error("AI Service Error:", aiErr.message);
              // Fallback logic for pathway overload
              if (newDrug.metabolicPathway === "Liver" && currentDrug.metabolicPathway === "Liver") {
                ingredientResult.status = ingredientResult.status === "SAFE" ? "MINOR" : ingredientResult.status;
                ingredientResult.interactions.push({
                  conflict: currentDrug.name,
                  risk: "MINOR",
                  source: "Clinical Protocol (AI Offline)",
                  reason: "Both drugs burden the liver."
                });
              }
            }
          }
        }
      }
    }

    // 3. FINALIZE RESPONSE

    // ---------------------------------------------------------
    // 📝 MONGODB AUDIT LOG (Digital Twin)
    // ---------------------------------------------------------
    try {
      await AuditLog.create({
        doctorId,
        patientId,
        medicineId,
        status: globalStatus === "SAFE_CHECK" ? "SAFE" : "WARNING",
        payload: {
          input: req.body,
          analysis: analysisReport,
          forced: !!req.body.force
        },
        metadata: {
          clientIp: req.ip,
          userAgent: req.get('User-Agent')
        }
      });
    } catch (err) {
      console.error("❌ Failed to create Audit Log:", err.message);
      // Non-blocking: We continue even if Mongo fails
    }

    // If checking, return the detailed report.
    if (checkOnly) {
      // Log warning if exists
      if (globalStatus === "WARNING") {
        await prisma.alertLog.create({
          data: {
            doctorId, patientId, medicineId,
            status: "WARNING",
            riskType: "INTERACTION",
            description: "Multi-drug interaction detected"
          }
        });
      } else {
        await prisma.alertLog.create({
          data: { doctorId, patientId, medicineId, status: "SAFE", riskType: "NONE", description: "Clear" }
        });
      }

      return res.json({
        status: globalStatus === "WARNING" ? "WARNING" : "SAFE_CHECK",
        breakdown: analysisReport,
        alerts: analysisReport.filter(i => i.status !== "SAFE") // Backwards compatibility for UI
      });
    }

    // --- SAVE PRESCRIPTION ---
    const { dosage, frequency, duration } = req.body;

    // Calculate end date if duration provided
    const endDate = duration
      ? new Date(Date.now() + duration * 24 * 60 * 60 * 1000)
      : null;

    const newPrescription = await prisma.prescription.create({
      data: {
        doctorId, patientId, medicineId,
        status: "ACTIVE",
        startDate: new Date(),
        endDate,
        reason: "Standard treatment",
        dosage: dosage || null,
        frequency: frequency || "Once daily",
        duration: duration || null
      },
      include: {
        medicine: { include: { ingredients: { include: { drug: true } } } },
        doctor: true,
        patient: true
      }
    });

    // ========== CROSS-DOCTOR NOTIFICATIONS ==========
    // Find other doctors treating this patient
    const otherDoctorPrescriptions = await prisma.prescription.findMany({
      where: {
        patientId: patientId,
        doctorId: { not: doctorId },
        status: "ACTIVE"
      },
      include: { doctor: true, medicine: { include: { ingredients: { include: { drug: true } } } } },
      distinct: ['doctorId']
    });

    const notifiedDoctors = new Set();

    for (const otherRx of otherDoctorPrescriptions) {
      if (notifiedDoctors.has(otherRx.doctorId)) continue;
      notifiedDoctors.add(otherRx.doctorId);

      // Check for conflicts between new prescription and existing ones
      const hasConflict = analysisReport.some(item => item.status !== "SAFE");

      // Create notification
      await prisma.notification.create({
        data: {
          recipientId: otherRx.doctorId,
          senderId: doctorId,
          type: hasConflict ? "CONFLICT_WARNING" : "NEW_PRESCRIPTION",
          priority: hasConflict ? "HIGH" : "NORMAL",
          title: hasConflict
            ? `⚠️ Drug Interaction Alert - Shared Patient`
            : `New Prescription for Shared Patient`,
          message: hasConflict
            ? `Your ${otherRx.medicine.name} may interact with the new ${newPrescription.medicine.name} prescribed for ${newPrescription.patient.name}.`
            : `Dr. ${newPrescription.doctor.name} prescribed ${newPrescription.medicine.name} to ${newPrescription.patient.name}.`,
          patientId: patientId,
          prescriptionId: newPrescription.id
        }
      });
    }

    return res.json({ status: "SUCCESS", prescription: newPrescription });

  } catch (error) {
    console.error("❌ PRESCRIPTION ERROR:", error);
    res.status(500).json({
      error: error.message || "Server Error",
      details: error.stack,
      type: error.name
    });
  }
});

// ---------------------------------------------------------
// 2. ANALYTICS (REAL DATA & DYNAMIC ACCURACY)
// ---------------------------------------------------------
app.get('/analytics/stats', async (req, res) => {
  try {
    // 1. Aggregate Audit Logs (The Big Data)
    const logs = await AuditLog.aggregate([
      {
        $facet: {
          "statusCounts": [
            { $group: { _id: "$status", count: { $sum: 1 } } }
          ],
          "riskByHour": [
            {
              $group: {
                _id: { $hour: "$timestamp" },
                count: { $sum: 1 },
                riskScore: { $avg: "$payload.analysis.riskScore" }
              }
            },
            { $sort: { _id: 1 } }
          ],
          "topDangerousDrugs": [
            { $match: { status: { $in: ["WARNING", "BLOCK", "CRITICAL"] } } },
            { $group: { _id: "$medicineId", count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 }
          ]
        }
      }
    ]);

    const stats = logs[0];

    // Resolve Medicine Names (Mongo only has IDs)
    const topDrugIds = stats.topDangerousDrugs.map(d => d._id);
    const medicines = await prisma.medicine.findMany({
      where: { id: { in: topDrugIds } },
      select: { id: true, name: true }
    });

    const enrichedDrugs = stats.topDangerousDrugs.map(d => ({
      name: medicines.find(m => m.id === d._id)?.name || "Unknown",
      count: d.count
    }));

    // 2. Format Status Counts
    const statusMap = stats.statusCounts.reduce((acc, curr) => {
      acc[curr._id] = curr.count;
      return acc;
    }, { SAFE: 0, WARNING: 0, BLOCK: 0 });

    res.json({
      totalLogs: statusMap.SAFE + statusMap.WARNING + statusMap.BLOCK,
      blockRate: ((statusMap.BLOCK / (statusMap.SAFE + statusMap.WARNING + statusMap.BLOCK)) * 100).toFixed(1),
      statusDistribution: [
        { name: "Safe", value: statusMap.SAFE, fill: "#10b981" },
        { name: "Warning", value: statusMap.WARNING, fill: "#f59e0b" },
        { name: "Blocked", value: statusMap.BLOCK, fill: "#ef4444" }
      ],
      riskByHour: stats.riskByHour.map(h => ({ hour: h._id, interactions: h.count })),
      topRiskyDrugs: enrichedDrugs
    });

  } catch (error) {
    console.error("Analytics Aggregation Failed:", error);
    res.status(500).json({ error: "Failed to generate analytics" });
  }
});

app.get('/analytics/global', async (req, res) => {
  try {
    const blockedCount = await prisma.alertLog.count({ where: { status: "BLOCK" } });
    const warningCount = await prisma.alertLog.count({ where: { status: "WARNING" } });
    const totalPrescriptions = await prisma.prescription.count();
    const totalFeedback = await prisma.feedback.count();
    const corrections = await prisma.feedback.count({ where: { doctorCorrection: "SAFE" } });

    let accuracy = 100;
    if (warningCount > 0) {
      const errorRate = (corrections / warningCount) * 100;
      accuracy = Math.round(100 - errorRate);
    }

    // Fetch real historical performance from ModelVersion table
    const versions = await prisma.modelVersion.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, accuracy: true, version: true }
    });

    const accuracyTrend = versions.length > 0
      ? versions.map(v => ({
        month: `${new Date(v.createdAt).toLocaleDateString('en-US', { month: 'short' })} (${v.version})`,
        value: Math.round(v.accuracy * 100)
      })).reverse()
      : [{
        month: new Date().toLocaleDateString('en-US', { month: 'short' }),
        value: accuracy
      }];

    const recentRisks = await prisma.feedback.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: { drugA: true, drugB: true, aiPrediction: true }
    });

    res.json({
      totalPrescriptions,
      totalFeedback,
      alertsGenerated: warningCount,
      blockedCount: blockedCount,
      accuracyTrend,
      recentRisks,
      estimatedLivesSaved: blockedCount + Math.floor(warningCount * 0.3)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Analytics Error" });
  }
});

// ---------------------------------------------------------
// 3. UTILITIES & RETRAINING (With Versioning)
// ---------------------------------------------------------
app.post('/retrain', async (req, res) => {
  console.log("🔄 Manual AI Retraining Requested...");

  try {
    const result = await retrainModel("MANUAL");

    if (result.success) {
      res.json({
        message: `✅ AI Retrained Successfully!`,
        version: result.version,
        accuracy: `${(result.accuracy * 100).toFixed(2)}%`,
        trainingSize: result.trainingSize,
        feedbackCount: result.feedbackCount
      });
    } else {
      res.json({
        message: `⚠️ ${result.reason}`,
        details: result
      });
    }
  } catch (error) {
    res.status(500).json({ error: "Retraining failed", message: error.message });
  }
});

app.post('/feedback', async (req, res) => {
  try {
    const { doctorId, drugA, drugB, aiPrediction, doctorCorrection, reason,
      patientAge, kidneyFunction, liverFunction, isAdmitted } = req.body;

    const feedback = await prisma.feedback.create({
      data: {
        doctorId,
        drugA,
        drugB,
        aiPrediction,
        doctorCorrection,
        reason,
        // Save Context
        patientAge: patientAge || 0,
        kidneyFunction: kidneyFunction || "UNKNOWN",
        liverFunction: liverFunction || "UNKNOWN",
        isAdmitted: isAdmitted || false,

        usedForRetraining: false
      }
    });

    res.json({ status: "SUCCESS", feedback });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/feedback', async (req, res) => {
  const feedbacks = await prisma.feedback.findMany();
  res.json(feedbacks);
});

// Get model version info
app.get('/model-versions', async (req, res) => {
  try {
    const versions = await prisma.modelVersion.findMany({
      orderBy: { createdAt: 'desc' }
    });

    const activeModel = versions.find(v => v.isActive);
    const unusedFeedback = await prisma.feedback.count({
      where: { usedForRetraining: false }
    });

    res.json({
      currentVersion: activeModel,
      allVersions: versions,
      unusedFeedbackCount: unusedFeedback,
      nextScheduledRetrain: "1st of next month at 00:00 UTC"
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch model versions" });
  }
});

// ---------------------------------------------------------
// 4. DATA FETCHING ROUTES
// ---------------------------------------------------------
app.get('/doctors', async (req, res) => {
  const doctors = await prisma.doctor.findMany();
  res.json(doctors);
});

app.get('/patients/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const patient = await prisma.patient.findUnique({
      where: { id },
      include: {
        prescriptions: {
          include: {
            medicine: { include: { ingredients: { include: { drug: true } } } },
            doctor: true
          },
          orderBy: { createdAt: 'desc' }
        },
        notifications: {
          where: { isRead: false },
          orderBy: { createdAt: 'desc' }
        },
        careTeam: {
          include: { doctor: true }
        }
      }
    });

    if (!patient) return res.status(404).json({ error: "Patient not found" });

    res.json(patient);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch patient profile" });
  }
});

app.get('/patients', async (req, res) => {
  const patients = await prisma.patient.findMany({ include: { prescriptions: { include: { doctor: true, medicine: { include: { ingredients: { include: { drug: true } } } } } } } });
  res.json(patients);
});

// ---------------------------------------------------------
// APPOINTMENT SCHEDULING
// ---------------------------------------------------------

app.post('/appointments', async (req, res) => {
  try {
    const { patientId, doctorId, date, time } = req.body;

    const appointmentDate = new Date(`${date}T${time}`);

    // 1. Update Patient nextAppointment
    await prisma.patient.update({
      where: { id: patientId },
      data: { nextAppointment: appointmentDate }
    });

    // 2. Create Notification for Doctor
    const patient = await prisma.patient.findUnique({ where: { id: patientId } });

    await prisma.notification.create({
      data: {
        recipientId: doctorId,
        senderId: null, // System/Patient
        type: "APPOINTMENT",
        priority: "NORMAL",
        title: "New Appointment Request",
        message: `${patient.name} has scheduled an appointment for ${date} at ${time}.`,
        patientId: patientId
      }
    });

    res.json({ status: "SUCCESS", message: "Appointment scheduled and care team notified." });
  } catch (error) {
    console.error("Failed to schedule appointment:", error);
    res.status(500).json({ error: "Failed to schedule appointment" });
  }
});

app.get('/medicines', async (req, res) => {
  const meds = await prisma.medicine.findMany({ include: { ingredients: { include: { drug: true } } } });
  res.json(meds);
});

// NEW: Get ingredients for a specific medicine (Deconstructor)
app.get('/medicines/:id/ingredients', async (req, res) => {
  try {
    const { id } = req.params;
    const medicine = await prisma.medicine.findUnique({
      where: { id },
      include: {
        ingredients: {
          include: {
            drug: true // Get the active ingredient details
          }
        }
      }
    });

    if (!medicine) return res.status(404).json({ error: "Medicine not found" });

    res.json(medicine);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch medicine ingredients" });
  }
});

// NEW: AI Override Analysis (Heuristic "Random Forest" Simulation)
app.post('/analyze-override', async (req, res) => {
  try {
    const { doctorId, justification, patientCondition } = req.body;

    // 1. Fetch Doctor Profile (Experience Factor)
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) return res.status(404).json({ error: "Doctor not found" });

    let score = 50; // Base score
    const factors = [];

    // FACTOR 1: Experience (+2 per year, max +30)
    const expBonus = Math.min(doctor.yearsOfExperience * 2, 30);
    score += expBonus;
    factors.push({ name: "Doctor Experience", impact: `+${expBonus}%` });

    // FACTOR 2: Condition Severity
    if (patientCondition === "Life-threatening") {
      score += 15; // High stakes = High necessity = Higher "AI Approval" chance if justified
      factors.push({ name: "Critical Necessity", impact: "+15%" });
    } else if (patientCondition === "Urgent") {
      score += 5;
      factors.push({ name: "Urgency", impact: "+5%" });
    }

    // FACTOR 3: Justification Quality (Heuristic: Length & Keywords)
    if (justification.length > 50) {
      score += 10;
      factors.push({ name: "Detailed Justification", impact: "+10%" });
    } else if (justification.length < 10) {
      score -= 20; // Too short -> Suspicious
      factors.push({ name: "insufficient Detail", impact: "-20%" });
    }

    // Cap Score
    score = Math.min(Math.max(score, 0), 98);

    // Determine Confidence Label
    let confidence = "Low";
    if (score >= 80) confidence = "High";
    else if (score >= 50) confidence = "Medium";

    // Simulate Processing Delay for "AI Effect"
    setTimeout(() => {
      res.json({
        score,
        confidence,
        factors
      });
    }, 1500);

  } catch (error) {
    console.error("AI Analysis Failed:", error);
    res.status(500).json({ error: "Analysis failed" });
  }
});

// ---------------------------------------------------------
// 5. PATIENT MOVEMENT (Discharge & Transfer)
// ---------------------------------------------------------
app.post('/manage-patient-status', async (req, res) => {
  const { patientId, action, payload } = req.body;

  try {
    let updateData = {};

    if (action === "DISCHARGE") {
      updateData = { admissionStatus: "OUTPATIENT", currentLocation: "Home" };
      if (payload.medsToStop && payload.medsToStop.length > 0) {
        await prisma.prescription.updateMany({
          where: { id: { in: payload.medsToStop }, status: "ACTIVE" },
          data: { status: "STOPPED", endDate: new Date(), reason: "Stopped upon discharge" }
        });
      }
    }
    else if (action === "TRANSFER") {
      updateData = { admissionStatus: "ADMITTED", currentLocation: payload.location };
    }
    else if (action === "ADMIT") {
      updateData = { admissionStatus: "ADMITTED", currentLocation: payload.location };
    }

    const updatedPatient = await prisma.patient.update({
      where: { id: patientId },
      data: updateData
    });
    res.json({ status: "SUCCESS", patient: updatedPatient });
  } catch (error) {
    res.status(500).json({ error: "Failed to update status" });
  }
});

// ---------------------------------------------------------
// 6. EMERGENCY OVERRIDE PROTOCOL
// ---------------------------------------------------------

// Submit an emergency override request
app.post('/emergency-override', async (req, res) => {
  const { prescriptionId, doctorId, justification, patientCondition, alternativesConsidered } = req.body;

  try {
    const override = await prisma.emergencyOverride.create({
      data: {
        prescriptionId,
        doctorId,
        justification,
        patientCondition,
        alternativesConsidered: alternativesConsidered || "None documented",
        approvalStatus: "PENDING"
      },
      include: {
        doctor: true,
        prescription: {
          include: {
            patient: true,
            medicine: true
          }
        }
      }
    });

    res.json({ status: "SUCCESS", override });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create emergency override" });
  }
});

// Get all emergency overrides (for admin review)
app.get('/emergency-overrides', async (req, res) => {
  try {
    const overrides = await prisma.emergencyOverride.findMany({
      include: {
        doctor: true,
        supervisor: true,
        prescription: {
          include: {
            patient: true,
            medicine: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(overrides);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch overrides" });
  }
});

// ---------------------------------------------------------
// 8. ADMIN: SECURITY LOGS & SYSTEM SETTINGS
// ---------------------------------------------------------

// Get aggregated security logs
app.get('/admin/logs', async (req, res) => {
  try {
    const alertLogs = await prisma.alertLog.findMany({
      take: 50,
      orderBy: { createdAt: 'desc' },
    });

    const overrides = await prisma.emergencyOverride.findMany({
      take: 50,
      orderBy: { createdAt: 'desc' },
      include: { doctor: true, prescription: { include: { medicine: true } } }
    });

    // Aggregate and sort by date
    const combined = [
      ...alertLogs.map(l => ({ ...l, type: 'ALERT', timestamp: l.createdAt })),
      ...overrides.map(o => ({
        ...o,
        type: 'OVERRIDE',
        timestamp: o.createdAt,
        description: `Emergency Override: ${o.prescription.medicine.name}`,
        status: o.approvalStatus
      }))
    ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.json(combined.slice(0, 100));
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch security logs" });
  }
});

// System Settings Management
const SETTINGS_PATH = './src/config/settings.json';

app.get('/admin/settings', (req, res) => {
  try {
    const data = fs.readFileSync(SETTINGS_PATH, 'utf8');
    res.json(JSON.parse(data));
  } catch (error) {
    res.status(500).json({ error: "Failed to read settings" });
  }
});

app.post('/admin/settings', (req, res) => {
  try {
    const newSettings = req.body;
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(newSettings, null, 2));
    res.json({ status: "SUCCESS", settings: newSettings });
  } catch (error) {
    res.status(500).json({ error: "Failed to update settings" });
  }
});

// Review an emergency override (approve/reject)
app.post('/review-override', async (req, res) => {
  const { overrideId, supervisorId, approvalStatus, reviewNotes } = req.body;

  try {
    const override = await prisma.emergencyOverride.update({
      where: { id: overrideId },
      data: {
        supervisorId,
        approvalStatus, // "APPROVED" or "REJECTED"
        reviewedAt: new Date(),
        reviewNotes
      },
      include: {
        doctor: true,
        supervisor: true
      }
    });

    res.json({ status: "SUCCESS", override });
  } catch (error) {
    res.status(500).json({ error: "Failed to review override" });
  }
});

// Get hospitals list with doctor counts
app.get('/hospitals', async (req, res) => {
  try {
    const doctors = await prisma.doctor.findMany();
    const hospitalMap = {};

    doctors.forEach(doc => {
      if (!hospitalMap[doc.hospital]) {
        hospitalMap[doc.hospital] = { name: doc.hospital, doctorCount: 0, doctors: [] };
      }
      hospitalMap[doc.hospital].doctorCount++;
      hospitalMap[doc.hospital].doctors.push(doc.name);
    });

    const hospitals = Object.values(hospitalMap);
    res.json(hospitals);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch hospitals" });
  }
});

// ---------------------------------------------------------
// 7. AUTHENTICATION ROUTE (Universal Login)
// ---------------------------------------------------------
app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  // 1. Check Doctors
  const doctor = await prisma.doctor.findUnique({ where: { email } });
  if (doctor && await bcrypt.compare(password, doctor.password)) {
    return res.json({ user: doctor, role: "DOCTOR" });
  }

  // 2. Check Patients
  const patient = await prisma.patient.findUnique({ where: { email }, include: { prescriptions: { include: { doctor: true, medicine: true } }, allergies: true } });
  if (patient && await bcrypt.compare(password, patient.password)) {
    return res.json({ user: patient, role: "PATIENT" });
  }

  // 3. Check Admin
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (admin && await bcrypt.compare(password, admin.password)) {
    return res.json({ user: admin, role: "ADMIN" });
  }

  res.status(401).json({ error: "Invalid credentials" });
});

// ---------------------------------------------------------
// PATIENT REGISTRATION
// ---------------------------------------------------------

app.post('/patients', async (req, res) => {
  try {
    const { name, email, password, age, gender, kidneyFunction, liverFunction, currentLocation } = req.body;

    // Check if patient already exists
    const existing = await prisma.patient.findUnique({ where: { email } });
    if (existing) {
      return res.status(400).json({ error: "Email already registered" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Calculate date of birth from age
    const dateOfBirth = new Date();
    dateOfBirth.setFullYear(dateOfBirth.getFullYear() - parseInt(age));

    // Create patient
    const patient = await prisma.patient.create({
      data: {
        name,
        email,
        password: hashedPassword,
        dateOfBirth,
        kidneyFunction,
        liverFunction,
        currentLocation,
        admissionStatus: "OUTPATIENT"
      }
    });

    res.json({ success: true, patient: { id: patient.id, name: patient.name, email: patient.email } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---------------------------------------------------------
// 6. DOCTOR ANALYTICS
// ---------------------------------------------------------

app.get('/analytics/doctor/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const prescriptions = await prisma.prescription.findMany({
      where: { doctorId },
      include: { patient: true, medicine: true }
    });

    res.json({
      totalPrescriptions: prescriptions.length,
      activePrescriptions: prescriptions.filter(p => p.status === 'ACTIVE').length,
      uniquePatients: new Set(prescriptions.map(p => p.patientId)).size
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---------------------------------------------------------
// 7. CROSS-DOCTOR NOTIFICATIONS
// ---------------------------------------------------------

// Get doctor's notifications
app.get('/notifications/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const notifications = await prisma.notification.findMany({
      where: { recipientId: doctorId },
      include: {
        sender: true,
        patient: true,
        prescription: { include: { medicine: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

// Get unread count
app.get('/notifications/:doctorId/unread-count', async (req, res) => {
  try {
    const { doctorId } = req.params;
    const count = await prisma.notification.count({
      where: {
        recipientId: doctorId,
        isRead: false
      }
    });
    res.json({ count });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch unread count" });
  }
});

// Mark notification as read
app.post('/notifications/mark-read/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: new Date()
      }
    });
    res.json({ status: "SUCCESS" });
  } catch (error) {
    res.status(500).json({ error: "Failed to mark as read" });
  }
});

// Send message to another doctor
app.post('/notifications/send', async (req, res) => {
  try {
    const { senderId, recipientId, message, patientId, priority } = req.body;

    const notification = await prisma.notification.create({
      data: {
        recipientId,
        senderId,
        type: priority === "URGENT" ? "EMERGENCY" : "MESSAGE",
        priority: priority || "NORMAL",
        title: priority === "URGENT" ? "🚨 URGENT MESSAGE" : "Message from Colleague",
        message,
        patientId: patientId || null
      }
    });

    res.json({ status: "SUCCESS", notification });
  } catch (error) {
    res.status(500).json({ error: "Failed to send message" });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Node Server running on http://localhost:${PORT}`);
});