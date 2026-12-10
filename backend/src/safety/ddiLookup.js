'use strict';

/**
 * Layer A/B — catalogue normalisation + deterministic DDInter lookup.
 *
 * The lookup file is distilled from the eight DDInter source CSVs supplied
 * with the notebook model bundle. It contains only pairs where BOTH drugs are
 * present in the SafeScript catalogue. Severity precedence is
 * Major > Moderate > Minor > Unknown. The raw DDInter IDs and source file are
 * retained for traceability.
 *
 * IMPORTANT: absence of a record is NEVER evidence of safety. Callers must
 * treat `null` from `getPairRecord()` as UNVERIFIED and fail closed.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LOOKUP_PATH = path.join(__dirname, '..', 'data', 'ddi_lookup.json');
const rawBytes = fs.readFileSync(LOOKUP_PATH);
const DATA = JSON.parse(rawBytes.toString('utf8'));

const ALIASES = Object.freeze({ ...(DATA.aliases || {}) });
const UNCOVERED = new Set(
  (DATA.uncovered_catalogue_drugs || []).map((d) => String(d).trim().toLowerCase())
);

const lookupVersion = `ddi-lookup-${crypto
  .createHash('sha256')
  .update(rawBytes)
  .digest('hex')
  .slice(0, 12)}`;

function normalizeDrugName(name) {
  return String(name || '').trim().toLowerCase();
}

/** Map application catalogue names onto the DDInter/model vocabulary. */
function canonicalDrugName(name) {
  const n = normalizeDrugName(name);
  return ALIASES[n] || n;
}

/** Stable unordered key for a drug pair. */
function pairKey(a, b) {
  return [canonicalDrugName(a), canonicalDrugName(b)].sort().join('|');
}

/** Deterministic record: { severity, level, ddinter_id_a, ... } or null. */
function getPairRecord(a, b) {
  return DATA.pairs[pairKey(a, b)] || null;
}

/** True when the drug is absent from both DDInter and the model vocabulary. */
function isUncoveredDrug(name) {
  return UNCOVERED.has(normalizeDrugName(name));
}

module.exports = {
  lookupVersion,
  generated: DATA.generated,
  source: DATA.source,
  license: DATA.license,
  sourceFiles: DATA.source_files,
  pairCount: DATA.pair_count,
  levelCounts: DATA.level_counts,
  aliases: ALIASES,
  normalizeDrugName,
  canonicalDrugName,
  pairKey,
  getPairRecord,
  isUncoveredDrug,
};
