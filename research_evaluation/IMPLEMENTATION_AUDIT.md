# SafeScript implementation audit

Audit date: 2026-12-11. Scope: source and artifacts present in this checkout. “Verified” means directly observed in source/artifact metadata; it does not mean independently validated clinically.

## Architecture

**Verified.** The application comprises a React/Vite frontend, Express/Node backend, Prisma/SQLite operational data store, MongoDB audit integration, and FastAPI/Python AI service. The backend's safety orchestration is implemented in `backend/src/safety/engine.js`; service dependencies are injected so the engine can be run offline. The engine uses identity resolution (A), relational and DDInter deterministic evidence (B), DDI severity ML (C), optional patient-context ML advisory (D), and patient-specific deterministic checks (E).

**Verified.** The DDI lookup bundle is `backend/src/data/ddi_lookup.json`; lookup records preserve DDInter identifiers/source and missing pairs are explicitly treated as unverified, never safe. Backend response precedence is MAJOR > MODERATE > REVIEW REQUIRED > UNVERIFIED > UNKNOWN > MINOR > no known record. Deterministic severity is a floor; ML can only escalate the pair decision. The engine's own comments and code state that absence of a record is not safety evidence.

## DDI model

**Verified from the checked-in model manifest and runtime code.** Artifact version `ddi-20261208-ed1d56da32967755`; LightGBM multiclass booster; output classes Minor, Moderate, Major; no SAFE/no-interaction class. Manifest reports 90,350 labeled pairs and 1,412 drugs. The 82 per-drug features comprise ten descriptors, 64 truncated-SVD fingerprint components, and eight ATC features. Pair construction concatenates sum, absolute difference, and elementwise product, giving 246 features. It calibrates three class scores with one-vs-rest isotonic regressors, adds epsilon, renormalizes probabilities, then applies `major_threshold` (0.15 per existing tests) for a MAJOR flag; otherwise it chooses MINOR/MODERATE by argmax over those first two classes. Unknown vocabulary returns UNKNOWN.

`ddi_model/.../ddi_features.py` is the actual pair-feature implementation. The 82 drug features consist of 10 descriptors, 64 truncated-SVD fingerprint features, and 8 ATC features. SVD embeddings were precomputed at drug level; the pair construction concatenates sum, absolute difference, and elementwise product (not min/max). Pairwise similarity is disabled. Bundle hashes are validated at load time.

**Updated after locating the existing untracked `Dataset/` directory.** The eight `ddinter_downloads_code_[A,B,D,H,L,P,R,V].csv` files contain DDInter records. Combined records repeat across files. Filtering to the model drug vocabulary and the three supported severity labels, canonicalizing unordered names, and deduplicating yields exactly 90,350 unique pairs with no label conflicts: 66,840 MODERATE, 19,131 MAJOR, and 4,379 MINOR. These counts now independently verify the manifest pair count and label schema. The model vocabulary contains 1,412 drugs; 1,402 occur in the known-severity pairs. The exact historical training script and split membership still are not present. The manifest's `n_pairs=90350` and training metadata indicate the active bundle was trained over this entire labeled set. It is therefore invalid to compute new held-out metrics for that artifact using any split of these same pairs.

The manifest contains previously recorded split summaries S1/S2/S3 (plus scaffold variants), including headline macro-F1 and major recall/precision and one-vs-rest AUPRC/AUROC. They are historical metadata and are not newly reproduced in this evaluation. S1/S2/S3 definitions are not fully present alongside the model bundle, so mapping them to the requested splits is an assumption and is not made here. New research-only candidates are evaluated on explicit, disjoint splits in `scripts/benchmark_ddi_research_models.py`; they are not measurements of the active artifact.

## Patient-context model

**Verified.** `ai_service/main.py` loads `ai_brain.pkl` by default, optionally an `active_context_model.json` pointer constrained to a pickle path inside the service directory. Inference accepts age, kidney category (NORMAL/LOW/FAILURE), liver category (NORMAL/FATTY/CIRRHOSIS), admission status, two drug classes, two pathways, and two categorical dose levels; it returns a class and maximum class probability as confidence. The source labels the model synthetic and advisory, and the safety engine does not let SAFE or unknown context output clear any finding.

Training source (`ai_service/train_model.py`) uses a RandomForestClassifier (100 trees, random_state=42) in a Pipeline with OneHotEncoder for categorical inputs. It performs a random 80/20 split without stratification in this legacy trainer, then reports accuracy and writes a model. The checked-in training CSV has those ten features and `Risk_Label`; `generate_data.py` indicates synthetic rule-based row generation. Exact production artifact training provenance is not fully established from the pickle alone. A separate controlled candidate trainer uses 200 trees, class-balanced subsampling, a fixed stratified 80/20 holdout of the base synthetic data, and approved feedback appended only to the training partition; it emits an isolated candidate and applies macro-F1/MAJOR_RISK recall gates. This is not evidence of clinical validity.

## Feature engineering and labels

DDI features are symmetric pairwise combinations of drug physicochemical descriptors and fingerprints. DDI labels are three severity classes, not presence/absence. Patient-context features are categorical/ordinal-like fields and age; labels are SAFE, MODERATE_RISK, MAJOR_RISK. The two learning targets are explicitly separated in the controlled feedback code: DDI severity corrections are not a context-model target; only compatible, explicitly approved patient-context observations can enter that candidate pipeline.

## Drug identity and deterministic rules

**Verified.** `identity.js` normalizes Unicode, whitespace, case and trademark marks; resolves exact ingredient names, aliases, known catalogue drugs, and brand/product names through ingredient lists. It returns RESOLVED, AMBIGUOUS, or UNKNOWN. Multiple distinct ingredient signatures under a brand search are ambiguous. A supplied structured drug record is trusted as a record. Duplicate active/proposed ingredient counts are checked after canonicalization.

The safety engine checks explicit allergy/name or configured class matches; renal/liver status against stored metabolic pathway text (requests review and does not invent dose changes); supported dose/frequency against a stored maximum daily dose; route only where contraindicated routes exist; and duplicate ingredients. Age-specific rules are explicitly not evaluated because no drug-specific age limits are modeled. Other contraindication fields may be present but no matcher is configured.

## Severity precedence and unknown handling

**Verified.** Local relational and DDInter deterministic severities are normalized and the strongest is selected. The DDI model is queried only for a DDInter-listed pair. Its result may raise severity but cannot lower deterministic severity. A DDInter row with no severity is kept review-required/unverified when no model grade is available. A pair without deterministic records is UNVERIFIED; unknown identity is UNKNOWN. Patient-context ML can request review only and cannot assert DDI severity.

## Feedback governance, authentication, and lifecycle

**Verified.** Feedback submission route requires an authenticated DOCTOR and validates fields; idempotency keys are unique and duplicate submissions are handled. New rows are PENDING/NONE by schema defaults. Admin-only review records a FeedbackReview row and controls status/training target. Training query selects only APPROVED + PATIENT_CONTEXT + unused records; compatibility requires one complete context observation and a target-compatible correction. A minimum configured threshold with hard floor 2 prevents training below minimum. DDI corrections have no compatible context target. Candidate training has separate output path and refuses overwrite; candidate evaluation is stored and gate status returned. Deployment/rollback routes require ADMIN; candidate deployment checks target/lifecycle, configured model admin token, live reload, and writes model approval history. Runtime reload path is constrained to the AI service directory. Successful candidate evaluation does not itself activate a model.

Sessions are random bearer tokens in an in-memory store with a 12-hour TTL. `requireRole` returns 403 on wrong role; authentication returns 401. This is prototype session storage and restart invalidates sessions. Review, deployment, and rollback are admin-only at the API boundary. The existing backend integration harness was run against a temporary copy of the database and a temporary model directory; it exercises pending feedback, reviewer authorization, threshold gating, candidate creation, explicit deployment and rollback. This verifies software behavior only; synthetic fixtures are not clinician evidence. Several requested negative and idempotency cases remain without explicit request-level coverage.

## Model lifecycle

Feedback → pending review → admin adjudication → compatible context training eligibility → threshold check → isolated candidate training → holdout gate → candidate record → explicit admin deployment/reload → version and approval history. Rollback restores a previously deployed context model. Integration tests exercised core lifecycle stages against a temporary copy of the Prisma database and a temporary model directory. Coverage gaps are listed in Experiment E; no real feedback or production deployment was involved.

## Datasets and provenance

- DDI: DDInter is asserted by model bundle; raw DDInter CSVs absent. The generated deterministic lookup says it was distilled from eight DDInter CSV source files, but only the lookup JSON is in this checkout.
- Patient context: `medical_training_data.csv` is present and synthetic; generator source is present. This is not patient data or clinical gold standard.
- `feedback_data.csv` is a historical legacy CSV with generic `Unknown` drugs and non-governed labels; it is not the controlled feedback store and must not be treated as approved training evidence.
- Operational SQLite and Mongo audit stores may contain sensitive/user data and are excluded from research exports.

## Existing limitations and reproducibility risks

1. Raw DDInter source rows are present and independently reconcile to 90,350 labeled pairs. The active bundle's exact split membership and original training procedure are absent, so its historical metrics cannot be reproduced or tested without leakage. Fresh research-only candidates can be compared on new explicit splits.
2. DDI labels encode severity only among reported interactions; absent pairs do not constitute negatives.
3. No clinician-adjudicated patient-context or end-to-end prescription safety dataset.
4. Context base labels are synthetic and may encode the generator's own rule structure; no causal/clinical interpretation is warranted.
5. Feature inputs include broad drug classes/pathways and dose categories, not drug-specific pharmacokinetic or patient measurements.
6. The legacy `train_model.py` automatically appends `feedback_data.csv` and writes active model filenames, unlike the controlled candidate path; it is a reproducibility and governance hazard if invoked. It was not run.
7. Bundle manifest headline metrics lack raw predictions, exact split memberships, confidence intervals, and enough split definitions to reconstruct the evaluation.
8. External API/database availability, package/runtime version differences, and active pointer state can affect inference. Checksums and environment inventory are recorded separately.
9. A “no known interaction” result is expressly not a safety guarantee.

No clinical validation is established by this source audit.
