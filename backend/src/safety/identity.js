'use strict';

const ddiLookup = require('./ddiLookup');

function normalizeDrugName(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[®™]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,]+$/g, '');
}

function identityKey(value) {
  return normalizeDrugName(value).replace(/[^\p{L}\p{N}]+/gu, '');
}

function productKey(value) {
  return normalizeDrugName(value)
    .replace(/(?:\d+(?:\.\d+)?\s*\/\s*)*\d+(?:\.\d+)?\s*(?:mcg|μg|µg|ug|mg|g|ml|mL|l|%)(?=\b|\/)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ingredientDrug(ingredient) {
  return ingredient?.drug || ingredient || null;
}

function canonicalName(value, aliases = ddiLookup.aliases) {
  const normalized = normalizeDrugName(value);
  const alias = aliases[normalized];
  return normalizeDrugName(alias || ddiLookup.canonicalDrugName(normalized));
}

/** Resolve a generic, alias, catalogue drug, or exact brand product name. */
function resolveDrugIdentity(value, { drugs = [], medicines = [], aliases = ddiLookup.aliases } = {}) {
  const rawName = typeof value === 'string' ? value : value?.name;
  const normalized = normalizeDrugName(rawName);
  if (!normalized) return { status: 'UNKNOWN', input: rawName ?? null, matches: [] };

  if (value && typeof value === 'object' && (value.id || value.name) && !value.ingredients) {
    const canonical = canonicalName(value.name, aliases);
    return { status: 'RESOLVED', input: rawName, canonical, drug: value, matchedBy: 'drug-record' };
  }

  const targetKey = identityKey(normalized);
  const candidates = [];
  for (const drug of drugs) {
    if (identityKey(drug?.name) === targetKey) candidates.push({ drug, matchedBy: 'generic-name' });
  }

  const aliasTarget = aliases[normalized] || ddiLookup.canonicalDrugName(normalized);
  for (const drug of drugs) {
    if (identityKey(drug?.name) === identityKey(aliasTarget)) {
      candidates.push({ drug, matchedBy: 'alias' });
    }
  }

  const drugMatches = dedupeCandidates(candidates, (candidate) => canonicalName(candidate.drug.name, aliases));
  if (drugMatches.length === 1) {
    const match = drugMatches[0];
    return {
      status: 'RESOLVED', input: rawName, canonical: canonicalName(match.drug.name, aliases),
      drug: match.drug, matchedBy: match.matchedBy,
    };
  }
  if (drugMatches.length > 1) {
    return { status: 'AMBIGUOUS', input: rawName, matches: drugMatches.map((m) => m.drug) };
  }

  const targetProductKey = productKey(normalized);
  const brandMatches = medicines.filter((medicine) => {
    const candidate = productKey(medicine?.name);
    return candidate && targetProductKey && (candidate === targetProductKey || candidate.startsWith(`${targetProductKey} `));
  });
  if (brandMatches.length) {
    const sets = new Map();
    for (const medicine of brandMatches) {
      const ingredients = (medicine.ingredients || []).map(ingredientDrug).filter(Boolean);
      const resolved = ingredients.map((drug) => ({
        drug,
        canonical: canonicalName(drug.name, aliases),
        matchedBy: 'brand-ingredient',
      }));
      const signature = [...new Set(resolved.map((item) => item.canonical))].sort().join('|');
      if (!sets.has(signature)) sets.set(signature, { medicine, ingredients: resolved });
    }
    if (sets.size > 1) {
      return { status: 'AMBIGUOUS', input: rawName, matches: [...sets.values()].map((m) => m.medicine) };
    }
    const match = [...sets.values()][0];
    if (!match.ingredients.length) return { status: 'UNKNOWN', input: rawName, matches: [] };
    return { status: 'RESOLVED', input: rawName, medicine: match.medicine, ingredients: match.ingredients, matchedBy: 'brand-name' };
  }

  return { status: 'UNKNOWN', input: rawName, matches: [] };
}

function dedupeCandidates(candidates, keyFor) {
  const unique = new Map();
  for (const candidate of candidates) {
    const key = keyFor(candidate);
    if (!unique.has(key)) unique.set(key, candidate);
  }
  return [...unique.values()];
}

function resolveMedication(medicine, options = {}) {
  if (!medicine || typeof medicine !== 'object') {
    return { status: 'UNKNOWN', name: typeof medicine === 'string' ? medicine : null, ingredients: [] };
  }
  if (Array.isArray(medicine.ingredients) && medicine.ingredients.length) {
    const ingredients = medicine.ingredients.map((entry) => {
      const drug = ingredientDrug(entry);
      if (!drug || !normalizeDrugName(drug.name)) {
        return { status: 'UNKNOWN', input: null, ingredient: entry };
      }
      const catalogueMatch = options.drugs?.length
        ? options.drugs.find((candidate) => canonicalName(candidate.name, options.aliases) === canonicalName(drug.name, options.aliases))
        : drug;
      if (!catalogueMatch) return { status: 'UNKNOWN', input: drug.name, drug, matchedBy: 'not-in-catalogue' };
      return {
        status: 'RESOLVED', input: drug.name, drug: catalogueMatch,
        canonical: canonicalName(catalogueMatch.name, options.aliases),
        matchedBy: 'medicine-ingredient',
      };
    });
    return {
      status: ingredients.every((ingredient) => ingredient.status === 'RESOLVED') ? 'RESOLVED' : 'UNKNOWN',
      name: medicine.name || null,
      medicine,
      ingredients,
    };
  }
  const resolver = typeof options.resolveDrug === 'function' ? options.resolveDrug : resolveDrugIdentity;
  const resolved = resolver(medicine.name, options);
  if (resolved.ingredients) {
    return { status: 'RESOLVED', name: medicine.name, medicine: resolved.medicine, ingredients: resolved.ingredients };
  }
  if (resolved.status === 'RESOLVED') {
    return { status: 'RESOLVED', name: medicine.name, medicine, ingredients: [resolved] };
  }
  return { status: resolved.status, name: medicine.name || null, medicine, ingredients: [] };
}

module.exports = { normalizeDrugName, identityKey, productKey, canonicalName, resolveDrugIdentity, resolveMedication };
