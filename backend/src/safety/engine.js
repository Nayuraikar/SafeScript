'use strict';

/**
 * Layered prescription safety evaluation. All external catalog, interaction,
 * model, and context lookups are injected so this module can run offline.
 * It never treats a missing interaction record or unavailable model as safe.
 */

const lookup = require('./ddiLookup');
const identity = require('./identity');

const ENGINE_VERSION = 'safescript-engine-2.0.0';
const DECISION_ORDER = Object.freeze([
  'MAJOR INTERACTION',
  'MODERATE INTERACTION',
  'REVIEW REQUIRED',
  'UNVERIFIED',
  'UNKNOWN',
  'MINOR INTERACTION',
  'NO KNOWN INTERACTION FOUND',
]);
const DECISION_RANK = Object.freeze(Object.fromEntries(DECISION_ORDER.map((decision, index) => [decision, DECISION_ORDER.length - index])));
const LEGACY_STATUS = Object.freeze({
  'MAJOR INTERACTION': 'CRITICAL',
  'MODERATE INTERACTION': 'WARNING',
  'MINOR INTERACTION': 'MINOR',
  'NO KNOWN INTERACTION FOUND': 'SAFE_CHECK',
  UNKNOWN: 'UNKNOWN',
  UNVERIFIED: 'REVIEW_REQUIRED',
  'REVIEW REQUIRED': 'REVIEW_REQUIRED',
});
const SEVERITY_DECISION = Object.freeze({ MAJOR: 'MAJOR INTERACTION', MODERATE: 'MODERATE INTERACTION', MINOR: 'MINOR INTERACTION' });
const SEVERITY_ORDER = Object.freeze({ MINOR: 1, MODERATE: 2, MAJOR: 3 });

// This subset is limited to explicit ingredient/class matches already
// represented by patient allergy and drug catalogue fields. Penicillin
// derivatives are not generalized to cephalosporins: cross-reactivity depends
// on side chains and clinical history (CDC guidance:
// https://www.cdc.gov/std/treatment-guidelines/penicillin-allergy.htm).
const ALLERGY_CLASS_MEMBERS = Object.freeze({
  penicillin: ['amoxicillin', 'ampicillin', 'piperacillin', 'penicillin g', 'penicillin v'],
  'penicillin g': ['amoxicillin', 'ampicillin', 'piperacillin'],
  'beta-lactam': ['amoxicillin', 'ampicillin', 'piperacillin', 'penicillin g', 'penicillin v'],
  nsaid: ['aspirin', 'acetylsalicylic acid', 'ibuprofen', 'naproxen', 'celecoxib', 'diclofenac', 'meloxicam'],
  nsaids: ['aspirin', 'acetylsalicylic acid', 'ibuprofen', 'naproxen', 'celecoxib', 'diclofenac', 'meloxicam'],
  opioid: ['hydrocodone', 'oxycodone', 'tramadol', 'buprenorphine', 'codeine', 'morphine', 'fentanyl'],
  opioids: ['hydrocodone', 'oxycodone', 'tramadol', 'buprenorphine', 'codeine', 'morphine', 'fentanyl'],
});

function text(value) {
  return identity.normalizeDrugName(value);
}

function knownSeverity(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'SEVERE' || normalized === 'CRITICAL') return 'MAJOR';
  if (normalized === 'WARNING') return 'MODERATE';
  return SEVERITY_ORDER[normalized] ? normalized : null;
}

function mapModelPrediction(prediction) {
  return SEVERITY_DECISION[String(prediction || '').trim().toUpperCase()] || null;
}

function mapContextPrediction(prediction) {
  const value = String(prediction || '').trim().toUpperCase();
  if (value === 'MAJOR_RISK' || value === 'SEVERE' || value === 'MAJOR') return 'MODERATE INTERACTION';
  if (value === 'MODERATE_RISK' || value === 'MODERATE') return 'MODERATE INTERACTION';
  return null; // SAFE and unknown context outputs cannot clear a finding.
}

function chooseDecision(decisions) {
  return decisions.reduce((best, current) => (
    DECISION_RANK[current] > DECISION_RANK[best] ? current : best
  ), 'NO KNOWN INTERACTION FOUND');
}

function normalizeSeverityRecord(record, sourceFallback) {
  if (!record) return null;
  const severity = knownSeverity(record.severity || record.level);
  return {
    severity,
    description: record.description || null,
    mechanism: record.mechanism || null,
    source: record.source || sourceFallback,
    source_file: record.source_file || null,
    ids: [record.drugAId, record.drugBId].filter(Boolean),
    ddinter_id_a: record.ddinter_id_a || null,
    ddinter_id_b: record.ddinter_id_b || null,
    raw: record,
  };
}

function strongerSeverity(...values) {
  return values.filter(Boolean).sort((a, b) => SEVERITY_ORDER[b] - SEVERITY_ORDER[a])[0] || null;
}

function normalizePairKey(a, b) {
  return [a, b].sort().join('|');
}

function gatherActiveIngredients(patient, options) {
  const resolved = [];
  const identityIssues = [];
  for (const prescription of patient.prescriptions || []) {
    const medication = identity.resolveMedication(prescription.medicine, options);
    if (medication.status !== 'RESOLVED') {
      identityIssues.push({
        medication: prescription.medicine?.name || null,
        status: medication.status,
        source: 'Active prescription ingredient records',
      });
    }
    for (const ingredient of medication.ingredients) {
      if (ingredient.status !== 'RESOLVED') continue;
      resolved.push({ ...ingredient, prescription });
    }
  }
  return { ingredients: resolved, identityIssues };
}

function resolveAllergyMatch(allergy, drug) {
  const substance = text(allergy?.substance);
  const name = text(drug?.name);
  const drugClass = text(drug?.drugClass);
  if (!substance) return null;
  const canonicalSubstance = lookup.canonicalDrugName(substance);
  const canonicalDrug = lookup.canonicalDrugName(name);
  if (canonicalSubstance === canonicalDrug || substance === name || substance === drugClass) {
    return { kind: 'exact' };
  }
  if (ALLERGY_CLASS_MEMBERS[substance]?.includes(canonicalDrug)) return { kind: 'documented-class-match' };
  return null;
}

function parseDose(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(mcg|μg|µg|ug|mg|g)$/);
  if (!match) return null;
  const multipliers = { mcg: 1, 'μg': 1, 'µg': 1, ug: 1, mg: 1000, g: 1000000 };
  return Number(match[1]) * multipliers[match[2]];
}

function dosesPerDay(value) {
  const frequency = text(value);
  const known = {
    'once daily': 1, 'daily': 1, 'twice daily': 2, 'two times daily': 2,
    'three times daily': 3, 'thrice daily': 3, 'four times daily': 4,
  };
  if (known[frequency]) return known[frequency];
  const every = frequency.match(/^every (\d+(?:\.\d+)?) hours?$/);
  if (!every) return null;
  const hours = Number(every[1]);
  return hours > 0 && 24 % hours === 0 ? 24 / hours : null;
}

function ageInYears(dateOfBirth, now = new Date()) {
  const dob = dateOfBirth ? new Date(dateOfBirth) : null;
  if (!dob || Number.isNaN(dob.getTime()) || dob > now) return null;
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age;
}

function collectPairs(newIngredients, activeIngredients, includeInternalPairs = true, includeActivePairs = true) {
  const pairs = new Map();
  const add = (left, right, scope) => {
    if (left.canonical === right.canonical) return;
    const key = normalizePairKey(left.canonical, right.canonical);
    const existing = pairs.get(key);
    if (existing) {
      existing.scopes.add(scope);
      return;
    }
    pairs.set(key, { key, drugA: left, drugB: right, canonicalA: key.split('|')[0], canonicalB: key.split('|')[1], scopes: new Set([scope]) });
  };
  for (const proposed of newIngredients) for (const active of activeIngredients) add(proposed, active, 'new-vs-active');
  if (includeInternalPairs) {
    for (let i = 0; i < newIngredients.length; i += 1) {
      for (let j = i + 1; j < newIngredients.length; j += 1) add(newIngredients[i], newIngredients[j], 'within-medicine');
    }
  }
  if (includeActivePairs) {
    for (let i = 0; i < activeIngredients.length; i += 1) {
      for (let j = i + 1; j < activeIngredients.length; j += 1) add(activeIngredients[i], activeIngredients[j], 'active-regimen');
    }
  }
  return [...pairs.values()].map((pair) => ({ ...pair, scopes: [...pair.scopes] }));
}

function makeItem(drug) {
  return { name: drug.name, canonical: drug.canonical, identity: drug.matchedBy || 'medicine-ingredient', status: 'SAFE', interactions: [] };
}

function addItemFinding(item, legacyStatus, finding) {
  if (!item) return;
  const priority = { SAFE: 0, MINOR: 1, WARNING: 2, REVIEW_REQUIRED: 3, UNKNOWN: 3, CRITICAL: 4 };
  if ((priority[legacyStatus] ?? 0) > (priority[item.status] ?? 0)) item.status = legacyStatus;
  const signature = [finding.type, finding.conflict, finding.source, finding.reason].join('|');
  if (!item.interactions.some((entry) => entry._signature === signature)) {
    item.interactions.push({ ...finding, _signature: signature });
  }
}

function decisionToLegacy(decision, allergyPresent) {
  if (allergyPresent && decision === 'REVIEW REQUIRED') return 'ALLERGY_BLOCK';
  return LEGACY_STATUS[decision] || 'UNKNOWN';
}

function contextInputs(patient, newDrug, otherDrug, prescriptionContext = {}) {
  const age = ageInYears(patient.dateOfBirth);
  const kidney = String(patient.kidneyFunction || '').toUpperCase();
  const liver = String(patient.liverFunction || '').toUpperCase();
  const admission = patient.admissionStatus === 'ADMITTED' ? 'Admitted' : patient.admissionStatus === 'OUTPATIENT' ? 'Outpatient' : null;
  const doseA = prescriptionContext.doseCategoryA || newDrug.doseCategory;
  const doseB = prescriptionContext.doseCategoryB || otherDrug.doseCategory || otherDrug.prescription?.doseCategory;
  if (age === null || !['NORMAL', 'LOW', 'FAILURE'].includes(kidney) || !['NORMAL', 'FATTY', 'CIRRHOSIS'].includes(liver) || !admission || !['LOW', 'MEDIUM', 'HIGH'].includes(String(doseA || '').toUpperCase()) || !['LOW', 'MEDIUM', 'HIGH'].includes(String(doseB || '').toUpperCase())) return null;
  if (!newDrug.drugClass || !newDrug.metabolicPathway || !otherDrug.drugClass || !otherDrug.metabolicPathway) return null;
  return {
    age,
    kidney,
    liver,
    admitted: admission,
    drugA_class: newDrug.drugClass,
    pathwayA: newDrug.metabolicPathway,
    doseA: String(doseA).toUpperCase(),
    drugB_class: otherDrug.drugClass,
    pathwayB: otherDrug.metabolicPathway,
    doseB: String(doseB).toUpperCase(),
  };
}

function evaluateDose(drug, medication, prescriptionContext, isSingleIngredientMedication) {
  const dosage = prescriptionContext.dosage;
  const frequency = prescriptionContext.frequency;
  const max = parseDose(drug.maxDailyDosage);
  if (!dosage || !frequency || !isSingleIngredientMedication || max === null) {
    return { state: 'NOT_EVALUATED', source: drug.maxDailyDosage ? 'Drug.maxDailyDosage' : null,
      reason: !drug.maxDailyDosage ? 'No maximum daily dosage is stored for this ingredient.' : 'Dose, frequency, or single-ingredient mapping is insufficient for a supported comparison.' };
  }
  const perAdministration = parseDose(dosage);
  const count = dosesPerDay(frequency);
  if (perAdministration === null || count === null) {
    return { state: 'NOT_EVALUATED', source: 'Drug.maxDailyDosage', reason: 'Dosage or frequency format cannot be interpreted without assumptions.' };
  }
  if (perAdministration * count > max) {
    return { state: 'REVIEW REQUIRED', source: 'Drug.maxDailyDosage', maximum: drug.maxDailyDosage,
      reason: `Entered daily amount exceeds the stored maximum daily dosage of ${drug.maxDailyDosage}.` };
  }
  return { state: 'PASS', source: 'Drug.maxDailyDosage', maximum: drug.maxDailyDosage, reason: 'Entered daily amount is at or below the stored maximum daily dosage.' };
}

function makePairFinding(pair, decision, deterministic, modelResult) {
  const legacyStatus = decision === 'MAJOR INTERACTION' ? 'CRITICAL'
    : decision === 'MODERATE INTERACTION' ? 'WARNING'
      : decision === 'MINOR INTERACTION' ? 'MINOR'
        : decision === 'UNKNOWN' ? 'UNKNOWN'
          : decision === 'REVIEW REQUIRED' || decision === 'UNVERIFIED' ? 'REVIEW_REQUIRED' : 'SAFE';
  const local = deterministic.local;
  const ddinter = deterministic.ddinter;
  const sourceRecords = [local, ddinter].filter(Boolean);
  const sourceNames = sourceRecords.map((record) => record.source);
  let reason;
  if (decision === 'UNVERIFIED') reason = 'No matching interaction record was found. This is not evidence that the pair is safe; clinician review is required.';
  else if (decision === 'UNKNOWN') reason = 'One or both drug identities could not be resolved to a supported ingredient.';
  else if (decision === 'REVIEW REQUIRED' && ddinter?.severity === null) reason = `DDInter lists the pair without a severity and the model could not grade it (${modelResult?.reason || 'model unavailable'}).`;
  else if (local?.description) reason = local.description;
  else if (ddinter?.severity) reason = `DDInter records this pair as ${ddinter.severity}.`;
  else reason = 'Model severity estimate is advisory and applies only to a DDInter-listed pair.';

  return {
    status: legacyStatus,
    interaction: {
      type: 'DRUG_INTERACTION',
      conflict: pair.drugB.drug.name,
      scope: pair.scopes,
      source: sourceNames.length ? sourceNames.join(' + ') : 'No deterministic source record',
      sources: sourceRecords.map((record) => ({
        name: record.source,
        description: record.description,
        mechanism: record.mechanism,
        source_file: record.source_file,
        ddinter_id_a: record.ddinter_id_a,
        ddinter_id_b: record.ddinter_id_b,
      })),
      mechanism: local?.mechanism || null,
      mechanismStatus: local?.mechanism || ddinter?.mechanism ? 'AVAILABLE' : 'NOT STORED IN SOURCE DATA',
      description: local?.description || null,
      reason,
      layer: modelResult ? (ddinter?.severity ? 'B/C' : 'C') : (ddinter ? 'B' : local ? 'B' : 'A/B'),
      risk: decision === 'MAJOR INTERACTION' ? 'MAJOR' : decision === 'MODERATE INTERACTION' ? 'MODERATE' : decision === 'MINOR INTERACTION' ? 'MINOR' : decision,
      severity: decision,
      model: modelResult ? {
        name: 'DDInter LightGBM severity model',
        version: modelResult.model_version || deterministic.modelVersion || null,
        prediction: modelResult.prediction || 'UNKNOWN',
        probabilities: modelResult.probabilities || null,
        major_flag_at_recall_floor: modelResult.major_flag_at_recall_floor,
      } : null,
      evidence: {
        canonical_a: pair.canonicalA,
        canonical_b: pair.canonicalB,
        ddinter_level: ddinter?.raw?.level || null,
        source_file: ddinter?.source_file || null,
        local_interaction_ids: local?.ids || [],
      },
    },
  };
}

/**
 * Evaluate a proposed medication using only provided records and injected
 * services. `lookupInteraction(a,b)` should query the existing Interaction
 * table in both orders. `gradePairs` and `contextAI` are optional adapters.
 */
async function evaluatePrescription({
  patient = {},
  newMedicine,
  prescriptionContext = {},
  gradePairs,
  contextAI,
  lookupInteraction,
  getDdinterRecord = lookup.getPairRecord,
  resolveDrug = identity.resolveDrugIdentity,
  options = {},
}) {
  const opts = {
    includeInternalPairs: true,
    includeActivePairs: true,
    enableContextAI: process.env.SAFESCRIPT_DISABLE_CONTEXT_AI !== '1',
    maxContextPairs: Number(process.env.SAFESCRIPT_MAX_CONTEXT_PAIRS || 12),
    catalogDrugs: [],
    catalogMedicines: [],
    ...options,
  };
  const resolverOptions = { drugs: opts.catalogDrugs, medicines: opts.catalogMedicines, aliases: lookup.aliases, resolveDrug };
  const medication = identity.resolveMedication(newMedicine, resolverOptions);
  const proposedIngredients = medication.ingredients.filter((ingredient) => ingredient.status === 'RESOLVED')
    .map((ingredient) => ({ ...ingredient, canonical: ingredient.canonical || identity.canonicalName(ingredient.drug.name) }));
  const activeResolution = gatherActiveIngredients(patient, { ...resolverOptions, resolveDrug });
  const activeIngredients = activeResolution.ingredients.map((ingredient) => ({
    ...ingredient,
    canonical: ingredient.canonical || identity.canonicalName(ingredient.drug.name),
  }));
  const items = proposedIngredients.map((ingredient) => makeItem({ ...ingredient.drug, canonical: ingredient.canonical, matchedBy: ingredient.matchedBy }));
  const itemByCanonical = new Map(items.map((item) => [item.canonical, item]));
  const itemFor = (ingredient) => itemByCanonical.get(ingredient.canonical);
  const decisions = [];
  const checks = [];
  const failures = [];
  const sources = new Set();
  const models = [];

  // A. Resolution is explicit; unknown or ambiguous ingredients cannot clear.
  const identityResolved = medication.status === 'RESOLVED' && activeResolution.identityIssues.length === 0 && proposedIngredients.length > 0;
  checks.push({
    layer: 'A', name: 'drug identity resolution', state: identityResolved ? 'PASS' : 'UNKNOWN',
    source: 'Medicine, MedicineIngredient, Drug catalogue and configured aliases',
    details: {
      product: medication.name,
      matchedBy: medication.ingredients.map((ingredient) => ingredient.matchedBy),
      unresolvedProposed: medication.ingredients.filter((ingredient) => ingredient.status !== 'RESOLVED').map((ingredient) => ingredient.input || null),
      unresolvedActive: activeResolution.identityIssues,
    },
  });
  sources.add('SafeScript Medicine / MedicineIngredient / Drug catalogue');
  if (!identityResolved) {
    decisions.push('UNKNOWN');
    if (!medication.ingredients.length) {
      items.push({ name: medication.name || 'Unknown medication', canonical: null, identity: medication.status, status: 'UNKNOWN', interactions: [{
        type: 'IDENTITY', conflict: 'Drug identity', source: 'SafeScript drug catalogue', layer: 'A',
        reason: medication.status === 'AMBIGUOUS' ? 'The supplied name resolves to multiple distinct catalogue medicines.' : 'No supported ingredient identity could be resolved.',
      }] });
    }
    for (const ingredient of medication.ingredients.filter((entry) => entry.status !== 'RESOLVED')) {
      items.push({ name: ingredient.input || medication.name || 'Unknown ingredient', canonical: null, identity: ingredient.status, status: 'UNKNOWN', interactions: [{
        type: 'IDENTITY', conflict: 'Drug identity', source: 'SafeScript drug catalogue', layer: 'A',
        reason: ingredient.status === 'AMBIGUOUS' ? 'The supplied name resolves to multiple distinct catalogue medicines.' : 'No supported ingredient identity could be resolved.',
      }] });
    }
  }
  if (activeResolution.identityIssues.length) decisions.push('UNKNOWN');

  const pairs = collectPairs(proposedIngredients, activeIngredients, opts.includeInternalPairs, opts.includeActivePairs);
  checks.push({
    layer: 'A', name: 'duplicate ingredient detection', state: 'CHECKED',
    details: { uniqueProposedIngredients: new Set(proposedIngredients.map((ingredient) => ingredient.canonical)).size,
      activeIngredients: activeIngredients.length },
  });

  // E. Patient rules are evaluated before final aggregation; no hidden thresholds.
  const allergies = patient.allergies || [];
  let allergyPresent = false;
  for (const ingredient of proposedIngredients) {
    const item = itemFor(ingredient);
    for (const allergy of allergies) {
      const match = resolveAllergyMatch(allergy, ingredient.drug);
      if (!match) continue;
      allergyPresent = true;
      decisions.push('REVIEW REQUIRED');
      const reason = `Patient record lists an allergy to ${allergy.substance}; it matches ${ingredient.drug.name}${match.kind === 'documented-class-match' ? ' through the configured class rule' : ''}.`;
      addItemFinding(item, 'REVIEW_REQUIRED', { type: 'ALLERGY', conflict: allergy.substance, source: 'Patient allergy record', layer: 'E', reason, severity: allergy.severity || null });
      sources.add('Patient allergy record');
      checks.push({ layer: 'E', name: 'allergy', state: 'REVIEW REQUIRED', source: 'Patient allergy record', details: { drug: ingredient.drug.name, allergy: allergy.substance, severity: allergy.severity || null } });
    }
  }
  if (!allergies.length) checks.push({ layer: 'E', name: 'allergy', state: 'PASS', source: 'Patient allergy record', details: { entries: 0 } });

  const age = ageInYears(patient.dateOfBirth);
  checks.push({ layer: 'E', name: 'age / age-specific contraindications', state: 'NOT EVALUATED',
    source: 'Patient date of birth; no age-specific contraindication fields in Drug schema',
    details: { ageYears: age, reason: 'No drug-specific age limits are stored; no threshold was inferred.' } });
  for (const ingredient of proposedIngredients) {
    const pathway = text(ingredient.drug.metabolicPathway);
    const kidneyStatus = text(patient.kidneyFunction);
    const liverStatus = text(patient.liverFunction);
    let organRelevant = false;
    if (kidneyStatus && kidneyStatus !== 'normal' && (pathway.includes('renal') || pathway.includes('kidney'))) {
      organRelevant = true;
      decisions.push('REVIEW REQUIRED');
      addItemFinding(itemFor(ingredient), 'REVIEW_REQUIRED', {
        type: 'ORGAN_FUNCTION', conflict: 'Renal Function', source: 'Patient kidney status + Drug.metabolicPathway', layer: 'E',
        reason: `Kidney status is ${patient.kidneyFunction} and the catalogue identifies ${ingredient.drug.name} as ${ingredient.drug.metabolicPathway}; no dose-adjustment rule is stored, so clinician review is required.`,
      });
      sources.add('Patient kidney status');
      sources.add('Drug.metabolicPathway');
      checks.push({ layer: 'E', name: 'renal status', state: 'REVIEW REQUIRED', source: 'Patient record + Drug.metabolicPathway', details: { status: patient.kidneyFunction, pathway: ingredient.drug.metabolicPathway, rule: 'No numeric adjustment threshold inferred' } });
    }
    if (liverStatus && liverStatus !== 'normal' && (pathway.includes('liver') || pathway.includes('hepatic'))) {
      organRelevant = true;
      decisions.push('REVIEW REQUIRED');
      addItemFinding(itemFor(ingredient), 'REVIEW_REQUIRED', {
        type: 'ORGAN_FUNCTION', conflict: 'Hepatic Function', source: 'Patient liver status + Drug.metabolicPathway', layer: 'E',
        reason: `Liver status is ${patient.liverFunction} and the catalogue identifies ${ingredient.drug.name} as ${ingredient.drug.metabolicPathway}; no dose-adjustment rule is stored, so clinician review is required.`,
      });
      sources.add('Patient liver status');
      sources.add('Drug.metabolicPathway');
      checks.push({ layer: 'E', name: 'hepatic status', state: 'REVIEW REQUIRED', source: 'Patient record + Drug.metabolicPathway', details: { status: patient.liverFunction, pathway: ingredient.drug.metabolicPathway, rule: 'No numeric adjustment threshold inferred' } });
    }
    if (!organRelevant) checks.push({ layer: 'E', name: 'renal / hepatic status', state: 'NO MATCHING PATHWAY FLAG', source: 'Patient record + Drug.metabolicPathway', details: { kidney: patient.kidneyFunction || null, liver: patient.liverFunction || null, pathway: ingredient.drug.metabolicPathway || null } });

    const doseResult = evaluateDose(ingredient.drug, medication, prescriptionContext, proposedIngredients.length === 1);
    checks.push({ layer: 'E', name: 'dosage and frequency', state: doseResult.state, source: doseResult.source, details: { ingredient: ingredient.drug.name, ...doseResult } });
    if (doseResult.state === 'REVIEW REQUIRED') {
      decisions.push('REVIEW REQUIRED');
      addItemFinding(itemFor(ingredient), 'REVIEW_REQUIRED', { type: 'DOSE', conflict: 'Maximum daily dosage', source: doseResult.source, layer: 'E', reason: doseResult.reason, maximum: doseResult.maximum });
    }
    const route = prescriptionContext.route;
    const forbiddenRoutes = Array.isArray(ingredient.drug.contraindicatedRoutes) ? ingredient.drug.contraindicatedRoutes.map(text) : null;
    if (route && forbiddenRoutes) {
      const conflict = forbiddenRoutes.includes(text(route));
      checks.push({ layer: 'E', name: 'route', state: conflict ? 'REVIEW REQUIRED' : 'PASS', source: 'Drug.contraindicatedRoutes', details: { route, contraindicatedRoutes: forbiddenRoutes } });
      if (conflict) {
        decisions.push('REVIEW REQUIRED');
        addItemFinding(itemFor(ingredient), 'REVIEW_REQUIRED', { type: 'ROUTE', conflict: 'Contraindicated route', source: 'Drug.contraindicatedRoutes', layer: 'E', reason: `Route ${route} is listed as contraindicated for ${ingredient.drug.name}.` });
      }
    } else {
      checks.push({ layer: 'E', name: 'route', state: 'NOT EVALUATED', source: 'No route contraindication field in Drug schema', details: { route: route || null } });
    }
    const contraindications = Array.isArray(ingredient.drug.contraindications) ? ingredient.drug.contraindications : null;
    checks.push({ layer: 'E', name: 'other contraindications', state: contraindications ? 'DATA PRESENT; NO MATCHER CONFIGURED' : 'NOT EVALUATED', source: contraindications ? 'Drug.contraindications' : 'No contraindication field in Drug schema', details: contraindications || [] });
  }

  const activeCanonicalCounts = new Map();
  for (const ingredient of activeIngredients) activeCanonicalCounts.set(ingredient.canonical, (activeCanonicalCounts.get(ingredient.canonical) || 0) + 1);
  const proposedCanonicalCounts = new Map();
  for (const ingredient of proposedIngredients) proposedCanonicalCounts.set(ingredient.canonical, (proposedCanonicalCounts.get(ingredient.canonical) || 0) + 1);
  for (const ingredient of proposedIngredients) {
    const activeCount = activeCanonicalCounts.get(ingredient.canonical) || 0;
    const withinCount = proposedCanonicalCounts.get(ingredient.canonical) || 0;
    if (activeCount || withinCount > 1) {
      decisions.push('REVIEW REQUIRED');
      const reason = activeCount
        ? `${ingredient.drug.name} is already present in ${activeCount} active prescription ingredient record(s). Verify the intended cumulative therapy.`
        : `${ingredient.drug.name} appears more than once in the proposed medication ingredients.`;
      addItemFinding(itemFor(ingredient), 'REVIEW_REQUIRED', { type: 'DUPLICATE_INGREDIENT', conflict: ingredient.drug.name, source: 'Active prescriptions / MedicineIngredient records', layer: 'E', reason });
      sources.add('Active prescriptions / MedicineIngredient records');
    }
  }
  checks.push({ layer: 'E', name: 'duplicate active ingredients', state: decisions.includes('REVIEW REQUIRED') && proposedIngredients.some((ingredient) => activeCanonicalCounts.has(ingredient.canonical)) ? 'REVIEW REQUIRED' : 'CHECKED', source: 'Active prescriptions / MedicineIngredient records' });

  // B/C. Query the existing relational Interaction table and DDInter lookup.
  const pairEvidence = [];
  let localLookupAvailable = typeof lookupInteraction === 'function';
  if (!localLookupAvailable && pairs.length) {
    failures.push({ layer: 'B', service: 'Prisma Interaction table', reason: 'Interaction lookup adapter not configured' });
  }
  let ddinterLookupAvailable = true;
  for (const pair of pairs) {
    let localRecords = [];
    if (typeof lookupInteraction === 'function') {
      try {
        const value = await lookupInteraction(pair.drugA.drug, pair.drugB.drug);
        localRecords = Array.isArray(value) ? value : value ? [value] : [];
      } catch (error) {
        localLookupAvailable = false;
        failures.push({ layer: 'B', service: 'Prisma Interaction table', reason: error.message });
      }
    }
    const local = localRecords.map((record) => normalizeSeverityRecord(record, 'Prisma Interaction table'))
      .filter(Boolean)
      .sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity])[0] || null;
    let ddinterRaw = null;
    try {
      ddinterRaw = getDdinterRecord(pair.canonicalA, pair.canonicalB);
    } catch (error) {
      ddinterLookupAvailable = false;
      failures.push({ layer: 'B', service: 'DDInter deterministic lookup', reason: error.message });
    }
    const ddinter = ddinterRaw ? normalizeSeverityRecord(ddinterRaw, 'DDInter deterministic lookup') : null;
    if (local) sources.add(local.source);
    if (ddinter) sources.add(ddinter.source);
    pairEvidence.push({ pair, local, ddinter });
  }
  checks.push({ layer: 'B', name: 'relational deterministic interaction lookup', state: localLookupAvailable ? (pairs.length ? 'CHECKED' : 'NO PAIRS') : 'UNAVAILABLE', source: 'Prisma Interaction table', details: { uniquePairs: pairs.length } });
  checks.push({ layer: 'B', name: 'DDInter deterministic lookup', state: ddinterLookupAvailable ? 'CHECKED' : 'UNAVAILABLE', source: `DDInter ${lookup.lookupVersion}`, details: { uniquePairs: pairs.length, recordsFound: pairEvidence.filter((entry) => entry.ddinter).length } });

  // C. The model grades only DDInter-listed pairs, never an absent record.
  const modelEvidenceIndexes = pairEvidence.map((evidence, index) => evidence.ddinter ? index : -1).filter((index) => index >= 0);
  const modelInputs = modelEvidenceIndexes.map((index) => ({ a: pairEvidence[index].pair.canonicalA, b: pairEvidence[index].pair.canonicalB }));
  let modelResponse = { available: null, modelVersion: null, results: [], error: null };
  if (modelInputs.length) {
    if (typeof gradePairs !== 'function') {
      modelResponse = { available: false, modelVersion: null, results: [], error: 'DDI model adapter not configured' };
    } else {
      try {
        modelResponse = await gradePairs(modelInputs);
        if (!modelResponse || !Array.isArray(modelResponse.results)) throw new Error('Invalid DDI model response contract');
        if (modelResponse.results.length !== modelInputs.length) {
          modelResponse = {
            ...modelResponse,
            available: false,
            error: `DDI model returned ${modelResponse.results.length} results for ${modelInputs.length} submitted pairs`,
          };
          failures.push({ layer: 'C', service: 'DDInter LightGBM', reason: modelResponse.error });
        }
      } catch (error) {
        modelResponse = { available: false, modelVersion: null, results: [], error: error.message };
        failures.push({ layer: 'C', service: 'DDInter LightGBM', reason: error.message });
      }
    }
  }
  const modelByIndex = new Map();
  modelEvidenceIndexes.forEach((pairIndex, modelIndex) => {
    const result = modelResponse.results[modelIndex];
    modelByIndex.set(pairIndex, result || { prediction: 'UNKNOWN', reason: 'Missing model result for pair' });
  });
  if (modelInputs.length) {
    models.push({ name: 'DDInter LightGBM severity model', version: modelResponse.modelVersion || null, available: Boolean(modelResponse.available), pairsSubmitted: modelInputs.length });
    if (!modelResponse.available) failures.push({ layer: 'C', service: 'DDInter LightGBM', reason: modelResponse.error || 'Model endpoint reported unavailable' });
    checks.push({ layer: 'C', name: 'DDInter severity estimate', state: modelResponse.available ? 'CHECKED' : 'UNAVAILABLE', source: modelResponse.modelVersion || 'DDInter LightGBM', details: { pairsSubmitted: modelInputs.length, error: modelResponse.error || null } });
  } else {
    checks.push({ layer: 'C', name: 'DDInter severity estimate', state: 'NOT NEEDED', source: 'DDInter LightGBM', details: { reason: 'No DDInter-listed pair requires grading.' } });
  }
  if (modelResponse.modelVersion) sources.add(`DDI model ${modelResponse.modelVersion}`);

  const interactionCounts = { knownSeverity: 0, ddinterUnknown: 0, noRecord: 0, unverified: 0 };
  const unverifiedPairs = [];
  for (const evidence of pairEvidence) {
    const { pair, local, ddinter } = evidence;
    const modelResult = modelByIndex.get(pairEvidence.indexOf(evidence));
    const fixedSeverity = strongerSeverity(local?.severity, ddinter?.severity);
    let pairDecision = fixedSeverity ? SEVERITY_DECISION[fixedSeverity] : null;
    const predictedDecision = mapModelPrediction(modelResult?.prediction);
    if (fixedSeverity) interactionCounts.knownSeverity += 1;
    else if (ddinter && ddinter.severity === null) interactionCounts.ddinterUnknown += 1;
    else if (!local && !ddinter) interactionCounts.noRecord += 1;

    // Deterministic evidence is a floor: predictions can only escalate it.
    if (predictedDecision && (!pairDecision || DECISION_RANK[predictedDecision] > DECISION_RANK[pairDecision])) {
      pairDecision = predictedDecision;
    }
    if (!pairDecision) {
      if (ddinter && ddinter.severity === null) {
        pairDecision = predictedDecision || 'REVIEW REQUIRED';
        if (!predictedDecision) unverifiedPairs.push({ a: pair.drugA.drug.name, b: pair.drugB.drug.name, reason: modelResult?.reason || modelResponse.error || 'DDInter has no severity and model unavailable' });
      } else {
        pairDecision = 'UNVERIFIED';
        unverifiedPairs.push({ a: pair.drugA.drug.name, b: pair.drugB.drug.name, reason: 'no deterministic interaction record' });
      }
    }
    if (pairDecision === 'UNVERIFIED' || pairDecision === 'REVIEW REQUIRED') interactionCounts.unverified += 1;
    decisions.push(pairDecision);
    const item = itemFor(pair.drugA) || itemFor(pair.drugB) || items[0];
    const finding = makePairFinding(pair, pairDecision, { local, ddinter, modelVersion: modelResponse.modelVersion }, modelResult);
    addItemFinding(item, finding.status, finding.interaction);
  }

  // D. The context model input contract is preserved, but unsupported dose
  // categories are not guessed. Its SAFE output is never clearing evidence.
  const contextMeta = { enabled: opts.enableContextAI, attempted: 0, succeeded: 0, failed: 0, skippedUnsupportedInput: 0, available: typeof contextAI === 'function', observations: [] };
  const contextCandidates = pairEvidence.filter((entry) => !entry.ddinter || !entry.ddinter.severity).slice(0, opts.maxContextPairs);
  if (opts.enableContextAI && typeof contextAI !== 'function' && contextCandidates.length) {
    failures.push({ layer: 'D', service: 'Existing patient-context AI', reason: 'Context AI adapter not configured' });
  }
  if (opts.enableContextAI && typeof contextAI === 'function') {
    for (const evidence of contextCandidates) {
      const payload = contextInputs(patient, evidence.pair.drugA.drug, evidence.pair.drugB.drug, prescriptionContext);
      if (!payload) {
        contextMeta.skippedUnsupportedInput += 1;
        continue;
      }
      contextMeta.attempted += 1;
      try {
        const result = await contextAI(payload);
        contextMeta.succeeded += 1;
        // Feature-only trace (no patient identifiers) supports later reviewer
        // adjudication. It is not training eligible until explicitly approved.
        contextMeta.observations.push({ drugA: evidence.pair.drugA.drug.name, drugB: evidence.pair.drugB.drug.name, features: payload, prediction: String(result?.prediction || 'UNKNOWN'), modelVersion: result?.model_version || null });
        const advisory = mapContextPrediction(result?.prediction);
        if (advisory) {
          // A synthetic risk label is not a deterministic interaction grade.
          // It can request review, but cannot convert an unverified pair into
          // a claim of moderate/major DDI severity.
          decisions.push('REVIEW REQUIRED');
          sources.add('Existing patient-context AI (synthetic advisory)');
          addItemFinding(itemFor(evidence.pair.drugA), 'REVIEW_REQUIRED', {
            type: 'CONTEXT_AI_ADVISORY', conflict: evidence.pair.drugB.drug.name,
            source: 'Existing patient-context AI (synthetic advisory)', layer: 'D',
            reason: `${result.reason || 'The existing context model flagged this pair.'} Its ${String(result.prediction)} output is advisory and requests review; it is not a validated DDI severity grade.`,
            confidence: result.confidence,
          });
        }
      } catch (error) {
        contextMeta.failed += 1;
        failures.push({ layer: 'D', service: 'Existing patient-context AI', reason: error.message });
      }
    }
  }
  checks.push({ layer: 'D', name: 'existing patient-context AI', state: !opts.enableContextAI ? 'DISABLED' : !contextMeta.available ? 'UNAVAILABLE' : contextMeta.failed ? 'PARTIALLY FAILED' : contextMeta.skippedUnsupportedInput ? 'PARTIALLY SKIPPED' : 'CHECKED', source: 'Existing ai_brain.pkl through /predict', details: contextMeta });
  if (contextMeta.attempted > 0 || contextMeta.failed > 0) {
    models.push({ name: 'Existing patient-context model', artifact: 'ai_service/ai_brain.pkl', version: null,
      available: contextMeta.failed === 0, advisoryOnly: true, attempted: contextMeta.attempted });
  }

  // Findings created by allergy/organ/dose/duplicate rules are represented in
  // decisions; ensure an identity failure with no resolved ingredients remains
  // UNKNOWN and cannot fall through to the no-known-interaction decision.
  const decision = chooseDecision(decisions);
  const status = decisionToLegacy(decision, allergyPresent);
  for (const item of items) {
    for (const interaction of item.interactions) delete interaction._signature;
  }
  const counts = {
    ingredients: items.length,
    activeIngredients: activeIngredients.length,
    pairsEvaluated: pairs.length,
    knownSeverity: interactionCounts.knownSeverity,
    ddinterUnknown: interactionCounts.ddinterUnknown,
    noRecord: interactionCounts.noRecord,
    unverified: interactionCounts.unverified,
    unknownIdentity: medication.status !== 'RESOLVED' ? 1 : activeResolution.identityIssues.length,
    reviewRequired: items.filter((item) => item.status === 'REVIEW_REQUIRED').length,
    critical: items.filter((item) => item.status === 'CRITICAL').length,
    warning: items.filter((item) => item.status === 'WARNING').length,
    minor: items.filter((item) => item.status === 'MINOR').length,
  };
  const selectedFindings = items.flatMap((item) => item.interactions)
    .filter((finding) => finding.severity === decision || (decision === 'REVIEW REQUIRED' && ['ALLERGY', 'ORGAN_FUNCTION', 'DOSE', 'ROUTE', 'DUPLICATE_INGREDIENT', 'CONTEXT_AI_ADVISORY'].includes(finding.type)))
    .map((finding) => finding.reason)
    .filter(Boolean);
  const explanation = decision === 'NO KNOWN INTERACTION FOUND'
    ? 'No known interaction record or configured patient rule produced a finding. This does not establish that the medicines are safe.'
    : decision === 'UNKNOWN'
      ? 'At least one medication identity could not be resolved. Safety checks depending on that identity could not be completed.'
      : decision === 'UNVERIFIED'
        ? 'At least one unique medication pair has no deterministic interaction record. Absence of a record is not evidence of safety.'
        : `Final status selected as ${decision} under the configured precedence policy. ${selectedFindings.slice(0, 3).join(' ')}`;

  return {
    status,
    decision,
    breakdown: items,
    alerts: items.filter((item) => item.status !== 'SAFE'),
    explanation,
    checks,
    sources: [...sources],
    models,
    failures,
    meta: {
      engineVersion: ENGINE_VERSION,
      generated: new Date().toISOString(),
      decision,
      decisionPolicy: DECISION_ORDER,
      explanation,
      checks,
      sources: [...sources],
      models,
      failures,
      lookup: { version: lookup.lookupVersion, source: lookup.source, license: lookup.license, pairCount: lookup.pairCount, levelCounts: lookup.levelCounts },
      ddiModel: { available: modelResponse.available, version: modelResponse.modelVersion, error: modelResponse.error },
      contextAI: contextMeta,
      counts,
      unverifiedPairs,
      requiresOverride: decision !== 'NO KNOWN INTERACTION FOUND',
      disclaimer: 'Decision-support output. No known interaction is not a guarantee of safety. Unknown and unverified cases require qualified clinician review.',
    },
  };
}

module.exports = {
  ENGINE_VERSION,
  DECISION_ORDER,
  DECISION_RANK,
  SEVERITY_ORDER,
  ALLERGY_CLASS_MEMBERS,
  evaluatePrescription,
  chooseDecision,
  mapModelPrediction,
  mapContextPrediction,
  resolveAllergyMatch,
  allergyMatch: resolveAllergyMatch,
  parseDose,
  dosesPerDay,
  collectPairs,
};
