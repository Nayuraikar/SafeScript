const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const axios = require('axios');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { startScheduler, retrainModel } = require('./scheduler');
const { issueSession, authenticate, requireRole } = require('./auth/sessions');
const feedbackService = require('./feedbackService');
const connectDB = require('./config/mongo');
const AuditLog = require('./models/AuditLog');

const app = express();
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

// Side effects are disabled in tests so the app can be imported safely.
const SIDE_EFFECTS_DISABLED = process.env.SAFESCRIPT_DISABLE_SIDE_EFFECTS === '1';
if (!SIDE_EFFECTS_DISABLED) {
  startScheduler();
  connectDB();
}

// ---------------------------------------------------------
// 🛡️ LAYERED SAFETY ENGINE (A-F)
// ---------------------------------------------------------
// Hardcoded, unsourced interaction claims were removed. Interaction severity
// now comes from the traceable DDInter-derived lookup and the verified
// LightGBM bundle; anything unverified fails closed in the engine.
const { evaluatePrescription, ENGINE_VERSION } = require('./safety/engine');
const ddiClient = require('./safety/ddiClient');
const ddiLookup = require('./safety/ddiLookup');

const CONTEXT_AI_URL = process.env.SAFESCRIPT_CONTEXT_AI_URL || 'http://localhost:8000/predict';

async function contextAI(payload) {
  const res = await axios.post(CONTEXT_AI_URL, payload, {
    timeout: Number(process.env.SAFESCRIPT_CONTEXT_AI_TIMEOUT_MS || 1500),
  });
  return res.data;
}

async function lookupLocalInteractions(drugA, drugB) {
  if (!drugA?.id || !drugB?.id) return [];
  return prisma.interaction.findMany({
    where: {
      OR: [
        { drugAId: drugA.id, drugBId: drugB.id },
        { drugAId: drugB.id, drugBId: drugA.id },
      ],
    },
    include: { drugA: true, drugB: true },
  });
}

function auditStatus(status) {
  return status === 'SAFE_CHECK' ? 'SAFE' : status;
}

/** Recursively remove password hashes from API responses. */
function sanitizeUser(entity) {
  if (entity === null || entity === undefined) return entity;
  if (Array.isArray(entity)) return entity.map(sanitizeUser);
  if (entity instanceof Date) return entity;
  if (typeof entity !== 'object') return entity;
  const out = {};
  for (const [key, value] of Object.entries(entity)) {
    if (key === 'password') continue;
    out[key] = sanitizeUser(value);
  }
  return out;
}

// ---------------------------------------------------------
// 1. THE "MATRIX CHECK" PRESCRIPTION ROUTE
// ---------------------------------------------------------
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'safescript-backend', engineVersion: ENGINE_VERSION });
});

app.get('/safety/ddi/health', async (req, res) => {
  const h = await ddiClient.health();
  res.status(h.available ? 200 : 503).json(h);
});

app.get('/safety/engine-info', (req, res) => {
  res.json({
    engineVersion: ENGINE_VERSION,
    lookup: {
      version: ddiLookup.lookupVersion,
      source: ddiLookup.source,
      license: ddiLookup.license,
      pairCount: ddiLookup.pairCount,
      levelCounts: ddiLookup.levelCounts,
    },
    layers: {
      A: 'case-insensitive generic, configured alias and brand-to-ingredient resolution; duplicate/unknown detection',
      B: 'Prisma Interaction table in both drug orders plus DDInter deterministic lookup for each unique pair',
      C: 'calibrated LightGBM severity model for DDInter-listed pairs only',
      D: 'existing context AI with its original input contract; advisory only and skipped for unsupported categories',
      E: 'documented allergies, duplicate ingredients, stored max dosage, and renal/hepatic pathway review; unsupported checks are reported',
      F: 'MAJOR > MODERATE > REVIEW REQUIRED > UNVERIFIED > UNKNOWN > MINOR > NO KNOWN INTERACTION FOUND',
    },
    failClosed: true,
  });
});

// ---------------------------------------------------------
// 1. LAYERED SAFETY CHECK + PRESCRIPTION ROUTE
// ---------------------------------------------------------
app.post('/prescribe', authenticate, requireRole('DOCTOR'), async (req, res) => {
  const { patientId, medicineId, checkOnly } = req.body;
  // The session is authoritative; never accept a doctor identity from the client.
  const doctorId = req.auth.id;

  try {
    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      include: {
        allergies: true,
        prescriptions: {
          where: { status: 'ACTIVE' },
          include: { medicine: { include: { ingredients: { include: { drug: true } } } } },
        },
      },
    });

    const newMedicine = await prisma.medicine.findUnique({
      where: { id: medicineId },
      include: { ingredients: { include: { drug: true } } },
    });

    if (!patient || !newMedicine) {
      return res.status(404).json({ error: 'Patient or medicine not found' });
    }

    const drugCatalog = await prisma.drug.findMany({
      select: { id: true, name: true, drugClass: true, metabolicPathway: true, maxDailyDosage: true },
    });

    const safety = await evaluatePrescription({
      patient,
      newMedicine,
      gradePairs: ddiClient.gradePairs,
      contextAI,
      lookupInteraction: lookupLocalInteractions,
      prescriptionContext: {
        dosage: req.body.dosage,
        frequency: req.body.frequency,
        route: req.body.route,
        doseCategoryA: req.body.doseCategoryA,
        doseCategoryB: req.body.doseCategoryB,
      },
      options: { catalogDrugs: drugCatalog },
    });

    const eventType = checkOnly
      ? 'CHECK_ONLY'
      : req.body.force
        ? 'FORCED_PRESCRIBE'
        : 'PRESCRIBE';

    // Persist the decision trace in Mongo (non-blocking if Mongo is down).
    if (process.env.SAFESCRIPT_DISABLE_AUDIT_LOG !== '1') {
      try {
        await AuditLog.create({
        doctorId,
        patientId,
        medicineId,
        status: auditStatus(safety.status),
        payload: {
          input: req.body,
          analysis: safety.breakdown,
          meta: safety.meta,
          forced: !!req.body.force,
          overrideReason: req.body.overrideReason || null,
        },
        metadata: {
          clientIp: req.ip,
          userAgent: req.get('User-Agent'),
          eventType,
        },
        });
      } catch (err) {
        console.error('❌ Failed to create Audit Log:', err.message);
      }
    }

    if (checkOnly) {
      return res.json({
        status: safety.status,
        decision: safety.decision,
        explanation: safety.explanation,
        checks: safety.checks,
        sources: safety.sources,
        models: safety.models,
        failures: safety.failures,
        breakdown: safety.breakdown,
        alerts: safety.alerts,
        meta: safety.meta,
      });
    }

    // --- WRITE-TIME ENFORCEMENT -----------------------------------------
    // Any non-SAFE decision requires an explicit clinician override. The
    // previous implementation silently saved warnings and never blocked.
    if (safety.status !== 'SAFE_CHECK' && !req.body.force) {
      await prisma.alertLog
        .create({
          data: {
            doctorId,
            patientId,
            medicineId,
            status: auditStatus(safety.status),
            riskType: safety.status === 'ALLERGY_BLOCK' ? 'ALLERGY' : 'INTERACTION',
            description: `Blocked prescription attempt (${safety.status})`,
          },
        })
        .catch((e) => console.error('AlertLog error:', e.message));

      return res.status(409).json({
        status: 'BLOCKED',
        safetyStatus: safety.status,
        decision: safety.decision,
        explanation: safety.explanation,
        checks: safety.checks,
        sources: safety.sources,
        models: safety.models,
        failures: safety.failures,
        error: 'Prescription requires explicit clinician override before it can be saved.',
        breakdown: safety.breakdown,
        alerts: safety.alerts,
        meta: safety.meta,
      });
    }

    // --- SAVE PRESCRIPTION ----------------------------------------------
    const { dosage, frequency, duration } = req.body;
    const durationDays = duration ? Number(duration) : null;
    const endDate =
      durationDays && Number.isFinite(durationDays)
        ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000)
        : null;

    const newPrescription = await prisma.prescription.create({
      data: {
        doctorId,
        patientId,
        medicineId,
        status: 'ACTIVE',
        startDate: new Date(),
        endDate,
        reason: req.body.force ? 'Forced after clinician safety review' : 'Standard treatment',
        dosage: dosage || null,
        frequency: frequency || 'Once daily',
        duration: durationDays,
      },
      include: {
        medicine: { include: { ingredients: { include: { drug: true } } } },
        doctor: true,
        patient: true,
      },
    });

    await prisma.alertLog
      .create({
        data: {
          doctorId,
          patientId,
          medicineId,
          status: auditStatus(safety.status),
          riskType:
            safety.status === 'ALLERGY_BLOCK'
              ? 'ALLERGY'
              : safety.status === 'SAFE_CHECK'
                ? 'NONE'
                : 'INTERACTION',
          description:
            safety.status === 'SAFE_CHECK'
              ? 'No findings'
              : `Prescription saved with status ${safety.status}${req.body.force ? ' (forced)' : ''}`,
        },
      })
      .catch((e) => console.error('AlertLog error:', e.message));

    // --- CROSS-DOCTOR NOTIFICATIONS -------------------------------------
    const otherDoctorPrescriptions = await prisma.prescription.findMany({
      where: { patientId, doctorId: { not: doctorId }, status: 'ACTIVE' },
      include: {
        doctor: true,
        medicine: { include: { ingredients: { include: { drug: true } } } },
      },
      distinct: ['doctorId'],
    });

    const notifiedDoctors = new Set();
    const hasConflict = safety.status !== 'SAFE_CHECK';

    for (const otherRx of otherDoctorPrescriptions) {
      if (notifiedDoctors.has(otherRx.doctorId)) continue;
      notifiedDoctors.add(otherRx.doctorId);

      await prisma.notification
        .create({
          data: {
            recipientId: otherRx.doctorId,
            senderId: doctorId,
            type: hasConflict ? 'CONFLICT_WARNING' : 'NEW_PRESCRIPTION',
            priority: hasConflict ? 'HIGH' : 'NORMAL',
            title: hasConflict
              ? '⚠️ Drug Interaction Alert - Shared Patient'
              : 'New Prescription for Shared Patient',
            message: hasConflict
              ? `A ${safety.status} safety finding was recorded for the new ${newPrescription.medicine.name} prescribed for ${newPrescription.patient.name}.`
              : `Dr. ${newPrescription.doctor.name} prescribed ${newPrescription.medicine.name} to ${newPrescription.patient.name}.`,
            patientId,
            prescriptionId: newPrescription.id,
          },
        })
        .catch((e) => console.error('Notification error:', e.message));
    }

    return res.json({
      status: 'SUCCESS',
      prescription: sanitizeUser(newPrescription),
      safety: {
        status: safety.status,
        decision: safety.decision,
        explanation: safety.explanation,
        checks: safety.checks,
        sources: safety.sources,
        models: safety.models,
        failures: safety.failures,
        meta: safety.meta,
      },
    });
  } catch (error) {
    console.error('❌ PRESCRIPTION ERROR:', error);
    res.status(500).json({ error: error.message || 'Server Error' });
  }
});

// ---------------------------------------------------------
// 2. ANALYTICS (REAL DATA & DYNAMIC ACCURACY)
// ---------------------------------------------------------
app.get('/analytics/stats', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const logs = await AuditLog.aggregate([
      {
        $facet: {
          statusCounts: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          riskByHour: [
            {
              $group: {
                _id: { $hour: '$timestamp' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          topDangerousDrugs: [
            {
              $match: {
                status: {
                  $in: ['WARNING', 'BLOCK', 'CRITICAL', 'ALLERGY_BLOCK', 'REVIEW_REQUIRED'],
                },
              },
            },
            { $group: { _id: '$medicineId', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 },
          ],
        },
      },
    ]);

    const stats = logs[0] || { statusCounts: [], riskByHour: [], topDangerousDrugs: [] };

    const topDrugIds = stats.topDangerousDrugs.map((d) => d._id).filter(Boolean);
    const medicines = topDrugIds.length
      ? await prisma.medicine.findMany({
          where: { id: { in: topDrugIds } },
          select: { id: true, name: true },
        })
      : [];

    const enrichedDrugs = stats.topDangerousDrugs.map((d) => ({
      name: medicines.find((m) => m.id === d._id)?.name || 'Unknown',
      count: d.count,
    }));

    const statusMap = stats.statusCounts.reduce((acc, curr) => {
      acc[curr._id || 'UNKNOWN'] = curr.count;
      return acc;
    }, {});

    const safe = statusMap.SAFE || 0;
    const minor = statusMap.MINOR || 0;
    const warning = statusMap.WARNING || 0;
    const review = statusMap.REVIEW_REQUIRED || 0;
    const blocked =
      (statusMap.CRITICAL || 0) + (statusMap.ALLERGY_BLOCK || 0) + (statusMap.BLOCK || 0);
    const totalLogs = Object.values(statusMap).reduce((a, b) => a + b, 0);

    res.json({
      totalLogs,
      blockRate: totalLogs > 0 ? ((blocked / totalLogs) * 100).toFixed(1) : '0.0',
      statusDistribution: [
        { name: 'Safe', value: safe, fill: '#10b981' },
        { name: 'Minor', value: minor, fill: '#a3e635' },
        { name: 'Warning', value: warning, fill: '#f59e0b' },
        { name: 'Review Required', value: review, fill: '#8b5cf6' },
        { name: 'Blocked', value: blocked, fill: '#ef4444' },
      ],
      riskByHour: stats.riskByHour.map((h) => ({ hour: h._id, interactions: h.count })),
      topRiskyDrugs: enrichedDrugs,
    });
  } catch (error) {
    console.error('Analytics Aggregation Failed:', error);
    res.status(500).json({ error: 'Failed to generate analytics' });
  }
});

app.get('/analytics/global', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const counts = await prisma.alertLog.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const byStatus = counts.reduce((acc, row) => {
      acc[row.status] = row._count._all;
      return acc;
    }, {});

    const safeCount = byStatus.SAFE || 0;
    const minorCount = byStatus.MINOR || 0;
    const warningCount = byStatus.WARNING || 0;
    const reviewRequiredCount = byStatus.REVIEW_REQUIRED || 0;
    const blockedCount =
      (byStatus.CRITICAL || 0) + (byStatus.ALLERGY_BLOCK || 0) + (byStatus.BLOCK || 0);

    const totalPrescriptions = await prisma.prescription.count();
    const totalFeedback = await prisma.feedback.count();
    const correctionsToSafe = await prisma.feedback.count({
      where: { doctorCorrection: 'SAFE' },
    });

    // This is a feedback-agreement proxy, NOT a validated model accuracy.
    const feedbackAgreementRate =
      totalFeedback > 0
        ? Math.round(((totalFeedback - correctionsToSafe) / totalFeedback) * 1000) / 10
        : null;

    const versions = await prisma.modelVersion.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, accuracy: true, version: true },
    });

    const accuracyTrend = versions.map((v) => ({
      month: `${new Date(v.createdAt).toLocaleDateString('en-US', { month: 'short' })} (${v.version})`,
      value: Math.round(v.accuracy * 100),
      source: 'ModelVersion table (validation accuracy reported at training time)',
    }));

    const recentRisks = await prisma.feedback.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: { drugA: true, drugB: true, aiPrediction: true },
    });

    res.json({
      totalPrescriptions,
      totalFeedback,
      feedbackAgreementRate,
      alertsGenerated: warningCount + reviewRequiredCount + blockedCount,
      blockedCount,
      reviewRequiredCount,
      warningCount,
      minorCount,
      safeCount,
      accuracyTrend,
      recentRisks,
      ddiLookup: {
        version: ddiLookup.lookupVersion,
        source: ddiLookup.source,
        license: ddiLookup.license,
        pairCount: ddiLookup.pairCount,
        levelCounts: ddiLookup.levelCounts,
        generated: ddiLookup.generated,
      },
      disclaimers: [
        'ModelVersion accuracy values are training-time validation metrics, not live clinical accuracy.',
        'Feedback agreement is a doctor-correction proxy, not a validated accuracy figure.',
        'No lives-saved or population-impact metric is computed.',
      ],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Analytics Error' });
  }
});

// ---------------------------------------------------------
// 3. UTILITIES & RETRAINING (With Versioning)
// ---------------------------------------------------------
app.post('/retrain', authenticate, requireRole('ADMIN'), async (req, res) => {
  console.log("🔄 Manual AI Retraining Requested...");

  try {
    const result = await retrainModel("MANUAL");

    if (result.success) {
      res.json({
        message: `Candidate ${result.version} evaluated. It remains inactive until an authorised administrator approves deployment.`,
        status: 'CANDIDATE_CREATED',
        candidate: true,
        gatePassed: result.gatePassed,
        version: result.version,
        accuracy: `${(result.accuracy * 100).toFixed(2)}%`,
        trainingSize: result.trainingSize,
        feedbackCount: result.feedbackCount,
        metrics: result.metrics,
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

app.post('/feedback', authenticate, requireRole('DOCTOR'), async (req, res) => {
  try {
    const errors = feedbackService.validateFeedback(req.body);
    if (errors.length) return res.status(400).json({ error: 'Invalid feedback', details: errors });
    const { drugA, drugB, aiPrediction, doctorCorrection, reason, patientAge, kidneyFunction,
      liverFunction, isAdmitted, originalModelVersion, predictionMetadata, safetyFindings, idempotencyKey } = req.body;
    if (idempotencyKey) {
      const existing = await prisma.feedback.findUnique({ where: { idempotencyKey } });
      if (existing) {
        if (existing.doctorId === req.auth.id) return res.status(200).json({ status: 'ALREADY_RECORDED', feedbackId: existing.id });
        return res.status(409).json({ error: 'Duplicate feedback key' });
      }
    }
    const feedback = await prisma.feedback.create({
      data: {
        doctorId: req.auth.id,
        drugA,
        drugB,
        aiPrediction,
        doctorCorrection,
        reason,
        patientAge: patientAge ?? 0,
        kidneyFunction: kidneyFunction || "UNKNOWN",
        liverFunction: liverFunction || "UNKNOWN",
        isAdmitted: isAdmitted ?? false,
        originalModelVersion: typeof originalModelVersion === 'string' ? originalModelVersion.slice(0, 120) : null,
        predictionMetadata: predictionMetadata ? JSON.stringify(predictionMetadata) : null,
        safetyFindings: safetyFindings ? JSON.stringify(safetyFindings) : null,
        reviewStatus: 'PENDING',
        trainingTarget: 'NONE',
        idempotencyKey: idempotencyKey || null,
        usedForRetraining: false,
      }
    });

    res.status(201).json({ status: "PENDING_REVIEW", feedback: { id: feedback.id, createdAt: feedback.createdAt, reviewStatus: feedback.reviewStatus } });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Duplicate feedback submission' });
    res.status(500).json({ error: error.message });
  }
});

app.get('/feedback', authenticate, requireRole('ADMIN'), async (req, res) => {
  const feedbacks = await prisma.feedback.findMany({ include: { reviews: { orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'desc' } });
  res.json(feedbacks);
});

app.get('/admin/feedback/review-queue', authenticate, requireRole('ADMIN'), async (req, res) => {
  const status = ['PENDING', 'NEEDS_MORE_INFORMATION'].includes(req.query.status) ? req.query.status : 'PENDING';
  const items = await prisma.feedback.findMany({
    where: { reviewStatus: status }, orderBy: { createdAt: 'asc' },
    include: { doctor: { select: { id: true, name: true, specialty: true } }, reviews: { orderBy: { createdAt: 'asc' } } },
  });
  res.json(items.map((item) => ({ ...item,
    predictionMetadata: item.predictionMetadata ? JSON.parse(item.predictionMetadata) : null,
    safetyFindings: item.safetyFindings ? JSON.parse(item.safetyFindings) : null,
    eligibleForContextTraining: feedbackService.hasCompatibleContextExample(item),
  })));
});

app.post('/admin/feedback/:feedbackId/review', authenticate, requireRole('ADMIN'), async (req, res) => {
  const { status, trainingTarget = 'NONE', note = null } = req.body || {};
  if (!feedbackService.REVIEW_STATUSES.has(status) || !feedbackService.TRAINING_TARGETS.has(trainingTarget)) {
    return res.status(400).json({ error: 'Invalid review status or training target' });
  }
  if (note !== null && (typeof note !== 'string' || note.length > 4000)) return res.status(400).json({ error: 'Review note must be at most 4000 characters' });
  const feedback = await prisma.feedback.findUnique({ where: { id: req.params.feedbackId } });
  if (!feedback) return res.status(404).json({ error: 'Feedback not found' });
  const merged = { ...feedback, reviewStatus: status, trainingTarget };
  if (status === 'APPROVED' && trainingTarget === 'PATIENT_CONTEXT' && !feedbackService.hasCompatibleContextExample(merged)) {
    return res.status(422).json({ error: 'This correction lacks a compatible patient-context prediction and complete model features; approve for record only with trainingTarget NONE.' });
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.feedback.update({ where: { id: feedback.id }, data: { reviewStatus: status, trainingTarget } });
      const review = await tx.feedbackReview.create({ data: {
        feedbackId: feedback.id, reviewerId: req.auth.id, status, trainingTarget,
        note: note?.trim() || null,
      } });
      return { updated, review };
    });
    res.json({ status: 'REVIEW_RECORDED', feedbackId: result.updated.id, review: result.review });
  } catch (error) {
    res.status(500).json({ error: 'Could not save review decision' });
  }
});

app.get('/admin/training/status', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const [total, pending, approved, rejected, eligible, activeModel, candidates, batches, settings] = await Promise.all([
      prisma.feedback.count(),
      prisma.feedback.count({ where: { reviewStatus: 'PENDING' } }),
      prisma.feedback.count({ where: { reviewStatus: 'APPROVED' } }),
      prisma.feedback.count({ where: { reviewStatus: 'REJECTED' } }),
      prisma.feedback.count({ where: feedbackService.eligibleWhere() }),
      prisma.modelVersion.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }),
      prisma.modelVersion.findMany({ where: { lifecycleStatus: 'CANDIDATE' }, orderBy: { createdAt: 'desc' } }),
      prisma.trainingBatch.findMany({ take: 10, orderBy: { createdAt: 'desc' } }),
      require('./config/settings').getSettings(),
    ]);
    res.json({ totalFeedback: total, pendingFeedback: pending, approvedFeedback: approved,
      rejectedFeedback: rejected, eligibleFeedback: eligible, activeModel, candidates,
      recentBatches: batches, minimumEligibleFeedback: settings.minimumEligibleFeedback,
      schedule: settings.retrainingFrequency, lastTrainingAt: batches.find((batch) => batch.status === 'COMPLETED')?.completedAt || null,
      nextScheduledTrainingAt: require('./scheduler').nextScheduledAt(settings.retrainingFrequency),
    });
  } catch (error) { console.error('Training status error:', error); res.status(500).json({ error: 'Could not load training status' }); }
});

async function switchContextModel(model, adminId, action, note) {
  const aiRoot = path.resolve(process.env.SAFESCRIPT_AI_ARTIFACT_DIR || path.resolve(__dirname, '../..', 'ai_service'));
  const artifact = path.resolve(aiRoot, model.modelPath);
  if (!artifact.startsWith(`${aiRoot}${path.sep}`) || !artifact.endsWith('.pkl') || !fs.existsSync(artifact)) {
    const error = new Error('Model artifact is missing or outside the AI service directory');
    error.status = 422;
    throw error;
  }
  const secret = process.env.SAFESCRIPT_MODEL_ADMIN_TOKEN;
  if (!secret) {
    const error = new Error('SAFESCRIPT_MODEL_ADMIN_TOKEN must be configured before deployment');
    error.status = 503;
    throw error;
  }
  const aiUrl = (process.env.SAFESCRIPT_CONTEXT_AI_URL || 'http://localhost:8000/predict').replace(/\/predict\/?$/, '');
  const runtimeBefore = await axios.get(`${aiUrl}/health`, { timeout: 5000 });
  const previousRuntimePath = runtimeBefore.data?.context_model_path;
  if (typeof previousRuntimePath !== 'string') throw new Error('AI service did not report its active patient-context artifact path');
  const previousArtifact = path.resolve(aiRoot, previousRuntimePath);
  if (!previousArtifact.startsWith(`${aiRoot}${path.sep}`) || !fs.existsSync(previousArtifact)) throw new Error('Current runtime model artifact is missing or outside the AI service directory');
  await axios.post(`${aiUrl}/admin/reload-context-model`, { model_path: path.relative(aiRoot, artifact), model_version: model.version }, {
    timeout: 15000, headers: { 'X-SafeScript-Admin-Token': secret },
  });
  try {
    return await prisma.$transaction(async (tx) => {
      const priorActive = await tx.modelVersion.findFirst({ where: { isActive: true, targetModel: 'PATIENT_CONTEXT' }, orderBy: { createdAt: 'desc' } });
      if (!priorActive || path.normalize(priorActive.modelPath) !== path.normalize(path.relative(aiRoot, previousArtifact))) {
        const snapshotVersion = `runtime-baseline-${Date.now()}`;
        const snapshot = await tx.modelVersion.create({ data: {
          version: snapshotVersion, createdAt: new Date(), accuracy: 0, trainingSize: 0, feedbackCount: 0,
          isActive: false, modelPath: path.relative(aiRoot, previousArtifact),
          notes: `Snapshot of the model actually loaded before ${action.toLowerCase()}; metrics unavailable.`,
          trainedBy: 'SYSTEM', lifecycleStatus: 'SUPERSEDED', targetModel: 'PATIENT_CONTEXT',
          baselineVersion: priorActive?.version || null,
        } });
        await tx.modelApprovalHistory.create({ data: { modelVersionId: snapshot.id, adminId, action: 'RUNTIME_BASELINE_CAPTURE', note: 'Recorded active inference artifact for precise rollback.' } });
      }
      await tx.modelVersion.updateMany({ where: { isActive: true, targetModel: 'PATIENT_CONTEXT' }, data: { isActive: false, lifecycleStatus: 'SUPERSEDED' } });
      const activated = await tx.modelVersion.update({ where: { id: model.id }, data: { isActive: true, lifecycleStatus: 'ACTIVE' } });
      await tx.modelApprovalHistory.create({ data: { modelVersionId: model.id, adminId, action, note: note || null } });
      return activated;
    });
  } catch (error) {
    const old = await prisma.modelVersion.findFirst({ where: { isActive: true, targetModel: 'PATIENT_CONTEXT', id: { not: model.id } }, orderBy: { createdAt: 'desc' } }).catch(() => null);
    if (old) {
      const oldArtifact = path.resolve(aiRoot, old.modelPath);
      if (oldArtifact.startsWith(`${aiRoot}${path.sep}`) && fs.existsSync(oldArtifact)) {
        await axios.post(`${aiUrl}/admin/reload-context-model`, { model_path: path.relative(aiRoot, oldArtifact), model_version: old.version }, { timeout: 15000, headers: { 'X-SafeScript-Admin-Token': secret } }).catch(() => {});
      }
    }
    throw error;
  }
}

app.post('/admin/models/:modelId/deploy', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const candidate = await prisma.modelVersion.findUnique({ where: { id: req.params.modelId } });
    if (!candidate) return res.status(404).json({ error: 'Model version not found' });
    if (candidate.lifecycleStatus !== 'CANDIDATE' || candidate.targetModel !== 'PATIENT_CONTEXT') return res.status(409).json({ error: 'Only patient-context candidates can be deployed' });
    let metrics = {};
    try { metrics = JSON.parse(candidate.metricsJson || '{}'); } catch {}
    if (metrics.gatePassed !== true) return res.status(422).json({ error: 'Candidate did not pass the configured baseline evaluation gate' });
    if (req.body?.note !== undefined && (typeof req.body.note !== 'string' || req.body.note.length > 4000)) return res.status(400).json({ error: 'Approval note must be at most 4000 characters' });
    const model = await switchContextModel(candidate, req.auth.id, 'DEPLOY', req.body?.note?.trim());
    res.json({ status: 'DEPLOYED', model });
  } catch (error) { res.status(error.status || 503).json({ error: error.message || 'Could not deploy candidate' }); }
});

app.post('/admin/models/:modelId/rollback', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const model = await prisma.modelVersion.findUnique({ where: { id: req.params.modelId } });
    if (!model) return res.status(404).json({ error: 'Model version not found' });
    if (model.targetModel !== 'PATIENT_CONTEXT' || model.lifecycleStatus === 'CANDIDATE') return res.status(409).json({ error: 'Only a previously deployed patient-context model can be restored' });
    if (req.body?.note !== undefined && (typeof req.body.note !== 'string' || req.body.note.length > 4000)) return res.status(400).json({ error: 'Rollback note must be at most 4000 characters' });
    const activated = await switchContextModel(model, req.auth.id, 'ROLLBACK', req.body?.note?.trim());
    res.json({ status: 'ROLLED_BACK', model: activated });
  } catch (error) { res.status(error.status || 503).json({ error: error.message || 'Could not restore model' }); }
});

// Get model version info
app.get('/model-versions', authenticate, requireRole('ADMIN'), async (req, res) => {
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
  res.json(sanitizeUser(doctors));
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

    res.json(sanitizeUser(patient));
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch patient profile" });
  }
});

app.get('/patients', async (req, res) => {
  const patients = await prisma.patient.findMany({ include: { prescriptions: { include: { doctor: true, medicine: { include: { ingredients: { include: { drug: true } } } } } } } });
  res.json(sanitizeUser(patients));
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
app.post('/analyze-override', authenticate, requireRole('DOCTOR'), async (req, res) => {
  try {
    const { justification, patientCondition } = req.body;

    // 1. Fetch Doctor Profile (Experience Factor)
    const doctor = await prisma.doctor.findUnique({ where: { id: req.auth.id } });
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
    res.json({ status: "SUCCESS", patient: sanitizeUser(updatedPatient) });
  } catch (error) {
    res.status(500).json({ error: "Failed to update status" });
  }
});

// ---------------------------------------------------------
// 6. EMERGENCY OVERRIDE PROTOCOL
// ---------------------------------------------------------

// Submit an emergency override request
app.post('/emergency-override', authenticate, requireRole('DOCTOR'), async (req, res) => {
  const { prescriptionId, justification, patientCondition, alternativesConsidered } = req.body;

  try {
    const override = await prisma.emergencyOverride.create({
      data: {
        prescriptionId,
        doctorId: req.auth.id,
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

    res.json({ status: "SUCCESS", override: sanitizeUser(override) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to create emergency override" });
  }
});

// Get all emergency overrides (for admin review)
app.get('/emergency-overrides', authenticate, requireRole('ADMIN'), async (req, res) => {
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

    res.json(sanitizeUser(overrides));
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch overrides" });
  }
});

// ---------------------------------------------------------
// 8. ADMIN: SECURITY LOGS & SYSTEM SETTINGS
// ---------------------------------------------------------

// Get aggregated security logs
app.get('/admin/logs', authenticate, requireRole('ADMIN'), async (req, res) => {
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

    res.json(sanitizeUser(combined.slice(0, 100)));
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch security logs" });
  }
});

// System Settings Management
const SETTINGS_PATH = './src/config/settings.json';

app.get('/admin/settings', authenticate, requireRole('ADMIN'), (req, res) => {
  try {
    const data = fs.readFileSync(SETTINGS_PATH, 'utf8');
    res.json(JSON.parse(data));
  } catch (error) {
    res.status(500).json({ error: "Failed to read settings" });
  }
});

app.post('/admin/settings', authenticate, requireRole('ADMIN'), (req, res) => {
  try {
    const { getSettings, saveSettings } = require('./config/settings');
    const current = getSettings();
    const newSettings = { ...current, ...req.body };
    if (newSettings.minimumEligibleFeedback !== undefined && (!Number.isInteger(newSettings.minimumEligibleFeedback) || newSettings.minimumEligibleFeedback < 2 || newSettings.minimumEligibleFeedback > 10000)) return res.status(400).json({ error: 'minimumEligibleFeedback must be an integer between 2 and 10000' });
    const cron = require('node-cron');
    if (!cron.validate(newSettings.retrainingFrequency)) return res.status(400).json({ error: 'retrainingFrequency must be a valid cron expression' });
    saveSettings(newSettings);
    require('./scheduler').startScheduler();
    res.json({ status: "SUCCESS", settings: newSettings });
  } catch (error) {
    res.status(500).json({ error: "Failed to update settings" });
  }
});

// Review an emergency override (approve/reject)
app.post('/review-override', authenticate, requireRole('DOCTOR'), async (req, res) => {
  const { overrideId, approvalStatus, reviewNotes } = req.body;
  if (!['APPROVED', 'REJECTED'].includes(approvalStatus)) return res.status(400).json({ error: 'Invalid approval status' });
  if (reviewNotes !== undefined && (typeof reviewNotes !== 'string' || reviewNotes.length > 4000)) return res.status(400).json({ error: 'Review notes must be at most 4000 characters' });

  try {
    const override = await prisma.emergencyOverride.update({
      where: { id: overrideId },
      data: {
        supervisorId: req.auth.id,
        approvalStatus, // "APPROVED" or "REJECTED"
        reviewedAt: new Date(),
        reviewNotes
      },
      include: {
        doctor: true,
        supervisor: true
      }
    });

    res.json({ status: "SUCCESS", override: sanitizeUser(override) });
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
    return res.json({ user: sanitizeUser(doctor), role: "DOCTOR", ...issueSession(doctor, 'DOCTOR') });
  }

  // 2. Check Patients
  const patient = await prisma.patient.findUnique({ where: { email }, include: { prescriptions: { include: { doctor: true, medicine: true } }, allergies: true } });
  if (patient && await bcrypt.compare(password, patient.password)) {
    return res.json({ user: sanitizeUser(patient), role: "PATIENT", ...issueSession(patient, 'PATIENT') });
  }

  // 3. Check Admin
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (admin && await bcrypt.compare(password, admin.password)) {
    const canReviewModels = ['HOSPITAL_ADMIN', 'SUPER_ADMIN', 'MODEL_REVIEWER'].includes(String(admin.role || '').toUpperCase());
    return res.json({ user: sanitizeUser(admin), role: "ADMIN", ...issueSession(admin, canReviewModels ? 'ADMIN' : 'ADMIN_READ_ONLY') });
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
    res.json(sanitizeUser(notifications));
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

    res.json({ status: "SUCCESS", notification: sanitizeUser(notification) });
  } catch (error) {
    res.status(500).json({ error: "Failed to send message" });
  }
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Node Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
