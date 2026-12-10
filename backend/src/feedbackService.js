'use strict';

const crypto = require('crypto');

const CORRECTIONS = new Set([
  'SAFE', 'MINOR', 'MODERATE', 'MAJOR', 'MODERATE_RISK', 'MAJOR_RISK',
  'UNKNOWN', 'UNVERIFIED', 'REVIEW REQUIRED', 'NO KNOWN INTERACTION FOUND',
]);
const REVIEW_STATUSES = new Set(['APPROVED', 'REJECTED', 'NEEDS_MORE_INFORMATION']);
const TRAINING_TARGETS = new Set(['NONE', 'PATIENT_CONTEXT']);
// The context model's own target vocabulary. DDI severity labels are mapped
// only when adjudicated; MINOR has no compatible target and stays record-only.
const CONTEXT_LABELS = new Set(['SAFE', 'MODERATE_RISK', 'MAJOR_RISK']);
const CONTEXT_FEATURES = ['age', 'kidney', 'liver', 'admitted', 'drugA_class', 'pathwayA', 'doseA', 'drugB_class', 'pathwayB', 'doseB'];

function validateFeedback(body) {
  const errors = [];
  const textFields = ['drugA', 'drugB', 'aiPrediction', 'doctorCorrection', 'reason'];
  for (const key of textFields) {
    if (typeof body?.[key] !== 'string' || !body[key].trim()) errors.push(`${key} is required`);
    else if (body[key].length > (key === 'reason' ? 4000 : 300)) errors.push(`${key} is too long`);
  }
  if (typeof body?.doctorCorrection === 'string' && !CORRECTIONS.has(body.doctorCorrection.trim().toUpperCase())) {
    errors.push('doctorCorrection is not a supported review label');
  }
  if (body?.patientAge !== undefined && (!Number.isInteger(body.patientAge) || body.patientAge < 0 || body.patientAge > 125)) {
    errors.push('patientAge must be an integer between 0 and 125');
  }
  if (body?.isAdmitted !== undefined && typeof body.isAdmitted !== 'boolean') errors.push('isAdmitted must be boolean');
  for (const key of ['predictionMetadata', 'safetyFindings']) {
    if (body?.[key] !== undefined && (!body[key] || typeof body[key] !== 'object' || Array.isArray(body[key]))) errors.push(`${key} must be an object`);
    else if (body?.[key] !== undefined && JSON.stringify(body[key]).length > 32000) errors.push(`${key} exceeds 32KB`);
  }
  if (body?.idempotencyKey !== undefined && (typeof body.idempotencyKey !== 'string' || body.idempotencyKey.length < 8 || body.idempotencyKey.length > 128)) {
    errors.push('idempotencyKey must be 8–128 characters');
  }
  return errors;
}

function hasCompatibleContextExample(feedback) {
  const correction = String(feedback.doctorCorrection || '').toUpperCase();
  if (!['SAFE', 'MODERATE', 'MODERATE_RISK', 'MAJOR', 'MAJOR_RISK'].includes(correction)) return false;
  let metadata;
  try { metadata = JSON.parse(feedback.predictionMetadata || '{}'); } catch { return false; }
  const observations = metadata.contextObservations;
  if (!Array.isArray(observations) || observations.length !== 1) return false;
  const features = observations[0]?.features;
  return Boolean(features && CONTEXT_FEATURES.every((key) => features[key] !== undefined && features[key] !== null && String(features[key]).trim() !== ''));
}

function eligibleWhere() {
  return { reviewStatus: 'APPROVED', trainingTarget: 'PATIENT_CONTEXT', usedForRetraining: false };
}

function datasetDigest(rows) {
  const stable = rows.map((row) => `${row.id}\0${row.doctorCorrection}\0${row.predictionMetadata || ''}`).sort().join('\n');
  return crypto.createHash('sha256').update(stable).digest('hex');
}

module.exports = { CORRECTIONS, REVIEW_STATUSES, TRAINING_TARGETS, CONTEXT_LABELS, CONTEXT_FEATURES, validateFeedback, hasCompatibleContextExample, eligibleWhere, datasetDigest };
