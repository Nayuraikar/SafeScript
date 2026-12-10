'use strict';

/**
 * API integration tests.
 *
 * These run against an isolated copy of the seeded SQLite database so write
 * paths can be exercised without mutating the developer's populated dev.db.
 * Mongo and the external DDI service are disabled; the deterministic DDInter
 * layer must still behave correctly when the model is unreachable.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const sourceDb = path.join(__dirname, '..', '..', 'prisma', 'dev.db');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'safescript-integration-'));
const tmpDb = path.join(tmpDir, 'integration.db');
fs.copyFileSync(sourceDb, tmpDb);

process.env.DATABASE_URL = `file:${tmpDb}`;
process.env.SAFESCRIPT_DISABLE_SIDE_EFFECTS = '1';
process.env.SAFESCRIPT_DISABLE_DDI_MODEL = '1';
process.env.SAFESCRIPT_DISABLE_CONTEXT_AI = '1';
process.env.SAFESCRIPT_DISABLE_AUDIT_LOG = '1';
process.env.NODE_ENV = 'test';
process.env.SAFESCRIPT_AI_ARTIFACT_DIR = path.join(tmpDir, 'ai-artifacts');
process.env.SAFESCRIPT_CANDIDATE_DIR = path.join(process.env.SAFESCRIPT_AI_ARTIFACT_DIR, 'candidate-batches');
fs.mkdirSync(process.env.SAFESCRIPT_AI_ARTIFACT_DIR, { recursive: true });
fs.copyFileSync(path.join(__dirname, '..', '..', '..', 'ai_service', 'ai_brain.pkl'), path.join(process.env.SAFESCRIPT_AI_ARTIFACT_DIR, 'ai_brain.pkl'));

// Fail Mongo audit writes immediately instead of buffering for 10s.
const mongoose = require('mongoose');
mongoose.set('bufferCommands', false);

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

let server;
let aiServer;
let app;
let baseUrl;
let aiReloads = [];
let activeAiPath = 'ai_brain.pkl';
let doctor;
let patient;
let ibuprofenMedicine;
let warfarinMedicine;
let unrelatedMedicine;
let doctorToken;
let adminToken;
let forcedPrescriptionId;

function request(method, urlPath, body, extraHeaders = {}) {
  const data = body === undefined ? null : JSON.stringify(body);
  const url = new URL(urlPath, baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        method,
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...extraHeaders },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = raw ? JSON.parse(raw) : null;
          } catch {
            parsed = raw;
          }
          resolve({ status: res.statusCode, body: parsed });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

test.before(async () => {
  aiReloads = [];
  aiServer = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ context_model_path: activeAiPath, context_model_version: activeAiPath }));
    }
    if (req.method === 'POST' && req.url === '/admin/reload-context-model') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        if (req.headers['x-safescript-admin-token'] !== 'integration-secret') {
          res.writeHead(403); return res.end('{}');
        }
        const requestBody = JSON.parse(body);
        activeAiPath = requestBody.model_path;
        aiReloads.push(requestBody);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'RELOADED' }));
      });
      return;
    }
    res.writeHead(404); res.end('{}');
  });
  await new Promise((resolve) => aiServer.listen(0, '127.0.0.1', resolve));
  process.env.SAFESCRIPT_CONTEXT_AI_URL = `http://127.0.0.1:${aiServer.address().port}/predict`;
  process.env.SAFESCRIPT_MODEL_ADMIN_TOKEN = 'integration-secret';
  app = require('../../src/index');
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  doctor = await prisma.doctor.findFirst();
  assert.ok(doctor, 'seed database must contain a doctor');
  const doctorLogin = await request('POST', '/login', { email: doctor.email, password: 'password123' });
  const adminLogin = await request('POST', '/login', { email: 'admin@safescript.com', password: 'password123' });
  assert.equal(doctorLogin.status, 200);
  assert.equal(adminLogin.status, 200);
  doctorToken = doctorLogin.body.token;
  adminToken = adminLogin.body.token;

  ibuprofenMedicine = await prisma.medicine.findFirst({ where: { name: 'Advil 200mg' } });
  warfarinMedicine = await prisma.medicine.findFirst({ where: { name: 'Coumadin 5mg' } });
  unrelatedMedicine = await prisma.medicine.findFirst({ where: { name: 'Sudafed 30mg' } });
  assert.ok(ibuprofenMedicine && warfarinMedicine && unrelatedMedicine, 'seed medicines present');

  patient = await prisma.patient.create({
    data: {
      email: `integration-${Date.now()}@example.com`,
      password: 'not-used',
      name: 'Integration Test Patient',
      dateOfBirth: new Date('1955-05-05T00:00:00.000Z'),
      kidneyFunction: 'NORMAL',
      liverFunction: 'NORMAL',
      admissionStatus: 'OUTPATIENT',
      currentLocation: 'Test Clinic',
    },
  });

  await prisma.prescription.create({
    data: {
      doctorId: doctor.id,
      patientId: patient.id,
      medicineId: ibuprofenMedicine.id,
      status: 'ACTIVE',
      startDate: new Date(),
      frequency: 'Once daily',
    },
  });
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (aiServer) await new Promise((resolve) => aiServer.close(resolve));
  await prisma.$disconnect();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('GET /health reports the running engine', async () => {
  const res = await request('GET', '/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.engineVersion, 'safescript-engine-2.0.0');
});

test('GET /safety/engine-info exposes layers and traceability', async () => {
  const res = await request('GET', '/safety/engine-info');
  assert.equal(res.status, 200);
  assert.equal(res.body.failClosed, true);
  assert.ok(res.body.lookup.pairCount > 0);
  assert.ok(res.body.lookup.license.includes('CC BY-NC-SA'));
  assert.equal(res.body.layers.B.includes('DDInter'), true);
});

test('GET /safety/ddi/health returns 503 when the model is disabled', async () => {
  const res = await request('GET', '/safety/ddi/health');
  assert.equal(res.status, 503);
  assert.equal(res.body.available, false);
});

test('protected routes reject missing and invalid bearer tokens', async () => {
  assert.equal((await request('POST', '/prescribe', { patientId: patient.id, medicineId: warfarinMedicine.id, checkOnly: true })).status, 401);
  assert.equal((await request('GET', '/admin/logs')).status, 401);
  assert.equal((await request('GET', '/analytics/stats')).status, 401);
  assert.equal((await request('GET', '/analytics/global')).status, 401);
  assert.equal((await request('POST', '/review-override', { overrideId: 'missing', approvalStatus: 'APPROVED' })).status, 401);
  assert.equal((await request('GET', '/admin/feedback/review-queue', undefined, { Authorization: 'Bearer invalid-token-value-12345678901234567890' })).status, 401);
});

test('doctor sessions cannot perform admin actions while admins can access permitted admin resources', async () => {
  for (const [method, route, body] of [
    ['GET', '/admin/logs'],
    ['GET', '/admin/feedback/review-queue'],
    ['POST', '/admin/feedback/not-a-feedback/review', { status: 'APPROVED', trainingTarget: 'PATIENT_CONTEXT' }],
    ['POST', '/retrain', {}],
    ['GET', '/admin/settings'],
    ['GET', '/emergency-overrides'],
    ['GET', '/analytics/stats'],
    ['GET', '/analytics/global'],
  ]) {
    assert.equal((await request(method, route, body, { Authorization: `Bearer ${doctorToken}` })).status, 403, `${method} ${route}`);
  }
  assert.equal((await request('GET', '/admin/logs', undefined, { Authorization: `Bearer ${adminToken}` })).status, 200);
  assert.equal((await request('GET', '/analytics/global', undefined, { Authorization: `Bearer ${adminToken}` })).status, 200);
  assert.equal((await request('GET', '/admin/feedback/review-queue', undefined, { Authorization: `Bearer ${adminToken}` })).status, 200);
});

test('expired session tokens are rejected', async () => {
  const { issueSession } = require('../../src/auth/sessions');
  const expired = issueSession({ id: doctor.id }, 'DOCTOR').token;
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 13 * 60 * 60 * 1000;
    const response = await request('POST', '/prescribe', { patientId: patient.id, medicineId: warfarinMedicine.id, checkOnly: true }, { Authorization: `Bearer ${expired}` });
    assert.equal(response.status, 401);
  } finally {
    Date.now = originalNow;
  }
});

test('checkOnly diagnoses a known MAJOR pair without the model', async () => {
  const res = await request('POST', '/prescribe', {
    doctorId: 'spoofed-doctor-id',
    patientId: patient.id,
    medicineId: warfarinMedicine.id,
    checkOnly: true,
  }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'CRITICAL');
  assert.equal(res.body.decision, 'MAJOR INTERACTION');
  assert.equal(typeof res.body.explanation, 'string');
  assert.ok(Array.isArray(res.body.checks));
  assert.ok(Array.isArray(res.body.models));
  assert.ok(res.body.meta.counts.knownSeverity > 0);
  assert.equal(res.body.meta.ddiModel.available, false);
  assert.ok(res.body.alerts.length > 0);
});

test('checkOnly fails closed for pairs with no DDInter record', async () => {
  const res = await request('POST', '/prescribe', {
    doctorId: doctor.id,
    patientId: patient.id,
    medicineId: unrelatedMedicine.id,
    checkOnly: true,
  }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'REVIEW_REQUIRED');
  assert.equal(res.body.decision, 'UNVERIFIED');
  assert.ok(res.body.meta.counts.noRecord > 0);
  assert.ok(res.body.meta.unverifiedPairs.length > 0);
});

test('write path refuses to save a non-SAFE decision without force', async () => {
  const before = await prisma.prescription.count();
  const res = await request('POST', '/prescribe', {
    doctorId: doctor.id,
    patientId: patient.id,
    medicineId: warfarinMedicine.id,
  }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(res.status, 409);
  assert.equal(res.body.status, 'BLOCKED');
  assert.equal(res.body.safetyStatus, 'CRITICAL');
  const after = await prisma.prescription.count();
  assert.equal(after, before, 'no prescription may be written on a blocked attempt');
});

test('write path saves when a clinician explicitly forces the override', async () => {
  const before = await prisma.prescription.count();
  const res = await request('POST', '/prescribe', {
    doctorId: doctor.id,
    patientId: patient.id,
    medicineId: warfarinMedicine.id,
    force: true,
    overrideReason: 'Integration test: explicit clinician override',
    dosage: '5mg',
    frequency: 'Once daily',
    duration: 7,
  }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'SUCCESS');
  assert.equal(res.body.prescription.doctorId, doctor.id, 'persisted doctor identity comes from the authenticated session');
  forcedPrescriptionId = res.body.prescription.id;
  assert.equal(res.body.safety.status, 'CRITICAL');
  const after = await prisma.prescription.count();
  assert.equal(after, before + 1);
  assert.ok(res.body.prescription.endDate, 'duration must set an end date');
});

test('override review requires an authenticated doctor and records the reviewer from the session', async () => {
  const created = await prisma.emergencyOverride.create({ data: {
    prescriptionId: forcedPrescriptionId,
    doctorId: doctor.id,
    justification: 'Integration test review',
    patientCondition: 'Urgent',
    approvalStatus: 'PENDING',
  } });
  assert.equal((await request('POST', '/review-override', { overrideId: created.id, approvalStatus: 'APPROVED' })).status, 401);
  assert.equal((await request('POST', '/review-override', { overrideId: created.id, supervisorId: 'spoofed', approvalStatus: 'APPROVED' }, { Authorization: `Bearer ${adminToken}` })).status, 403);
  const reviewed = await request('POST', '/review-override', { overrideId: created.id, supervisorId: 'spoofed', approvalStatus: 'APPROVED', reviewNotes: 'Reviewed' }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(reviewed.status, 200);
  assert.equal(reviewed.body.override.supervisorId, doctor.id);
});

test('GET /analytics/global returns measured data and no fabricated impact metric', async () => {
  const res = await request('GET', '/analytics/global', undefined, { Authorization: `Bearer ${adminToken}` });
  assert.equal(res.status, 200);
  assert.equal(typeof res.body.totalPrescriptions, 'number');
  assert.equal(typeof res.body.blockedCount, 'number');
  assert.equal(typeof res.body.reviewRequiredCount, 'number');
  assert.ok(res.body.ddiLookup && res.body.ddiLookup.version.startsWith('ddi-lookup-'));
  assert.equal(res.body.estimatedLivesSaved, undefined);
  assert.ok(Array.isArray(res.body.disclaimers) && res.body.disclaimers.length > 0);
});

test('login responses never expose password hashes', async () => {
  const ok = await request('POST', '/login', {
    email: 'house@jhh.edu',
    password: 'password123',
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.role, 'DOCTOR');
  assert.equal(ok.body.user.password, undefined);
  assert.equal(JSON.stringify(ok.body).includes('$2a$'), false);
  assert.equal(JSON.stringify(ok.body).includes('$2b$'), false);

  const bad = await request('POST', '/login', {
    email: 'house@jhh.edu',
    password: 'definitely-wrong',
  });
  assert.equal(bad.status, 401);
  assert.equal(JSON.stringify(bad.body).includes('$2a$'), false);
});

test('doctor feedback stays pending until an authorised admin records an auditable decision', async () => {
  const doctorLogin = await request('POST', '/login', { email: doctor.email, password: 'password123' });
  const adminLogin = await request('POST', '/login', { email: 'admin@safescript.com', password: 'password123' });
  assert.equal(doctorLogin.status, 200);
  assert.equal(adminLogin.status, 200);
  doctorToken = doctorLogin.body.token;
  adminToken = adminLogin.body.token;

  const features = { age: 70, kidney: 'NORMAL', liver: 'NORMAL', admitted: 'Outpatient', drugA_class: 'NSAID', pathwayA: 'Renal', doseA: 'LOW', drugB_class: 'Anticoagulant', pathwayB: 'CYP2C9', doseB: 'LOW' };
  const submitted = await request('POST', '/feedback', {
    drugA: 'Ibuprofen', drugB: 'Warfarin', aiPrediction: 'MAJOR', doctorCorrection: 'MAJOR', reason: 'Integration review record',
    patientAge: 70, kidneyFunction: 'NORMAL', liverFunction: 'NORMAL', isAdmitted: false,
    predictionMetadata: { contextObservations: [{ features, prediction: 'MAJOR_RISK', modelVersion: 'baseline-test' }] },
    idempotencyKey: `integration-${Date.now()}`,
  }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(submitted.status, 201);
  assert.equal(submitted.body.feedback.reviewStatus, 'PENDING');

  const pendingQueue = await request('GET', '/admin/feedback/review-queue', undefined, { Authorization: `Bearer ${adminToken}` });
  const item = pendingQueue.body.find((entry) => entry.id === submitted.body.feedback.id);
  assert.ok(item);
  assert.equal(item.eligibleForContextTraining, true);

  const doctorReview = await request('POST', `/admin/feedback/${item.id}/review`, { status: 'APPROVED', trainingTarget: 'PATIENT_CONTEXT' }, { Authorization: `Bearer ${doctorToken}` });
  assert.equal(doctorReview.status, 403, 'doctors cannot approve feedback');

  const reviewed = await request('POST', `/admin/feedback/${item.id}/review`, { status: 'APPROVED', trainingTarget: 'PATIENT_CONTEXT', note: 'Reviewed for compatibility' }, { Authorization: `Bearer ${adminToken}` });
  assert.equal(reviewed.status, 200);
  const saved = await prisma.feedback.findUnique({ where: { id: item.id }, include: { reviews: true } });
  assert.equal(saved.reviewStatus, 'APPROVED');
  assert.equal(saved.trainingTarget, 'PATIENT_CONTEXT');
  assert.equal(saved.reviews.length, 1);
  assert.equal(saved.reviews[0].reviewerId, adminLogin.body.user.id);

  const status = await request('GET', '/admin/training/status', undefined, { Authorization: `Bearer ${adminToken}` });
  assert.equal(status.status, 200);
  assert.ok(status.body.eligibleFeedback >= 1);
  assert.equal(status.body.minimumEligibleFeedback, 10);
  const manualRun = await request('POST', '/retrain', {}, { Authorization: `Bearer ${adminToken}` });
  assert.equal(manualRun.status, 200);
  assert.match(manualRun.body.message, /Insufficient eligible patient-context feedback/);
  assert.equal(await prisma.trainingBatch.count(), 0, 'insufficient feedback must not create a batch or candidate');

  for (let index = 0; index < 9; index += 1) {
    const next = await request('POST', '/feedback', {
      drugA: `Ibuprofen ${index}`, drugB: 'Warfarin', aiPrediction: 'MAJOR', doctorCorrection: 'MAJOR', reason: `Approved training fixture ${index}`,
      predictionMetadata: { contextObservations: [{ features, prediction: 'MAJOR_RISK', modelVersion: 'baseline-test', drugA: 'Ibuprofen', drugB: 'Warfarin' }] },
      idempotencyKey: `integration-batch-${index}-${Date.now()}`,
    }, { Authorization: `Bearer ${doctorToken}` });
    assert.equal(next.status, 201);
    const decision = await request('POST', `/admin/feedback/${next.body.feedback.id}/review`, { status: 'APPROVED', trainingTarget: 'PATIENT_CONTEXT' }, { Authorization: `Bearer ${adminToken}` });
    assert.equal(decision.status, 200);
  }
  const trained = await request('POST', '/retrain', {}, { Authorization: `Bearer ${adminToken}` });
  assert.equal(trained.status, 200);
  assert.equal(trained.body.status, 'CANDIDATE_CREATED', JSON.stringify(trained.body));
  assert.equal(trained.body.candidate, true);
  const candidate = await prisma.modelVersion.findUnique({ where: { version: trained.body.version } });
  assert.equal(candidate.lifecycleStatus, 'CANDIDATE');
  assert.equal(candidate.isActive, false, 'candidate training must not deploy automatically');
  assert.equal(await prisma.trainingBatch.count({ where: { status: 'COMPLETED' } }), 1);

  const deployable = await prisma.modelVersion.create({ data: {
    version: `integration-deploy-${Date.now()}`, accuracy: 0.9, trainingSize: 800, feedbackCount: 10,
    isActive: false, modelPath: 'test-candidate.pkl', notes: 'Integration fixture', trainedBy: 'SYSTEM',
    lifecycleStatus: 'CANDIDATE', targetModel: 'PATIENT_CONTEXT', metricsJson: JSON.stringify({ gatePassed: true }),
  } });
  fs.writeFileSync(path.join(process.env.SAFESCRIPT_AI_ARTIFACT_DIR, 'test-candidate.pkl'), 'isolated integration candidate');
  const deployment = await request('POST', `/admin/models/${deployable.id}/deploy`, { note: 'Deployment integration fixture' }, { Authorization: `Bearer ${adminToken}` });
  assert.equal(deployment.status, 200);
  assert.equal((await prisma.modelVersion.findUnique({ where: { id: deployable.id } })).isActive, true);
  assert.equal(aiReloads.at(-1).model_path, 'test-candidate.pkl');
  const priorRuntime = await prisma.modelVersion.findFirst({ where: { lifecycleStatus: 'SUPERSEDED', modelPath: 'ai_brain.pkl' }, orderBy: { createdAt: 'desc' } });
  assert.ok(priorRuntime, 'the actual pre-deployment runtime artifact is recorded for rollback');
  const rollback = await request('POST', `/admin/models/${priorRuntime.id}/rollback`, { note: 'Rollback integration fixture' }, { Authorization: `Bearer ${adminToken}` });
  assert.equal(rollback.status, 200);
  assert.equal((await prisma.modelVersion.findUnique({ where: { id: priorRuntime.id } })).isActive, true);
  assert.equal(aiReloads.at(-1).model_path, 'ai_brain.pkl');

  const unauthorised = await request('POST', '/feedback', {
    drugA: 'A', drugB: 'B', aiPrediction: 'MAJOR', doctorCorrection: 'MAJOR', reason: 'must not write',
  });
  assert.equal(unauthorised.status, 401);
});
