# Final research evaluation audit

Audit date: 2026-12-11. Scope: research workspace and read-only evaluation of the current SafeScript checkout. Existing user changes in `Dataset/`, frontend files and SQLite files were preserved. Nothing was committed or pushed.

## Files created

The `research_evaluation/` workspace contains the implementation audit, IEEE Access evaluation report, README, source scripts, experiment A–F outputs/statuses, literature review CSV/comparison/BibTeX, figures status, statistical analysis, blocker notes, artifact inventory/checksum manifests, and execution logs. Experiment A includes candidate metrics, classification reports, confusion matrices, calibration bins, generalisation metrics, split inventory and raw-data audit. Experiment B contains candidate baseline comparison metrics. Experiment D contains nine synthetic context scenario outputs. Experiment E contains governance, authorization, lifecycle and eligibility matrices.

## Work completed and measured results

- **Implementation and artifact audit:** source paths and bundle metadata inspected. Eight DDInter exports resolve to 90,350 unique supported-severity pairs (66,840 MODERATE; 19,131 MAJOR; 4,379 MINOR), 1,402 represented drugs and 246 pair features. Unknown/unverified handling and deterministic severity precedence were verified in source.
- **Experiment A:** three fresh research-only LightGBM candidates and baselines were trained on leakage-checked splits; no deployed DDI model artifact was loaded for evaluation or overwritten. Candidate LightGBM macro-F1 / MAJOR recall were 0.6826 / 0.7820 (random pair), 0.6133 / 0.6301 (one unseen drug), and 0.5184 / 0.4526 (both unseen). Pair-bootstrap 95% macro-F1 intervals: [0.6728, 0.6918], [0.6048, 0.6218], [0.4942, 0.5414]. The both-unseen MAJOR false-negative rate was 0.5474. These are research candidate results, not active-model measurements.
- **Experiment B:** random-split macro-F1 for majority dummy, stratified dummy, logistic regression, random forest, and LightGBM candidate was 0.2835, 0.3361, 0.4499, 0.6179, and 0.6826. One-unseen results were 0.2852, 0.3299, 0.4248, 0.4756, and 0.6133. Both-unseen results were 0.2899, 0.3171, 0.3849, 0.3317, and 0.5184. Comparisons use identical split examples, but no tuning or paired inferential tests were performed.
- **Experiment C:** case-level ablation not evaluated; no fixed adjudicated case set covering known negatives, severity, unknowns and identity ambiguity is available. Source-level regression tests cover severity-preservation behavior. The requested offline unsafe-precedence simulation remains pending.
- **Experiment D:** nine kidney/liver combinations were evaluated for one synthetic context row. The classifier predicted SAFE for all nine; hepatic review was flagged for each non-normal liver state, while renal review was not flagged in this selected scenario. No clinical correctness metric is available or implied.
- **Experiment E:** backend unit tests passed 25/25; integration tests passed 14/14 using a temporary database copy and temporary artifact directory. Tested software paths include pending feedback, role-checked review, minimum gate, candidate creation, explicit admin deploy and rollback. Synthetic test fixtures are software verification only. The full negative/idempotency/cross-target matrix remains partially untested.
- **Experiment F:** pair-bootstrap intervals were calculated for macro-F1 and MAJOR recall; drug-cluster uncertainty and paired model significance were not addressed. No statistical superiority claim is made.
- **Literature:** 19 candidate records are in the review CSV, with a verified references seed set in BibTeX. Literature is methodological/architectural context; there are no direct quantitative comparisons. Bibliographic field extraction and systematic review completeness remain unfinished.

## Tests and checks

- AI/DDI unit tests: 16 passed, 0 failed.
- Backend unit tests: 25 passed, 0 failed.
- Backend integration tests: 14 passed, 0 failed; the integration harness copies the existing DB to a temporary directory and cleans it up.
- DDI candidate and patient-context scenario scripts completed.
- Read-only artifact inventory completed for 21 source/model/data files. Matplotlib is unavailable in the project environment, so no figure assets were generated. A frontend build was unnecessary because no frontend files were edited.
- Production/development SQLite hashes remained at the initial values: `backend/prisma/dev.db` 4d9714d7…bede8; nested DB 179e98f0…e2e2; journal 7805223f…f803. Patient-context and DDI active model hashes also remained unchanged; exact values are in `manifests/artifact_inventory.json` and initial/final verification logs.
- No secrets were added to research outputs. No migration/reset command, production model training, deployment, commit, or push was performed.

## Pending work and limitations

1. Do not submit the report as a clinical validation study. No clinician-adjudicated end-to-end dataset or patient outcome evidence exists.
2. Recover the deployed DDI model's exact training recipe, split membership and predictions to reproduce its historical metrics; current raw pairs overlap its training set.
3. Add valid end-to-end adjudicated cases and execute the seven requested engine variants, including offline-only severity safeguard ablation.
4. Conduct stronger baseline tuning on training-only folds, retain predictions, run paired comparisons, and use drug-cluster bootstrap for generalisation claims.
5. Expand patient-context scenarios and add clinician-adjudicated reference labels before calculating clinical metrics.
6. Complete explicit governance edge tests for idempotency, patient authorization, rejected/pending/ineligible exclusion, cross-target isolation, evaluation failure and unauthorized deployment/rollback.
7. Install Matplotlib only in a separate pinned research environment, render the figures whose experiments are complete, and leave unavailable experiment figures marked NOT EVALUATED.
8. Complete publisher-level verification and field extraction for at least 15 papers; current literature seed records do not constitute a systematic review.
9. Reproduce runs in a pinned environment. Current virtual environment scikit-learn differs from the artifact metadata version and emits pickle compatibility warnings.

## Closest-paper comparison status (added 2026-12-11)

- Independently inspected the complete primary KITE-DDI IEEE Access paper and checked bibliographic metadata against IEEE Xplore. Verified the supplied Table 5 macro-F1/weighted-F1 values for Evaluation, U1 and U2; documented Table 4 metrics, dataset sizes/classes/sources, model/training protocol, ablations and author-stated limitations.
- Created `closest_paper_comparison/` with the paper audit, IEEE-style discussion, metrics and methodology CSVs, capability matrix, comparison limitations, reproduction feasibility, and a macro-F1 contextual SVG chart.
- Determined that the comparison is cross-study contextual, not head-to-head: KITE-DDI uses DrugBank event labels (65/100 classes) and SMILES plus DRKG; SafeScript uses DDInter severity labels (3 classes) and engineered pair features. U1/U2 have related high-level unseen-drug definitions, but split construction and samples are not shown equivalent. KITE Evaluation is not established as SafeScript's random split.
- Public KITE-DDI code exists; data/model bundle is external and technical requirements include CUDA/PyTorch. A fair reproduction with current SafeScript DDInter data is not feasible because pairs and labels do not align. No labels were mapped, and no production database/model was changed.
- Updated `IEEE_ACCESS_EVALUATION_REPORT.md` with comparator status. No direct superiority or clinical-effectiveness claim is made. Existing experiments and their previously recorded status are otherwise unchanged.

The resulting workspace is a defensible partial evaluation package. It supports preliminary DDI candidate benchmarking and software checks, but does not establish layered clinical safety superiority or readiness for an IEEE Access submission without the work above.
