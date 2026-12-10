'use strict';

const fs = require('fs');
const path = require('path');
const SETTINGS_PATH = path.join(__dirname, 'settings.json');
const DEFAULTS = { aiThreshold: 0.7, safetyMode: 'STRICT', retrainingFrequency: '0 0 1 * *', maintenanceMode: false, minimumEligibleFeedback: 10 };

function getSettings() {
  try {
    const saved = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
    return { ...DEFAULTS, ...saved };
  } catch { return { ...DEFAULTS }; }
}

function saveSettings(settings) {
  const merged = { ...DEFAULTS, ...settings };
  const temp = `${SETTINGS_PATH}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(merged, null, 2), { mode: 0o600 });
  fs.renameSync(temp, SETTINGS_PATH);
  return merged;
}

module.exports = { getSettings, saveSettings, DEFAULTS, SETTINGS_PATH };
