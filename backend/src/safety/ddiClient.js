'use strict';

/**
 * Layer C transport — calls the FastAPI DDI service.
 *
 * The service is treated as optional infrastructure. When it is unavailable
 * the deterministic layer still runs, and every DDInter-"Unknown" pair is
 * escalated to UNVERIFIED / clinician review by the engine. We never convert a
 * transport failure into "safe".
 */

const axios = require('axios');

const BASE_URL = (process.env.SAFESCRIPT_DDI_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');
const DISABLED = process.env.SAFESCRIPT_DISABLE_DDI_MODEL === '1';

const client = axios.create({
  baseURL: BASE_URL,
  timeout: Number(process.env.SAFESCRIPT_DDI_TIMEOUT_MS || 8000),
  headers: { 'Content-Type': 'application/json' },
});

// Simple circuit breaker: after a transport failure, do not pay the timeout
// cost on every subsequent check for a short window.
let unavailableUntil = 0;
let lastError = null;

async function health() {
  if (DISABLED) {
    return { available: false, disabled: true, reason: 'DDI model disabled by SAFESCRIPT_DISABLE_DDI_MODEL' };
  }
  if (Date.now() < unavailableUntil) {
    return { available: false, cached: true, reason: lastError };
  }
  try {
    const res = await client.get('/ddi/health', { timeout: 3000 });
    const available = res.data.status === 'ok';
    if (available) unavailableUntil = 0;
    return { available, ...res.data };
  } catch (err) {
    lastError = err.message;
    unavailableUntil = Date.now() + 15000;
    return { available: false, reason: err.message };
  }
}

/**
 * @param {Array<{a: string, b: string}>} pairs canonical drug names
 * @returns {Promise<{available: boolean, modelVersion: string|null, results: Array, error?: string}>}
 */
async function gradePairs(pairs) {
  if (!pairs.length) {
    return { available: true, modelVersion: null, results: [] };
  }
  if (DISABLED) {
    return {
      available: false,
      modelVersion: null,
      results: pairs.map(() => ({ prediction: 'UNKNOWN', reason: 'DDI model disabled' })),
      error: 'DDI model disabled by SAFESCRIPT_DISABLE_DDI_MODEL',
    };
  }
  if (Date.now() < unavailableUntil) {
    return {
      available: false,
      modelVersion: null,
      results: pairs.map(() => ({ prediction: 'UNKNOWN', reason: `DDI service unavailable (cached): ${lastError}` })),
      error: lastError,
    };
  }

  const payload = { pairs: pairs.map((p) => ({ drug_a: p.a, drug_b: p.b })) };
  try {
    const res = await client.post('/ddi/batch', payload);
    const results = Array.isArray(res.data?.results) ? res.data.results : [];
    // Defensive: pad/truncate so index alignment is always safe.
    while (results.length < pairs.length) {
      results.push({ prediction: 'UNKNOWN', reason: 'missing result from DDI service' });
    }
    if (res.data?.available === false) {
      lastError = 'DDI model reported unavailable';
      unavailableUntil = Date.now() + 15000;
    } else {
      unavailableUntil = 0;
      lastError = null;
    }
    return {
      available: res.data?.available !== false,
      modelVersion: res.data?.model_version || null,
      results: results.slice(0, pairs.length),
    };
  } catch (err) {
    lastError = err.message;
    unavailableUntil = Date.now() + 15000;
    return {
      available: false,
      modelVersion: null,
      results: pairs.map(() => ({ prediction: 'UNKNOWN', reason: `DDI service unavailable: ${err.message}` })),
      error: err.message,
    };
  }
}

module.exports = { health, gradePairs, BASE_URL };
