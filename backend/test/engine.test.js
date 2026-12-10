'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const lookup = require('../src/safety/ddiLookup');
const identity = require('../src/safety/identity');
const {
  DECISION_ORDER,
  evaluatePrescription,
  chooseDecision,
  allergyMatch,
  mapModelPrediction,
  mapContextPrediction,
  parseDose,
  dosesPerDay,
  collectPairs,
} = require('../src/safety/engine');

function drug(name, extra = {}) {
  return { id: `drug-${name.toLowerCase().replace(/\s+/g, '-')}`, name,
    drugClass: extra.drugClass || 'Other', metabolicPathway: extra.metabolicPathway || 'Hepatic',
    maxDailyDosage: extra.maxDailyDosage || null, ...extra };
}
function medicine(name, drugs) {
  return { id: `med-${name}`, name, ingredients: drugs.map((d) => ({ drug: d, strength: '1 unit' })) };
}
function patient(overrides = {}) {
  return { id: 'patient-1', dateOfBirth: '1960-01-01T00:00:00.000Z', kidneyFunction: 'NORMAL',
    liverFunction: 'NORMAL', admissionStatus: 'OUTPATIENT', allergies: [], prescriptions: [], ...overrides };
}
const noModel = async () => ({ available: false, modelVersion: null, results: [], error: 'test: no model' });
const noContext = { enableContextAI: false };

test('Layer A normalizes case, aliases and generic/brand identities', () => {
  assert.equal(identity.normalizeDrugName('  ASPIRIN® '), 'aspirin');
  assert.equal(identity.canonicalName('Aspirin'), 'acetylsalicylic acid');
  const amox = drug('Amoxicillin');
  const brand = medicine('Amoxi Brand 500mg', [amox]);
  assert.equal(identity.resolveDrugIdentity('AMOXICILLIN', { drugs: [amox] }).status, 'RESOLVED');
  const resolvedBrand = identity.resolveDrugIdentity('AMOXI BRAND', { medicines: [brand] });
  assert.equal(resolvedBrand.status, 'RESOLVED');
  assert.equal(resolvedBrand.ingredients[0].canonical, 'amoxicillin');
});

test('Layer A returns UNKNOWN or AMBIGUOUS instead of guessing identity', () => {
  assert.equal(identity.resolveDrugIdentity('made-up tablet').status, 'UNKNOWN');
  const sameBrandA = medicine('SharedBrand', [drug('Amoxicillin')]);
  const sameBrandB = medicine('SharedBrand', [drug('Ibuprofen')]);
  assert.equal(identity.resolveDrugIdentity('SharedBrand', { medicines: [sameBrandA, sameBrandB] }).status, 'AMBIGUOUS');
});

test('ambiguous brand resolution is surfaced in the prescription decision', async () => {
  const result = await evaluatePrescription({ patient: patient(), newMedicine: { name: 'SharedBrand' },
    options: { ...noContext, catalogMedicines: [medicine('SharedBrand', [drug('Amoxicillin')]), medicine('SharedBrand', [drug('Ibuprofen')])] },
    gradePairs: noModel });
  assert.equal(result.decision, 'UNKNOWN');
  assert.equal(result.breakdown[0].identity, 'AMBIGUOUS');
});

test('Layer A detects duplicate canonical ingredients across aliases', async () => {
  const result = await evaluatePrescription({ patient: patient(),
    newMedicine: medicine('Dual analgesic', [drug('Aspirin'), drug('Acetylsalicylic acid')]),
    options: noContext, gradePairs: noModel });
  assert.equal(result.decision, 'REVIEW REQUIRED');
  assert.ok(result.alerts.some((item) => item.interactions.some((entry) => entry.type === 'DUPLICATE_INGREDIENT')));
});

test('Layer B checks existing interaction storage in either order and preserves source fields', async () => {
  let calls = 0;
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Coumadin', [drug('Warfarin')]),
    lookupInteraction: async (a, b) => {
      calls += 1;
      assert.deepEqual(new Set([a.name, b.name]), new Set(['Warfarin', 'Ibuprofen']));
      return [{ severity: 'MAJOR', description: 'Database description', mechanism: 'Database mechanism', source: 'Local Interaction table', drugAId: a.id, drugBId: b.id }];
    },
    options: noContext, gradePairs: noModel,
  });
  assert.equal(calls, 1, 'one lookup per unordered unique ingredient pair');
  assert.equal(result.decision, 'MAJOR INTERACTION');
  const finding = result.alerts[0].interactions.find((entry) => entry.type === 'DRUG_INTERACTION');
  assert.equal(finding.description, 'Database description');
  assert.equal(finding.mechanism, 'Database mechanism');
  assert.equal(finding.sources[0].name, 'Local Interaction table');
});

test('Layer B checks all unique pairs inside a combination medicine and deduplicates repeated records', async () => {
  let calls = 0;
  const result = await evaluatePrescription({ patient: patient(),
    newMedicine: medicine('Combination', [drug('Warfarin'), drug('Ibuprofen'), drug('Aspirin')]),
    lookupInteraction: async () => { calls += 1; return []; },
    gradePairs: noModel, options: noContext });
  assert.equal(calls, 3);
  assert.equal(result.meta.counts.pairsEvaluated, 3);
  assert.equal(collectPairs([drug('Warfarin'), drug('Warfarin')], [], true).length, 0);
});

test('Layer B includes every unique pair in the current active regimen', async () => {
  let calls = 0;
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [
      { medicine: medicine('Existing A', [drug('Ibuprofen')]) },
      { medicine: medicine('Existing B', [drug('Aspirin')]) },
    ] }),
    newMedicine: medicine('New', [drug('Loratadine')]),
    lookupInteraction: async () => { calls += 1; return []; },
    gradePairs: noModel,
    options: noContext,
  });
  assert.equal(calls, 3, 'new vs each active ingredient plus the existing active-active pair');
  assert.equal(result.meta.counts.pairsEvaluated, 3);
});

test('Layer B deterministic lookup checks both name orders and does not treat absence as safety', async () => {
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Unrelated', [drug('Guaifenesin')]),
    lookupInteraction: async () => [], gradePairs: async () => ({ available: true, results: [{ prediction: 'MAJOR' }] }),
    options: noContext,
  });
  assert.equal(result.decision, 'UNVERIFIED');
  assert.equal(result.status, 'REVIEW_REQUIRED');
  assert.equal(result.meta.counts.noRecord, 1);
  assert.equal(result.meta.ddiModel.available, null, 'model is not queried for a pair missing from DDInter');
});

test('Layer B lookup failure is surfaced and keeps absent pairs unverified', async () => {
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Unlisted', [drug('Clavulanic acid')]),
    lookupInteraction: async () => { throw new Error('database offline'); },
    options: noContext,
  });
  assert.equal(result.decision, 'UNVERIFIED');
  assert.ok(result.failures.some((failure) => failure.layer === 'B' && failure.reason === 'database offline'));
});

test('Layer C grades DDInter unknown severity and retains calibrated probabilities and provenance', async () => {
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Tylenol', [drug('Acetaminophen')]),
    gradePairs: async (pairs) => ({ available: true, modelVersion: 'test-model', results: pairs.map(() => ({ prediction: 'MAJOR', model_version: 'test-model', probabilities: { Minor: 0.05, Moderate: 0.1, Major: 0.85 } })) }),
    options: noContext,
  });
  assert.equal(result.decision, 'MAJOR INTERACTION');
  const finding = result.alerts[0].interactions.find((entry) => entry.type === 'DRUG_INTERACTION');
  assert.equal(finding.model.version, 'test-model');
  assert.equal(finding.model.probabilities.Major, 0.85);
  assert.ok(finding.sources.some((source) => source.name === 'DDInter'));
});

test('Layer C unavailable model yields REVIEW REQUIRED, never a safe output', async () => {
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Tylenol', [drug('Acetaminophen')]), gradePairs: noModel, options: noContext,
  });
  assert.equal(result.decision, 'REVIEW REQUIRED');
  assert.equal(result.meta.ddiModel.available, false);
  assert.ok(result.meta.failures.some((failure) => failure.layer === 'C'));
});

test('Layer C unknown model vocabulary never maps to SAFE', () => {
  assert.equal(mapModelPrediction('UNKNOWN'), null);
  assert.equal(mapModelPrediction('MAJOR'), 'MAJOR INTERACTION');
  assert.equal(mapModelPrediction('MODERATE'), 'MODERATE INTERACTION');
  assert.equal(mapModelPrediction('MINOR'), 'MINOR INTERACTION');
});

test('Layer D preserves supported patient-context categories and skips guessed values', async () => {
  const base = { patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Unknown relation', [drug('Guaifenesin')]), options: { enableContextAI: true }, gradePairs: noModel };
  let sent;
  const supported = await evaluatePrescription({ ...base,
    prescriptionContext: { doseCategoryA: 'medium', doseCategoryB: 'high' },
    contextAI: async (payload) => { sent = payload; return { prediction: 'MAJOR_RISK', confidence: 66, reason: 'context output' }; },
  });
  assert.equal(sent.kidney, 'NORMAL');
  assert.equal(sent.liver, 'NORMAL');
  assert.equal(sent.doseA, 'MEDIUM');
  assert.equal(supported.meta.contextAI.attempted, 1);
  assert.equal(supported.decision, 'REVIEW REQUIRED', 'context output requests review but does not label DDI severity');
  const unsupported = await evaluatePrescription({ ...base,
    patient: patient({ kidneyFunction: 'UNKNOWN', prescriptions: base.patient.prescriptions }),
    contextAI: async () => { throw new Error('must not be called for invented categories'); },
  });
  assert.equal(unsupported.meta.contextAI.attempted, 0);
  assert.equal(unsupported.meta.contextAI.skippedUnsupportedInput, 1);
});

test('Layer D context SAFE cannot downgrade deterministic serious interactions', async () => {
  const result = await evaluatePrescription({
    patient: patient({ prescriptions: [{ medicine: medicine('Advil', [drug('Ibuprofen')]) }] }),
    newMedicine: medicine('Coumadin', [drug('Warfarin')]),
    contextAI: async () => ({ prediction: 'SAFE', confidence: 99 }),
    prescriptionContext: { doseCategoryA: 'MEDIUM', doseCategoryB: 'MEDIUM' },
    options: { enableContextAI: true }, gradePairs: async (pairs) => ({ available: true, results: pairs.map(() => ({ prediction: 'MINOR' })) }),
  });
  assert.equal(result.decision, 'MAJOR INTERACTION');
});

test('Layer E documented allergy requires review and maps to legacy hard-block status', async () => {
  const result = await evaluatePrescription({ patient: patient({ allergies: [{ substance: 'Penicillin', severity: 'SEVERE' }] }),
    newMedicine: medicine('Amoxil', [drug('Amoxicillin')]), gradePairs: noModel, options: noContext });
  assert.equal(result.decision, 'REVIEW REQUIRED');
  assert.equal(result.status, 'ALLERGY_BLOCK');
  assert.ok(result.alerts[0].interactions.some((entry) => entry.type === 'ALLERGY'));
});

test('Layer E only uses configured allergy matches', () => {
  assert.ok(allergyMatch({ substance: 'NSAIDs' }, drug('Ibuprofen', { drugClass: 'NSAID' })));
  assert.equal(allergyMatch({ substance: 'Peanuts' }, drug('Warfarin')), null);
});

test('Layer E dose/frequency compares only parseable values against stored max dosage', async () => {
  assert.equal(parseDose('1 g'), 1000000);
  assert.equal(dosesPerDay('Every 6 hours'), 4);
  const result = await evaluatePrescription({ patient: patient(),
    newMedicine: medicine('Acetaminophen', [drug('Acetaminophen', { maxDailyDosage: '4000mg' })]),
    prescriptionContext: { dosage: '1500mg', frequency: 'Three times daily', route: 'oral' },
    gradePairs: noModel, options: noContext });
  assert.equal(result.decision, 'REVIEW REQUIRED');
  assert.ok(result.checks.some((check) => check.name === 'dosage and frequency' && check.state === 'REVIEW REQUIRED'));
});

test('Layer E reports age, route and contraindication checks unavailable without rule data', async () => {
  const result = await evaluatePrescription({ patient: patient(), newMedicine: medicine('Simple', [drug('Loratadine')]),
    prescriptionContext: { route: 'oral' }, gradePairs: noModel, options: noContext });
  assert.equal(result.decision, 'NO KNOWN INTERACTION FOUND');
  assert.ok(result.checks.some((check) => check.name.startsWith('age') && check.state === 'NOT EVALUATED'));
  assert.ok(result.checks.some((check) => check.name === 'route' && check.state === 'NOT EVALUATED'));
  assert.ok(result.checks.some((check) => check.name === 'other contraindications' && check.state === 'NOT EVALUATED'));
});

test('Layer E detects duplicate active ingredients with canonical names', async () => {
  const result = await evaluatePrescription({ patient: patient({ prescriptions: [{ medicine: medicine('Aspirin', [drug('Aspirin')]) }] }),
    newMedicine: medicine('ASA', [drug('Acetylsalicylic acid')]), gradePairs: noModel, options: noContext });
  assert.equal(result.decision, 'REVIEW REQUIRED');
  assert.ok(result.alerts[0].interactions.some((entry) => entry.type === 'DUPLICATE_INGREDIENT'));
});

test('Layer F uses declared precedence and deterministic major cannot be downgraded', async () => {
  assert.deepEqual(DECISION_ORDER, ['MAJOR INTERACTION', 'MODERATE INTERACTION', 'REVIEW REQUIRED', 'UNVERIFIED', 'UNKNOWN', 'MINOR INTERACTION', 'NO KNOWN INTERACTION FOUND']);
  assert.equal(chooseDecision(['UNVERIFIED', 'MAJOR INTERACTION', 'REVIEW REQUIRED']), 'MAJOR INTERACTION');
  assert.equal(chooseDecision(['MINOR INTERACTION', 'REVIEW REQUIRED']), 'REVIEW REQUIRED');
  assert.equal(chooseDecision(['MINOR INTERACTION', 'UNVERIFIED']), 'UNVERIFIED');
  assert.equal(chooseDecision(['UNKNOWN', 'NO KNOWN INTERACTION FOUND']), 'UNKNOWN');
});

test('Layer F explains checks, data, models, and unknown outcomes', async () => {
  const result = await evaluatePrescription({ patient: patient(), newMedicine: medicine('Mystery', [drug('Unknown compound')]),
    options: { ...noContext, catalogDrugs: [drug('Loratadine')] }, gradePairs: noModel });
  assert.equal(result.decision, 'UNKNOWN');
  assert.ok(result.explanation.includes('identity'));
  assert.ok(result.checks.some((check) => check.layer === 'A'));
  assert.ok(Array.isArray(result.sources));
  assert.ok(Array.isArray(result.models));
});

test('context model never translates SAFE into clearing evidence', () => {
  assert.equal(mapContextPrediction('SAFE'), null);
  assert.equal(mapContextPrediction('MAJOR_RISK'), 'MODERATE INTERACTION');
});
