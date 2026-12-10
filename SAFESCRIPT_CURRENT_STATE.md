# SafeScript Current State Audit

**Date:** 2026-12-10
**Repository:** `/Users/nayana/Desktop/projects/SafeScript` (git reports `main`, tracking `origin/main`)
**Scope:** Read-only audit of the interrupted DDI integration and current repository state. No source, database, migration, or model artifacts were changed for this audit. This document is the sole new file.

## Executive summary

The interrupted implementation has completed most of the intended architectural wiring: a FastAPI DDI model interface, a deterministic catalogue lookup, a layered backend engine, backend safety endpoints, write-time prescription gating, and a frontend breakdown/override workflow. The DDI model artifacts are extracted in the repository and include a manifest with pinned SHA-256 digests. The Prisma schema has not been changed, and the new decision trace is not persisted in a first-class SQL table; only existing `AlertLog` and Mongo `AuditLog` are used.

The working tree contains substantial uncommitted changes, an untracked extracted model bundle and lookup JSON, untracked tests/scripts, and a modified `backend/prisma/dev.db`. The database change is material and has not been attributed by this audit. Preserve it. The original bundle exists at `/Users/nayana/Downloads/safescript_ddi_bundle.zip` (outside the repository, found by exact-name search); it is not present as a tracked file.

There is a likely parse-breaking duplicate object property line in `backend/src/index.js` in `/analytics/stats` (`statusDistribution: [` appears twice consecutively). This should be confirmed with a syntax check during implementation. Separately, frontend `DoctorStatsModal` calls `/analytics/doctor/:id`, while the backend exposes `/analytics/doctor/:doctorId`; those are compatible. Several other previously existing frontend routes should be checked against the full backend route list before release; no route named `/analytics/doctor` is missing.

## Repository architecture map

```text
frontend (React 19 / Vite)
  App.jsx prescription workflow ─────── HTTP fetch ───────┐
  AlertCard / FeedbackModal / override UI                   │
  Admin and analytics components                            ▼
                                              backend (Express 4, port 3000)
                                                ├─ Prisma Client → SQLite
                                                │    backend/prisma/dev.db
                                                ├─ Mongoose → Mongo audit logs
                                                ├─ node-cron → ai_service/retrain.py
                                                ├─ safety/engine.js (Layers A–F)
                                                │   ├─ safety/ddiLookup.js → data/ddi_lookup.json
                                                │   ├─ safety/ddiClient.js ──┐
                                                │   └─ context AI client ───┤
                                                └───────────────────────────┤
                                                                            ▼
                                              ai_service FastAPI (port 8000)
                                                ├─ /predict (synthetic context model)
                                                └─ /ddi/{health,predict,batch}
                                                     └─ extracted LightGBM bundle
```

### Main data and model locations

- Prisma schema: `backend/prisma/schema.prisma`; SQLite database: `backend/prisma/dev.db`.
- Existing tables: `Doctor`, `Patient`, `Admin`, `CareTeam`, `Drug`, `Medicine`, `MedicineIngredient`, `Prescription`, `Interaction`, `Allergy`, `Feedback`, `AlertLog`, `EmergencyOverride`, `ModelVersion`, `Notification`.
- Existing context model family: `ai_service/ai_brain*.pkl`; training/retraining code remains in `train_model.py`, `retrain.py`, and `scheduler.py`.
- New DDI bundle: `ai_service/ddi_model/ddi-20261208-ed1d56da32967755/` (`ddi_service.py`, `ddi_features.py`, LightGBM text model, joblib calibration/preprocessor, numpy features, drug table, thresholds, manifest).
- New deterministic catalogue lookup: `backend/src/data/ddi_lookup.json`.
- Original downloaded archive: `/Users/nayana/Downloads/safescript_ddi_bundle.zip`.

## Git and artifact inventory

`git status --short --branch` reports branch `main...origin/main` and these changes:

- Modified tracked: `ai_service/main.py`, `ai_service/requirements.txt`, `backend/package.json`, `backend/prisma/dev.db`, `backend/src/index.js`, `frontend/package.json`, `frontend/src/AdminDashboard.jsx`, `frontend/src/App.jsx`, and `frontend/src/components/{AlertCard,DoctorStatsModal,EmergencyOverrideModal,FeedbackModal,NotificationBell,SecurityLogs,SystemSettings}.jsx`.
- Untracked: existing `SAFESCRIPT_AUDIT_REPORT.md`; `ai_service/ddi_model/`, `ai_service/tests/`, `backend/scripts/`, `backend/src/data/`, `backend/src/safety/`, and `backend/test/`.
- Staged changes: none reported.
- Tracked diff stat: 15 files, 762 insertions / 662 deletions, plus a binary database change. The added directories do not appear in the normal tracked diff stat until staged.
- No migrations or Prisma schema modifications are present in the status.

The changed SQLite file grew from 10,403,840 to 10,440,704 bytes in the diff. This audit did not query or mutate it, and cannot establish whether new rows, schema state, or SQLite page changes account for the delta. Do not replace it with a seed/reset database.

## Interrupted implementation: completed work

1. **AI service:** Existing `/predict` context-model contract retained and marked advisory. New `/ddi/health`, `/ddi/predict`, `/ddi/batch` endpoints load the DDI bundle and normalize aspirin/paracetamol/insulin aliases. Missing model and unknown drugs return `UNKNOWN`, not safe.
2. **Bundle integration:** Extracted bundle includes a manifest and all required files. `ddi_service.py` verifies listed artifact hashes at load. `ai_service/requirements.txt` now pins `lightgbm==4.6.0` and adds SciPy.
3. **Deterministic lookup:** New lookup records source/license/files/aliases and deterministic pair severity. `ddiLookup.js` canonicalizes names and returns `null` for absent pairs.
4. **Layered engine:** New `engine.js` implements catalogue normalization, deterministic lookup, model grading for DDInter-listed unknown-severity records, synthetic context AI as advisory, allergy/organ/duplicate checks, and conservative decision precedence. It includes within-new-medicine ingredient pair checks.
5. **DDI client:** Axios wrapper supports health checks, batch inference, timeout and a 15-second unavailable circuit cache; failed model calls map to `UNKNOWN`.
6. **Backend:** `/safety/ddi/health`, `/safety/engine-info`, and the reworked `/prescribe` are wired. Non-safe writes require `force`; the backend writes decision traces to existing Mongo audit logs and status summaries to existing SQL AlertLog. Analytics endpoints add lookup attribution/disclaimers. Login response sanitation was added.
7. **Frontend:** App consumes status/breakdown results; UI has a distinct review-required path and feedback/override reason choices. Several component changes remove hardcoded/fabricated stats and improve effect handling.
8. **Tests/scripts:** New Python DDI tests and Node engine/API tests exist. Package scripts expose test/lint/integration tasks. A demo-date script is present.

## Incomplete work and integration defects

### High priority

- **Likely backend syntax failure:** `backend/src/index.js` appears to contain two adjacent `statusDistribution: [` properties in the `/analytics/stats` JSON object. Static inspection suggests this is invalid JavaScript and would prevent startup; run `node --check` before changing anything.
- **No endpoint contract/schema validation:** `/ddi/batch` accepts an unbounded `pairs` list, and Express `/prescribe` accepts IDs/force/duration without request validation. The FastAPI batch endpoint has no maximum size. Malformed or huge requests can consume resources or produce confusing downstream errors.
- **Authorization remains absent:** CORS is open (`cors()`), and routes including `/prescribe`, `/feedback`, `/retrain`, `/admin/settings`, patient listing/creation, emergency review, and notifications do not show auth middleware. Recursive password removal is useful but does not provide authentication/authorization. If deployment is network reachable, the exposed operations and patient data are a serious risk.
- **Forced prescription bypasses structured override:** The UI may call `force: true` after feedback, and the backend permits any caller to force a non-safe result; `overrideReason` is optional and is recorded but not required. Emergency override creation is a separate follow-up API call, so a prescription can persist even if that second call fails.
- **Database change unexplained:** `backend/prisma/dev.db` is modified despite no schema or migration change. Preserve it and determine the exact source/intent before future DB commands.

### API and logic contract concerns

- `/prescribe` reads `doctorId` but validates only patient and medicine existence; it does not verify doctor existence/authorization or that the logged-in principal owns the operation.
- Prescription duration is converted with `Number`; negative, fractional, or unreasonable values are not rejected. `endDate` is computed from current time rather than `startDate`.
- `/prescribe` calls context AI through the same FastAPI service, even when context AI is disabled in tests; the test env sets a disable flag consumed by the engine, but dependency failures need clear observability.
- In the AI service, catching inference exceptions returns raw exception text in API `reason`; this may disclose internal details. The health endpoint's HTTP status remains 200 even when DDI is unavailable (backend wrapper translates its own health response to 503).
- DDI model returns a severity prediction for every vocabulary-supported drug pair, but engine correctly restricts model use to deterministic DDInter records of `UNKNOWN` severity. This is a critical guard; preserve it.
- Deterministic pair lookup is source-derived but distilled for the current catalogue. Uncovered catalogue ingredients and absent pairs map to review-required, which may generate many alerts. Operational impact/clinical review workflow is not yet measured.
- `isUncoveredDrug` checks exact input catalogue names, while aliases canonicalize separately. Verify all ingredient synonyms and casing against actual DB values; normalization is lower/trim only.
- Context prediction classes/status mapping are synthetic and advisory, but the service still loads `ai_brain.pkl` and returns free-form model labels. No contract validator limits values or confidence.

### Frontend and route contract concerns

- `App.jsx` displays “Blocked: critical interaction” and “Review required” for the result statuses, but the confirm button/feedback behavior should be audited against the backend's distinction between `force`, feedback, and emergency override. In particular, a `force` override is not necessarily represented by a `Feedback` or `EmergencyOverride` row.
- `handleFeedbackSubmit` awaits `/feedback` but does not inspect HTTP status/body, then proceeds to force prescription regardless of feedback persistence outcome.
- `handleEmergencyOverride` first force-saves a prescription then creates override record in a separate request; it does not check the override request result. UI can report an override submitted when the record was not saved.
- `refreshData` and many fetches assume JSON success and have no error state. This is a resilience issue, not a missing endpoint.
- Component changes address stale closures in some effects, but the broader frontend was not build/lint tested during this audit (audit request only; tests were not run).
- Current route scan found `/analytics/doctor/:doctorId`, matching `DoctorStatsModal`; no missing DDI backend route was found. Full UI-to-route mapping remains for next implementation pass.

### Duplicate/redundant implementations

- Layered engine now owns interaction/allergy/organ checks, replacing the prior inline `KNOWN_INTERACTIONS` implementation in `index.js`; no second active hardcoded interaction array was found in the inspected route. Existing Prisma `Interaction` model/table remains unused alongside JSON DDI lookup.
- Both the deterministic lookup and model bundle carry aliases for aspirin/paracetamol/insulin. This duplication can drift; ideally one canonical alias source is shared or parity-tested.
- Both `/health` and `/safety/ddi/health` exist at different layers by design. They report different health scopes; frontend should not confuse backend availability with DDI model availability.
- Existing `SAFESCRIPT_AUDIT_REPORT.md` is a pre-integration report and is now stale in claims that DDI integration is absent. Preserve it as historical; this current-state audit supersedes it for current architecture.

## Tests present and gaps

Present: `ai_service/tests/test_ddi.py` (bundle/service behavior), `backend/test/engine.test.js` (decision engine), and `backend/test/integration/api.test.js` (isolated DB API behavior). Backend package scripts now expose test, integration test, and syntax lint. Tests were inspected but **not executed** in this audit.

Gaps to address:

- No explicit integration test starts FastAPI and verifies the actual Axios batch contract/model-health behavior end to end.
- No test covers malformed/oversized batches, timeout/circuit-cache expiry, result count/order mismatch, or service-health recovery.
- No tests cover empty/new medicine ingredients, multiple repeated aliases, duplicate pair aggregation, severity precedence when allergy and interaction coexist, or no active prescriptions.
- No integration test verifies emergency override + prescription atomicity, feedback failure behavior, or required override reason.
- No tests cover authentication/authorization, CORS policy, validation, rate limits, sensitive error output, or admin routes.
- No frontend component/workflow tests verify review-required vs hard block vs forced prescription semantics.
- No provenance/consistency test compares JSON lookup aliases and extracted model vocabulary or checks generated lookup count/hash.

## Model and bundle observations

The extracted bundle manifest identifies version `ddi-20261208-ed1d56da32967755`, 90,350 training pairs, 1,412 drugs, LightGBM 4.6.0, scikit-learn 1.6.1 calibration artifact, and a major threshold of 0.15. The DDI model has Minor/Moderate/Major classes and no no-interaction class. Its reported metrics in the manifest vary substantially across splits; e.g. major precision is about 0.49 on S1 but about 0.22 on S3_scaf. It is therefore appropriate only as the code documents: severity grading for DDInter-listed pairs, never evidence of safety. Artifact files must remain untouched unless an explicit model-artifact workflow is later authorized.

`main.py` imports NumPy, pandas, joblib, FastAPI and scikit-learn at service import; the DDI module additionally requires LightGBM/SciPy and loads binary/joblib artifacts immediately. If dependencies/artifact hashes fail, DDI degrades to `UNKNOWN`, which is safer than false clearance but should be visible in deployment monitoring.

## Security and privacy findings

- No JWT/session/auth middleware is visible in `backend/src/index.js`; frontend localStorage role state is not authorization.
- Patient/doctor data endpoints and clinical writes appear unauthenticated. `cors()` accepts broad origins by default.
- `/retrain` and admin configuration/log routes appear exposed without role checks.
- Audit payload records request body, IP, user-agent, and clinical analysis; access/retention policy is not represented in this change.
- Python and Express error paths can expose exception messages to clients.
- Batch endpoints lack input size bounds; prescription route lacks schema/range validation.
- Emergency override path is non-atomic and does not require reason at write time.
- `sanitizeUser` removes `password` recursively, but other sensitive fields and authorization boundaries remain unaddressed.

## Exact bundle archive location

`/Users/nayana/Downloads/safescript_ddi_bundle.zip`

The extracted runtime bundle is `/Users/nayana/Desktop/projects/SafeScript/ai_service/ddi_model/ddi-20261208-ed1d56da32967755/`. Archive contents/hash were not revalidated as part of this audit; the manifest is present in the extracted bundle.

## Recommended next implementation steps

1. Establish a clean baseline without mutating the DB: run syntax checks on changed JS/Python files and inspect `git diff --check`; first resolve the apparent duplicate `statusDistribution` line if confirmed.
2. Compare the interrupted diff against the pre-integration report and inspect the complete remaining backend diff, then repair contract/startup regressions while preserving the modified database and all artifacts.
3. Define and validate API schemas, limits, and status contracts across FastAPI, Express, and frontend. Make feedback/override write outcomes explicit and make emergency prescription + override persistence atomic or recoverable.
4. Add authentication/authorization and constrain CORS/admin/retraining routes before deployment; avoid exposing patient or audit data without a verified role.
5. Reconcile the JSON alias/lookup provenance with the source archive and model vocabulary, and document DDInter noncommercial/share-alike obligations where the application is distributed.
6. Run existing Python/Node tests in an isolated environment and add the contract, security, and failure-mode cases listed above. Do not run migrations, reseeds, retraining, or operations that rewrite historical records as part of this validation.
7. Review UI behavior for all outcomes (`SAFE_CHECK`, `MINOR`, `WARNING`, `CRITICAL`, `ALLERGY_BLOCK`, `REVIEW_REQUIRED`) and ensure users can distinguish clinician review from an override and from a confirmed prescription.

**Audit stop point:** No implementation changes were made. Existing uncommitted work, `dev.db`, model files, and historical records remain as found.
