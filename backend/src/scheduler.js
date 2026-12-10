'use strict';

const cron = require('node-cron');
const { PrismaClient } = require('@prisma/client');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const feedbackService = require('./feedbackService');
const { getSettings } = require('./config/settings');

const prisma = new PrismaClient();
const AI_SERVICE_DIR = path.resolve(__dirname, '../..', 'ai_service');
const AI_DIR = path.resolve(process.env.SAFESCRIPT_AI_ARTIFACT_DIR || AI_SERVICE_DIR);
const BATCH_DIR = process.env.SAFESCRIPT_CANDIDATE_DIR || path.join(AI_DIR, 'candidate_batches');
let task = null;
let running = false;

function nextScheduledAt(expression, now = new Date()) {
  // Node-cron parses its supported five/six-field syntax for the status view.
  if (!expression || !cron.validate(expression)) return null;
  let parsed;
  try { parsed = cron.parse(expression); } catch { return null; }
  const minute = new Date(now);
  minute.setUTCSeconds(0, 0);
  for (let i = 0; i < 527040; i += 1) {
    for (const second of parsed.second) {
      const candidate = new Date(minute);
      candidate.setUTCSeconds(second);
      if (candidate <= now) continue;
      if (parsed.minute.includes(candidate.getUTCMinutes())
        && parsed.hour.includes(candidate.getUTCHours())
        && parsed.dayOfMonth.includes(candidate.getUTCDate())
        && parsed.month.includes(candidate.getUTCMonth() + 1)
        && parsed.dayOfWeek.includes(candidate.getUTCDay())) return candidate.toISOString();
    }
    minute.setUTCMinutes(minute.getUTCMinutes() + 1);
  }
  return null;
}

function runPython(args) {
  const executable = process.env.SAFESCRIPT_TRAINING_PYTHON || path.join(AI_SERVICE_DIR, 'venv', 'bin', 'python');
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd: AI_SERVICE_DIR, env: { ...process.env, PYTHONNOUSERSITE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(stdout.trim()) : reject(new Error(`Candidate training failed (${code}): ${stderr.slice(-4000)}`)));
  });
}

function currentContextBaseline() {
  const pointerPath = path.join(AI_DIR, 'active_context_model.json');
  if (!fs.existsSync(pointerPath)) return { path: path.join(AI_DIR, 'ai_brain.pkl'), version: 'ai_brain.pkl' };
  const pointer = JSON.parse(fs.readFileSync(pointerPath, 'utf8'));
  const artifact = path.resolve(AI_DIR, pointer.modelPath || '');
  if (!artifact.startsWith(`${AI_DIR}${path.sep}`) || !artifact.endsWith('.pkl') || !fs.existsSync(artifact)) throw new Error('Active context baseline pointer is invalid');
  return { path: artifact, version: pointer.modelVersion || path.basename(artifact) };
}

function transformFeedback(row) {
  const metadata = JSON.parse(row.predictionMetadata || '{}');
  const correction = String(row.doctorCorrection).toUpperCase();
  const labels = { SAFE: 'SAFE', MODERATE: 'MODERATE_RISK', MODERATE_RISK: 'MODERATE_RISK', MAJOR: 'MAJOR_RISK', MAJOR_RISK: 'MAJOR_RISK' };
  const label = labels[correction];
  if (!label) throw new Error(`Feedback ${row.id} uses a label unsupported by the patient-context model`);
  const observation = (metadata.contextObservations || []).find((entry) => feedbackService.CONTEXT_FEATURES.every((key) => entry?.features?.[key] !== undefined && entry.features[key] !== null && String(entry.features[key]).trim() !== ''));
  if (!observation) throw new Error(`Feedback ${row.id} is missing compatible patient-context features`);
  const f = observation.features;
  return { Age: Number(f.age), Kidney: f.kidney, Liver: f.liver, Admitted: f.admitted, DrugA_Class: f.drugA_class, Pathway_A: f.pathwayA, Dose_A: f.doseA, DrugB_Class: f.drugB_class, Pathway_B: f.pathwayB, Dose_B: f.doseB, Risk_Label: label };
}

async function retrainModel(trigger = 'SCHEDULED') {
  if (running) return { success: false, reason: 'A training batch is already running' };
  running = true;
  let batch;
  let rowsPath;
  try {
    const settings = getSettings();
    const eligible = await prisma.feedback.findMany({ where: feedbackService.eligibleWhere(), include: { trainingBatches: true }, orderBy: { createdAt: 'asc' } });
    const available = eligible.filter((row) => row.trainingBatches.length === 0 && feedbackService.hasCompatibleContextExample(row));
    const threshold = Math.max(2, Number(settings.minimumEligibleFeedback) || 10);
    if (available.length < threshold) return { success: false, reason: `Insufficient eligible patient-context feedback (${available.length}/${threshold})`, eligibleCount: available.length };

    const rows = available.map(transformFeedback);
    const baseline = currentContextBaseline();
    batch = await prisma.trainingBatch.create({ data: { targetModel: 'PATIENT_CONTEXT', status: 'RUNNING', trigger, threshold, recordCount: rows.length, startedAt: new Date(), datasetHash: feedbackService.datasetDigest(available) } });
    await prisma.feedbackTrainingBatch.createMany({ data: available.map((row) => ({ feedbackId: row.id, trainingBatchId: batch.id, targetModel: 'PATIENT_CONTEXT' })) });
    await prisma.feedback.updateMany({ where: { id: { in: available.map((row) => row.id) } }, data: { usedForRetraining: true } });
    fs.mkdirSync(BATCH_DIR, { recursive: true, mode: 0o700 });
    rowsPath = path.join(BATCH_DIR, `${batch.id}.json`);
    const candidatePath = path.join(BATCH_DIR, `${batch.id}.pkl`);
    fs.writeFileSync(rowsPath, JSON.stringify(rows), { mode: 0o600, flag: 'wx' });
    const output = await runPython([path.join(AI_SERVICE_DIR, 'train_candidate.py'), rowsPath, candidatePath, baseline.path]);
    const metrics = JSON.parse(output.split('\n').at(-1));
    const nextNumber = (await prisma.modelVersion.count()) + 1;
    const version = `context-candidate-${String(nextNumber).padStart(4, '0')}`;
    const model = await prisma.modelVersion.create({ data: {
      version, accuracy: Number(metrics.accuracy || metrics.perClass?.accuracy || 0), trainingSize: Number(metrics.trainingSize), feedbackCount: rows.length,
      isActive: false, modelPath: path.relative(AI_DIR, candidatePath), notes: 'Candidate only; requires explicit authorised approval. Research evaluation, not clinical validation.',
      trainedBy: trigger === 'MANUAL' ? 'ADMIN' : 'SYSTEM', lifecycleStatus: 'CANDIDATE', targetModel: 'PATIENT_CONTEXT',
      trainingBatchId: batch.id, baselineVersion: baseline.version, metricsJson: JSON.stringify({ ...metrics, baselineVersion: baseline.version }),
    } });
    await prisma.trainingBatch.update({ where: { id: batch.id }, data: { status: 'COMPLETED', completedAt: new Date(), metricsJson: JSON.stringify({ ...metrics, candidateVersion: version }) } });
    return { success: true, candidate: true, version, gatePassed: metrics.gatePassed, trainingSize: metrics.trainingSize, feedbackCount: rows.length, accuracy: metrics.perClass?.accuracy || 0, metrics };
  } catch (error) {
    if (batch) await prisma.trainingBatch.update({ where: { id: batch.id }, data: { status: 'FAILED', completedAt: new Date(), error: String(error.message).slice(0, 4000) } }).catch(() => {});
    return { success: false, reason: error.message, batchId: batch?.id };
  } finally {
    // Keep the approved-row snapshot alongside its auditable batch record.
    running = false;
  }
}

function startScheduler() {
  const settings = getSettings();
  if (!cron.validate(settings.retrainingFrequency)) {
    console.error('Invalid retraining cron expression; monthly scheduler not started');
    return;
  }
  if (task) task.stop();
  task = cron.schedule(settings.retrainingFrequency, async () => {
    const result = await retrainModel('SCHEDULED');
    console.log('[SafeScript candidate training]', result);
  }, { timezone: 'UTC' });
  console.log(`[SafeScript] Candidate training scheduled: ${settings.retrainingFrequency} UTC`);
}

module.exports = { startScheduler, retrainModel, nextScheduledAt, transformFeedback };
