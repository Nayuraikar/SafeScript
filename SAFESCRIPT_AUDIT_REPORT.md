# SafeScript — Pre-Integration Audit Report

**Date:** 2026-12-10
**Repository:** `/Users/nayana/Desktop/projects/SafeScript` (branch `main`, HEAD `579bd90`)
**Auditor:** OpenCode (Big Pickle)
**Scope:** Full audit of the existing SafeScript clinical drug-safety application, its data, its current interaction engine, its UI, and readiness for the notebook-generated LightGBM DDI model bundle. This report documents defects **before** integration changes. No source, database, migration, patient record, or model artifact was modified to produce this report.

---

## 1. Executive Summary

SafeScript is a working demo of a hybrid SQL + NoSQL clinical decision support system. It has a React frontend, an Express/Prisma/SQLite backend, a FastAPI/scikit-learn side service, and a MongoDB audit log. The project demonstrates a real prescription workflow, but the current safety engine is **not clinically defensible** and the dashboard contains several fabricated or over-stated metrics.

The notebook DDI bundle (`ddi-20261208-ed1d56da32967755`) is complete and cryptographically intact. It is **not integrated** into the running application. The existing backend uses a small hardcoded array of 21 interaction rules with non-DDInter severity names (`SEVERE`), calls a synthetic scikit-learn model for every other pair, and never returns a `CRITICAL` global status even though the UI has a critical-alert design.

**Highest-risk findings**

1. Authentication returns full user records including the bcrypt password hash, and no route is JWT-protected (`/login`, `index.js:1043-1065`).
2. A missing/unknown DDI result is treated as safe; there is no fail-closed path.
3. The backend does not enforce safety on write: a non-`checkOnly` `/prescribe` saves the prescription regardless of the analysis result (`index.js:389-455`).
4. The dashboard displays fabricated clinical statistics (`estimatedLivesSaved`, hardcoded 98% safety score, “Clinical Proof: ACTIVE”).
5. The context AI is trained on explicitly synthetic data, but its output is presented as clinical AI evidence.
6. The DDInter/DDI model layer, the only layer capable of grounded interaction grading, is absent.

The integration plan (layers A–F, fail-closed precedence, real DDI lookup + LightGBM model, patient rules, auditable decisions) addresses these findings and is described in `SAFESCRIPT_AI_INTEGRATION.md` and `SAFESCRIPT_CHANGELOG.md`.

---

## 2. Method and Evidence

- Read every application entry point: `backend/src/index.js`, `backend/src/scheduler.js`, `backend/src/config/mongo.js`, `backend/src/models/AuditLog.js`, `backend/prisma/schema.prisma`, `backend/prisma/seed.js`, `backend/src/seed_big_data.js`, `backend/src/seed_full_formulary.js`, `backend/src/seed_dayquil.js`, `ai_service/*.py`, and all frontend pages/components.
- Queried the live SQLite database (`backend/prisma/dev.db`) and MongoDB (`safescript.auditlogs`) read-only.
- Verified the DDI bundle hashes against `manifest.json` with `shasum -a 256`.
- Loaded `DDIModel` in the project venv and ran inference on sample pairs.
- Probed the running services on ports 3000 (backend), 8000 (AI), and 27017 (Mongo).
- Parsed the eight DDInter source CSVs in `~/Downloads` to quantify knowledge-base coverage for the application catalogue.

No destructive command was run. The populated SQLite database was not reset.

---

## 3. Environment Snapshot

| Component | Observed |
|---|---|
| OS | macOS (darwin) |
| Node.js / npm | v26.13.1 / 11.20.0 |
| Python | 3.12.16 (`ai_service/venv`) |
| Backend | Express 4, Prisma 5.22, SQLite |
| AI service | FastAPI 0.166, scikit-learn 1.8.0, numpy 2.5.5, pandas 3.1.2 |
| MongoDB | `mongodb://localhost:27017/safescript` reachable |
| Running ports | 3000 open, 8000 open, 27017 open |
| Frontend build | React 19, Vite 7, Tailwind 3 |
| Model bundle | `~/Downloads/safescript_ddi_bundle.zip`, SHA-256 `d5ff60e4d6dc8f901f73dccbd3578bcb08e2d51536bbaa835da0ba40d64e7b75` |

The backend `.env` contains `PORT`, `DATABASE_URL`, `MONGO_URI`, and `JWT_SECRET`. Values are not reproduced here. `.env` is gitignored.

---

## 4. Architecture and Dependency Map

```
React (Vite, port 5173)
   │  fetch http://localhost:3000
   ▼
Express API (port 3000)
   ├── Prisma → SQLite backend/prisma/dev.db
   ├── Mongoose → MongoDB safescript.auditlogs
   ├── Axios → FastAPI http://localhost:8000/predict
   └── node-cron scheduler → retrainModel()
                                │
                                ▼
                        child_process python ai_service/train_model.py
                                │
                                ▼
                        ai_service/ai_brain*.pkl
```

**Critical coupling:** the backend calls `http://localhost:8000/predict` for every non-hardcoded ingredient pair (`index.js:306`). If the AI service is down, the fallback only checks whether both drugs use the liver (`index.js:320-331`). There is no deterministic interaction database behind it.

**Data model:** `Doctor`, `Patient`, `Admin`, `CareTeam`, `Drug`, `Medicine`, `MedicineIngredient`, `Prescription`, `Interaction`, `Allergy`, `Feedback`, `AlertLog`, `EmergencyOverride`, `ModelVersion`, `Notification` (`prisma/schema.prisma`). `Interaction` exists in the schema but is empty in the live database.

---

## 5. Data Inventory (read-only queries, 2026-12-10)

| Table | Rows | Notes |
|---|---:|---|
| Doctor | 245 | `house@jhh.edu` exists |
| Patient | 6,100 | synthetic |
| Admin | 1 | `admin@safescript.com` |
| Drug | 49 | active ingredients |
| Medicine | 43 | brand/composite products |
| MedicineIngredient | 62 | |
| Prescription | 20,662 | ACTIVE 10,312 / COMPLETED 5,176 / STOPPED 5,174 |
| Interaction | 0 | schema exists, no data |
| Allergy | 26 | Penicillin, Sulfa, Peanuts, Latex, NSAIDs, Opioids |
| Feedback | 2 | |
| AlertLog | 23 | |
| EmergencyOverride | 0 | |
| ModelVersion | 7 | v1.0.0–v1.6.0, v1.2.0 active |
| Notification | 17 | |
| CareTeam | 0 | |
| Mongo `auditlogs` | 7 | not the 50,000 generated by `seed_big_data.js` |

Prescription dates span **2024-02-01 → 2026-12-10** (the maximum is “today”), so the bulk history is already current. `Patient.nextAppointment` has one record, dated **2026-02-06**, which is stale. Patient date of birth spans 1935–2008 and must not be shifted. No prescription has `endDate < startDate` and no active prescription starts in the future.

**Catalogue coverage vs DDInter**

- DDInter source: 8 CSVs, 222,383 rows; levels: Moderate 130,367 / Unknown 47,182 / Major 33,896 / Minor 10,938. After unordered-pair de-duplication: 160,235 pairs.
- Restricted to the 49-drug catalogue: **526 pairs** with a DDInter record — **20 Major, 185 Moderate, 18 Minor, 303 Unknown**.
- Distinct cross-medicine ingredient pairs in the seeded catalogue: **868**. Of those: 171 have a known severity, 185 are DDInter “Unknown” (model-gradable), and 512 have no DDInter record.
- `Clavulanic acid` and `Guaifenesin` are in the catalogue but not represented in DDInter/model vocabulary. Any pair involving them is unverifiable and must fail closed.
- Model vocabulary aliases required: `aspirin → acetylsalicylic acid`, `paracetamol → acetaminophen`, `insulin → insulin glargine`.

---

## 6. The DDI Bundle (verified, not yet integrated)

| Property | Value |
|---|---|
| Model version | `ddi-20261208-ed1d56da32967755` |
| Created | 2026-12-08 10:34:30 |
| Training pairs | 90,350 |
| Drugs | 1,412 |
| Classes | Minor / Moderate / Major |
| Class weighting | `sqrt` |
| Calibration | isotonic one-vs-rest |
| Major threshold | 0.15 (recall floor 0.9) |
| Reference label source | DDInter (CC BY-NC-SA 4.0; Xiong et al. 2022 / Tian et al. 2025) |

All 8 artifact hashes in `manifest.json` match the extracted files. `DDIModel` loads and returns:

- `simvastatin + amiodarone` → `MAJOR`, Major p = 0.876
- `warfarin + ibuprofen` → `MAJOR`, Major p = 0.769
- `notadrug + aspirin` → `UNKNOWN` (drug not in vocabulary)
- `warfarin + aspirin` → `UNKNOWN` because the vocabulary key is `acetylsalicylic acid`

**Documented limitation:** the model only grades severity of an interaction; it has **no “no interaction” class**. It must never be used to declare a pair safe. The bundle’s own `ddi_service.py` says: “Do not use it to alert on pairs DDInter does not list.” This is a required integration constraint.

The service venv does **not** have `lightgbm` installed. `ai_service/requirements.txt` lists neither `lightgbm` nor `scipy`. Loading the bundle also emits an `InconsistentVersionWarning` because the calibration artifact was pickled with scikit-learn 1.6.1 and the venv has 1.8.0. Inference still works but must be validated and documented.

---

## 7. Existing Interaction Engine (current behavior)

For each new-medicine ingredient, the backend:

1. Runs an **allergy check** by substring matching `allergy.substance` against the drug name or drug class (`index.js:198-218`).
2. Runs **organ-function checks** for renal/liver pathways (`index.js:225-252`).
3. For each active prescription ingredient, checks the **hardcoded `KNOWN_INTERACTIONS`** array (21 entries, `index.js:27-155`).
4. Otherwise calls the **context AI** `/predict` (`index.js:283-333`).
5. Sets `globalStatus` to only `SAFE_CHECK` or `WARNING` (`index.js:186, 215, 238, 251, 280, 318`).
6. Writes a Mongo audit log and an `AlertLog`, then optionally saves the prescription.

### Defects in this engine

| # | Severity | Defect | Evidence |
|---|---|---|---|
| E1 | Critical | A pair with no hardcoded rule and an AI `UNKNOWN`/error is effectively treated as safe; there is no `UNVERIFIED` state. | `index.js:309-319`, `index.js:320-331` |
| E2 | Critical | `Interaction` table (the natural deterministic lookup) is empty and unused. | `dev.db`, `schema.prisma:162-173` |
| E3 | Critical | No all-pairs check within the new medicine itself; only new-vs-active is checked. | `index.js:221-336` |
| E4 | High | Global status can never be `CRITICAL` even when an ingredient result is `CRITICAL`; UI critical branch is unreachable. | `index.js:186, 280`; `AlertCard.jsx:8` |
| E5 | High | Severity vocabulary mixes `SEVERE` (hardcoded) with `MAJOR`/`CRITICAL` (UI). | `index.js:268-271`; `AlertCard.jsx:66-70` |
| E6 | High | Allergy substring matching misses class cross-reactivity, e.g. a `Penicillin` allergy does not match `Amoxicillin`. | `index.js:204-205` |
| E7 | High | `checkOnly` is not enforced by the API; a non-`checkOnly` call saves a prescription with no `force` requirement. | `index.js:365-455` |
| E8 | High | Audit status collapses everything to `SAFE`/`WARNING`, losing critical/review information. | `index.js:348` |
| E9 | Medium | Hardcoded rules include unsupported claims (e.g. phenylephrine + atorvastatin “both can increase blood pressure”) and drugs not in the catalogue. | `index.js:35-40, 94-106, 121-126` |
| E10 | Medium | The context AI is trained on explicitly synthetic data (`generate_data.py`) but is presented as clinical evidence with “AI Confidence”. | `ai_service/generate_data.py:1-19`; `AlertCard.jsx:38-57` |
| E11 | Medium | When the AI service is down, the only fallback is “both burden the liver”; this is not a safe substitute. | `index.js:320-331` |
| E12 | Medium | Every check creates an `AlertLog`; repeated checks inflate analytics. | `index.js:365-380` |

---

## 8. Authentication and API Security Defects

| # | Severity | Defect | Evidence |
|---|---|---|---|
| S1 | Critical | `/login` returns the full `Doctor`/`Patient`/`Admin` row, including the bcrypt `password` hash. Confirmed live. | `index.js:1043-1065`; live probe returned `password` key |
| S2 | Critical | No route is protected by JWT or a session; `JWT_SECRET` is present but unused. Any caller can read all patients, prescribe, override, and change settings. | `index.js` (no auth middleware) |
| S3 | High | CORS is fully open (`cors()`), no origin allowlist. | `index.js:15` |
| S4 | High | `/admin/settings` reads/writes a file with no authorization. | `index.js:973-992` |
| S5 | High | `/feedback`, `/emergency-override`, `/review-override`, `/retrain` are unauthenticated. | `index.js:592-1017` |
| S6 | Medium | Mongo URI is hardcoded in `config/mongo.js`, ignoring `MONGO_URI`. | `config/mongo.js:5` |
| S7 | Medium | `/patients` returns all 6,100 patients with nested prescriptions in one response; no pagination. | `index.js:713-716` |
| S8 | Medium | No rate limiting, input validation, or request size limits. | global |

These are real production blockers but are outside the requested DDI-integration scope. They are documented here and partially mitigated where they intersect the safety workflow (login response hygiene, write-time enforcement). Full auth hardening should be a separate change.

---

## 9. Fabricated or Over-Stated Dashboard Metrics

| # | Severity | Defect | Evidence |
|---|---|---|---|
| D1 | High | `estimatedLivesSaved = blockedCount + floor(warningCount * 0.3)` is invented. | `index.js:581`; `AdminDashboard.jsx:127-135` |
| D2 | High | Doctor “safety score” is hardcoded to 98; “active prescriptions” = 40% of total; rank is thresholded. | `DoctorStatsModal.jsx:11-18` |
| D3 | High | Doctor stats have a hardcoded demo fallback (142 prescriptions, 89 patients, 34 active, 98%). | `DoctorStatsModal.jsx:20-27` |
| D4 | High | UI claims “Clinical Proof: ACTIVE” and “Neural Precision Trend” while the model is synthetic and unvalidated. | `AdminDashboard.jsx:192, 209, 225-227` |
| D5 | Medium | `accuracy` is computed as `100 − (SAFE corrections / warnings)`, not model accuracy. | `index.js:543-549` |
| D6 | Medium | `blockRate` divides by zero when no logs exist, producing `NaN`. | `index.js:521` |
| D7 | Medium | `AdminDashboard` divides by `totalEvents` with no zero guard. | `AdminDashboard.jsx:45, 157, 167, 177` |
| D8 | Medium | Analytics distribution only has Safe/Warning/Blocked; new review states would disappear. | `index.js:522-526`; `AnalyticsDashboard.jsx:89-91` |

The requirement to not fabricate dashboard statistics means D1–D3 must be removed or replaced with real queries, and D4–D5 must be relabeled as demo/synthetic.

---

## 10. Date and Demo-Data Defects

| # | Severity | Defect | Evidence |
|---|---|---|---|
| T1 | Medium | Seed scripts use relative dates (`faker.date.past({ years: 2 })`) so a fresh seed is current, but there is no idempotent refresh for an existing database. | `seed.js:288, 300`; `seed_big_data.js:103-105` |
| T2 | Medium | `Patient.nextAppointment` can be in the past (observed 2026-02-06) and is displayed as “Upcoming”. | live DB; `PatientPortal.jsx:148` |
| T3 | Low | `ModelVersion` creation dates are all 2026-01-31, so the model history looks stale even when today is 2026-12-10. | live DB |
| T4 | Low | No guard against rewriting genuine historical records; a refresher must be scoped and idempotent. | n/a |

---

## 11. UI and Workflow Defects

| # | Severity | Defect | Evidence |
|---|---|---|---|
| U1 | High | “Safe to Prescribe” sets `successMsg`, but the confirm button is gated on `successMsg.includes("Safe!")`, which never matches. | `App.jsx:144, 839` |
| U2 | High | `ALLERGY_BLOCK` is read from `result.alerts`, but the backend never emits that status. | `App.jsx:139-145`; `index.js:382-386` |
| U3 | Medium | `AlertCard` has no rendering for an `UNVERIFIED`/`REVIEW_REQUIRED` status; unknown statuses fall through to red styling. | `AlertCard.jsx:7-8, 66-70, 76-81` |
| U4 | Medium | “Prescribe Anyway” and “Give Feedback” both open a modal labeled “Report False Positive” for genuine warnings. | `App.jsx:875-889`; `FeedbackModal.jsx:4-11` |
| U5 | Medium | `FeedbackModal` defaults the doctor correction to `SAFE`, biasing retraining. | `FeedbackModal.jsx:11` |
| U6 | Medium | `/analyze-override` is a heuristic score with a fake 1.5 s delay, presented as AI analysis. | `index.js:785-840` |
| U7 | Low | `retrain.py` uses hardcoded simulated feedback, not the database. | `retrain.py:17-26` |
| U8 | Low | NotificationBell polls without abort/cleanup and logs errors to console only. | `NotificationBell.jsx` |

---

## 12. Test and Tooling Gaps

- `backend/package.json` `test` is a failing placeholder (`echo "Error: no test specified" && exit 1`). No backend test framework.
- No Python tests; no `pytest` configuration.
- No model integrity test, no API integration test, no E2E test.
- `seed.js` deletes all data on every run; there is no safe, idempotent demo refresher.
- `scheduler.js` can retrain the synthetic context model on a cron schedule; there is no test guard to prevent it during CI.
- No `lint`/`build` evidence for the React app in the repository.

---

## 13. Integration Readiness Assessment

**Ready**

- The DDI bundle is complete, hash-verified, and loadable.
- The Prisma schema already has an `Interaction` model and a `Feedback` audit trail.
- The backend already orchestrates per-ingredient checks and writes audit logs.
- The UI already has a breakdown-based alert card that can be extended.

**Required before clinical use (and implemented in this integration)**

1. A fail-closed layered pipeline: catalogue normalization → deterministic DDInter/curated lookup → gated LightGBM DDI model → advisory context AI → patient-specific rules → explicit precedence.
2. A machine-readable DDI lookup distilled from the verified DDInter source, with traceable DDInter IDs and aliases.
3. A Python `/ddi/predict` endpoint that returns `UNKNOWN` (never `SAFE`) when the model cannot evaluate a pair.
4. Write-time enforcement of critical/review results with an explicit `force` override and audit trail.
5. Removal/replacement of fabricated dashboard statistics and synthetic-AI overclaims.
6. An idempotent demo-date refresher that preserves intervals and never touches DOB or genuine history.
7. Tests: backend unit/integration, Python model/API, frontend lint/build, and E2E.

---

## 14. What This Audit Does **Not** Claim

- No clinical validation of the LightGBM model, the DDInter labels, the curated rules, or the context AI.
- No guarantee that the DDInter source is complete or current; it is a snapshot supplied with the notebook.
- No guarantee that the seeded patient records are realistic or representative.
- No security certification. The authentication findings in §8 remain open unless separately fixed.

---

## 15. Recommended Priority Order

1. **Fail-closed pipeline + write-time enforcement** (safety correctness).
2. **Integrate the verified DDI model and DDInter lookup** (grounded interaction grading).
3. **Remove fabricated statistics and synthetic-AI overclaims** (integrity).
4. **Harden authentication and strip password hashes from responses** (security).
5. **Idempotent demo-date refresh** (usability).
6. **Automated tests and reports** (repeatability).

---

*End of pre-integration audit. Subsequent implementation and evidence are recorded in `SAFESCRIPT_CHANGELOG.md`, `SAFESCRIPT_AI_INTEGRATION.md`, and `SAFESCRIPT_TEST_REPORT.md`.*
