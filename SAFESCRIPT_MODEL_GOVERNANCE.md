# SafeScript feedback and model governance

## Workflow

1. A signed-in doctor submits feedback. The backend records it as `PENDING` and does not make it training data.
2. A signed-in administrator reviews the correction. Every decision creates a `FeedbackReview` history row. A reviewer may approve feedback for record only or approve a compatible `PATIENT_CONTEXT` example.
3. The monthly UTC scheduler and the authenticated manual retraining route use only approved, compatible, unused `PATIENT_CONTEXT` rows. `MINOR` has no patient-context target label and remains record only. DDI labels remain separate from context-model labels.
4. Training writes an isolated artifact below `ai_service/candidate_batches/`, evaluates it on the existing synthetic holdout against the current active context artifact, and leaves it inactive.
5. An administrator can deploy a candidate only after its evaluation gate passes. Deployment requires `SAFESCRIPT_MODEL_ADMIN_TOKEN` to be set for both the Express backend and the FastAPI service. The AI service validates and loads the artifact before switching its active pointer.
6. Previous context artifacts remain available for administrator initiated rollback. The service stores the active pointer in `ai_service/active_context_model.json`; this file is created only after explicit approval/reload.

## Model limits

- `SAFE`, `MODERATE_RISK`, and `MAJOR_RISK` are patient-context model classes. They are not DDI grades. The DDI model supports `MINOR`, `MODERATE`, and `MAJOR` only and has no `SAFE` class.
- The context model evaluation uses a stratified holdout from `medical_training_data.csv`, which is synthetic. The gate is a research safeguard, not clinical validation. A passing candidate still needs explicit administrator approval.
- No age, renal, hepatic, route, dosage, or contraindication thresholds were added. The existing engine continues to report unsupported rules as unavailable.
- Approved batch snapshots contain only model features and labels, not patient identifiers. They are stored with restrictive local permissions for audit and reproducibility.

## Runtime compatibility

The existing service virtualenv currently reports scikit-learn `1.8.0` and joblib `1.6.0`. The existing DDInter bundle manifest says its isotonic calibration artifact was serialized with scikit-learn `1.6.1`. The bundle loads and its inference tests pass in the current runtime, but scikit-learn emits `InconsistentVersionWarning`. This implementation does not upgrade packages, regenerate calibration, or modify either production model artifact. Candidate training uses the same virtualenv as inference so candidates are produced in the runtime's installed version. Revisit this warning through a separately tested, pinned runtime migration before changing model dependencies.

The populated database marks `v1.2.0` active, while FastAPI currently starts from `ai_brain.pkl`; these point to different artifacts. The first explicit deployment records the actual pre-deployment runtime artifact as a separate rollback entry, then aligns the active model registry to the deployed artifact. This implementation leaves existing version history and inference files intact.

## Operational setup

Set the same high-entropy `SAFESCRIPT_MODEL_ADMIN_TOKEN` in the backend and AI service environments before using deploy or rollback actions. Keep the AI service running with `ai_service/venv/bin/python` and start the backend from `backend/` so Prisma uses the configured database URL. The database migration in `backend/prisma/migrations/20261210090000_controlled_feedback_pipeline/` is additive; the interrupted session already applied it to the existing `backend/prisma/dev.db`. Do not reseed or reset that database.

Training artifacts and batch snapshots are retained under `ai_service/candidate_batches/`; review and manage retention under the deployment's clinical-data policy. No clinical validation is claimed by this workflow.
