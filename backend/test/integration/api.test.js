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

// Fail Mongo audit writes immediately instead of buffering for 10s.
const mongoose = require('mongoose');
mongoose.set('bufferCommands', false);

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const app = require('../../src/index');

let server;
let baseUrl;
let doctor;
let patient;
let ibuprofenMedicine;
let warfarinMedicine;
let unrelatedMedicine;

function request(method, urlPath, body) {
  const data = body === undefined ? null : JSON.stringify(body);
  const url = new URL(urlPath, baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        method,
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        headers: data
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
          : {},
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
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  doctor = await prisma.doctor.findFirst();
  assert.ok(doctor, 'seed database must contain a doctor');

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

test('checkOnly diagnoses a known MAJOR pair without the model', async () => {
  const res = await request('POST', '/prescribe', {
    doctorId: doctor.id,
    patientId: patient.id,
    medicineId: warfarinMedicine.id,
    checkOnly: true,
  });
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
  });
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
  });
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
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'SUCCESS');
  assert.equal(res.body.safety.status, 'CRITICAL');
  const after = await prisma.prescription.count();
  assert.equal(after, before + 1);
  assert.ok(res.body.prescription.endDate, 'duration must set an end date');
});

test('GET /analytics/global returns measured data and no fabricated impact metric', async () => {
  const res = await request('GET', '/analytics/global');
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
