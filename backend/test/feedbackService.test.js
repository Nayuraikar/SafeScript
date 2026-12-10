'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const feedbackService = require('../src/feedbackService');
const { nextScheduledAt, transformFeedback } = require('../src/scheduler');

test('feedback compatibility keeps DDI MINOR out of patient-context targets', () => {
  const metadata = JSON.stringify({ contextObservations: [{ features: Object.fromEntries(feedbackService.CONTEXT_FEATURES.map((key) => [key, key === 'age' ? 40 : 'present'])) }] });
  assert.equal(feedbackService.hasCompatibleContextExample({ doctorCorrection: 'MINOR', predictionMetadata: metadata }), false);
  assert.equal(feedbackService.hasCompatibleContextExample({ doctorCorrection: 'SAFE', predictionMetadata: metadata }), true);
  assert.equal(feedbackService.hasCompatibleContextExample({ doctorCorrection: 'MAJOR', predictionMetadata: metadata }), true);
  assert.equal(feedbackService.hasCompatibleContextExample({ doctorCorrection: 'MAJOR', predictionMetadata: JSON.stringify({ contextObservations: [{ features: JSON.parse(metadata).contextObservations[0].features }, { features: JSON.parse(metadata).contextObservations[0].features }] }) }), false);
});

test('approved feedback labels map only to patient-context model vocabulary', () => {
  const metadata = JSON.stringify({ contextObservations: [{ features: { age: 64, kidney: 'NORMAL', liver: 'NORMAL', admitted: 'Outpatient', drugA_class: 'NSAID', pathwayA: 'Renal', doseA: 'LOW', drugB_class: 'Anticoagulant', pathwayB: 'CYP2C9', doseB: 'LOW' } }] });
  const row = transformFeedback({ id: 'feedback-1', doctorCorrection: 'MAJOR', predictionMetadata: metadata });
  assert.equal(row.Risk_Label, 'MAJOR_RISK');
  assert.equal(row.Age, 64);
  assert.throws(() => transformFeedback({ id: 'feedback-minor', doctorCorrection: 'MINOR', predictionMetadata: metadata }), /unsupported/);
});

test('monthly scheduler reports its next UTC run and invalid expressions fail closed', () => {
  assert.equal(nextScheduledAt('0 0 1 * *', new Date('2026-12-10T10:00:00.000Z')), '2027-01-01T00:00:00.000Z');
  assert.equal(nextScheduledAt('not a cron', new Date()), null);
});
