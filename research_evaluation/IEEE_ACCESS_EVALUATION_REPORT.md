# SafeScript: Evaluation of a Layered Medication-Safety Decision-Support Architecture

## Abstract

SafeScript combines deterministic drug identity and interaction evidence, severity prediction, patient-context advisories, patient-specific checks, and governed clinician feedback. This report audits the implementation and evaluates isolated research candidates on a newly defined DDInter split protocol. Eight raw DDInter exports reconcile to 90,350 unique labeled pairs, with 1,402 represented drugs and 246 symmetric pair features. Because the deployed model was trained using this full pair set and historical split membership is unavailable, its performance cannot be newly estimated without leakage. Fresh LightGBM and baseline candidates were trained independently. The patient-context classifier and its source data are synthetic; no clinician-adjudicated safety dataset is available. Source inspection verifies unknown evidence is not treated as safe and ML cannot downgrade deterministic severity. These are implementation properties, not clinical effectiveness. No clinical validation, improved outcomes, or significance claim is made.

## 1. Introduction and motivation

DDI classifiers commonly estimate labels on curated interaction datasets. A prescribing workflow also must resolve product names to ingredients, preserve evidence provenance, handle database absence, account for patient records, and define authority over model updates. SafeScript implements these concerns in a layered architecture. Fresh candidate comparisons measure severity classification on DDInter; the end-to-end layered advantage remains unmeasured because a clinician-adjudicated fixed case set is absent.

## 2. Research gaps, objectives, and contributions

The audit identifies a gap between an offline severity classification task and a patient-level prescribing decision. A three-class DDI model without a non-interaction class cannot rule out interactions. Reported split summaries cannot be independently reproduced without raw pairs, exact split membership, and predictions. The patient-context training data has synthetic labels and cannot support a clinical claim.

Objectives are to (i) characterize the actual implementation and provenance, (ii) preserve safety properties in evaluation design, (iii) execute reproducible checks supported by this checkout, and (iv) specify missing evidence precisely. The raw pairs are available, but the exact historical split membership, code and predictions needed to reproduce the deployed model's reported evaluation are not. Contributions of this workspace are an implementation audit, an artifact inventory and safe read-only runner, a distinction between historical metadata and newly measured results, and a pending-experiment record.

## 3. System architecture and methods

The system has a React/Vite UI, Express backend, Prisma/SQLite operational store, MongoDB audit component, and FastAPI AI service. The backend normalizes identities, consults local and DDInter deterministic records, sends only listed pairs to the DDI severity model, applies patient-context ML only as an advisory, runs supported deterministic patient checks, and aggregates with a severity/review precedence policy. Figure 1 is pending because Matplotlib is not installed in the project environment; no chart is supplied as an experimental result.

### 3.1 DDI model and data

The checked-in manifest reports 90,350 labeled pairs and 1,412 vocabulary entries. Raw files deduplicate to 66,840 MODERATE, 19,131 MAJOR, and 4,379 MINOR labels, across 1,402 drugs appearing in labeled interactions. The 82 per-drug features combine ten descriptors, 64 SVD components and eight ATC features; sum, absolute difference and elementwise product create 246 pair features. The deployed model applies isotonic one-vs-rest calibration, probability renormalization and a 0.15 MAJOR flag threshold; unknown vocabulary returns UNKNOWN. There is no SAFE class. Historical manifest metrics remain metadata because this booster trained on these source pairs.

### 3.2 Identity and deterministic checks

Identity resolution supports normalized names, aliases, catalogue ingredients and product ingredient lists; ambiguity and missing identities remain explicit. Deterministic DDI evidence comes from a relational Interaction table and a DDInter-derived lookup. Unknown pair records become UNVERIFIED. Allergy matching, organ pathway review, stored maximum-dose comparisons, contraindicated routes where available, and duplicate ingredient checks are implemented. Age-specific thresholds and unsupported contraindication matching are not inferred.

### 3.3 Patient context

The context model is a RandomForest pipeline over age and categorical status/class/pathway/dose features. The source dataset is synthetic; the endpoint calls the output advisory only. The safety engine maps its risk output to review, never a DDI grade. No clinical labels or outcomes exist to estimate sensitivity, specificity, false reassurance, or patient benefit.

### 3.4 Feedback governance

The controlled path stores pending feedback, permits admin adjudication, filters eligible context observations, enforces a configured minimum, trains a separate candidate, evaluates against a synthetic holdout, and requires explicit admin approval to deploy. The separate legacy trainer has different behavior and should not be used for this evaluation. A governance test suite using a throwaway database is not yet available in this workspace; lifecycle outcomes are therefore source-audit evidence only.

## 4. Experimental design and results

### Experiment A: DDI benchmark

The deployed artifact's benchmark remains **not independently reproducible**. Its manifest records historical S1 macro-F1 0.7044 and MAJOR recall 0.9108, S2 macro-F1 0.4702 and MAJOR recall 0.9316, and S3 macro-F1 0.3290 and MAJOR recall 0.8903. These are metadata, not new results, and split labels cannot be mapped confidently to this protocol. Fresh research-only candidates were trained on explicit non-overlapping splits with seed 20261211. For the 300-tree LightGBM candidate, macro-F1 was 0.6826 (pair-bootstrap 95% CI 0.6728–0.6918) and MAJOR recall 0.7820 on random pair holdout; macro-F1 0.6133 (0.6048–0.6218) and recall 0.6301 with one unseen drug; macro-F1 0.5184 (0.4942–0.5414) and recall 0.4526 with both unseen. Intervals are pair-level and do not model drug clustering. These are not deployed-model results; probabilities were not calibrated and decisions use argmax rather than the deployed threshold. Full metrics, per-class reports, confusion matrices and split checks are in `experiment_a/`.

### Experiment B: baselines

The fixed-budget comparison used majority and stratified dummy classifiers, logistic regression, random forest, and a fresh LightGBM candidate on common train/test examples. Macro-F1 on random split was 0.2835, 0.3361, 0.4499, 0.6179 and 0.6826, respectively. On one-unseen-drug split, scores were 0.2852, 0.3299, 0.4248, 0.4756 and 0.6133; on both-unseen they were 0.2899, 0.3171, 0.3849, 0.3317 and 0.5184. Full metrics, timing and intervals are in `experiment_b/experiment_b_baseline_comparison.csv`. No nested CV or broad tuning was performed, so this is a preliminary fixed-budget comparison and does not establish active-model superiority.

### Experiment C: layered ablation

**Not evaluated for case-level performance.** No fixed ground-truth case set with known non-interactions, known severity, unknowns, and ambiguous identities is present. Source inspection verifies a deterministic severity floor and unknown/unverified handling. A future ablation must run variants offline on identical cases and must never change the live engine. The unsafe no-precedence variant is restricted to offline simulation.

### Experiment D: patient context

**Synthetic technical behavior only; no clinical accuracy result.** The source dataset has 1,000 synthetic rows (SAFE 565, MODERATE_RISK 271, MAJOR_RISK 164). One fixed synthetic row was evaluated under nine kidney/liver combinations. The context classifier returned SAFE in all nine cases, while the deterministic hepatic pathway review flag was true for all three non-normal liver states; the renal flag remained false in this selected scenario. These outputs demonstrate different technical paths, not appropriateness or accuracy. No ground truth is available. Predictions and flags are in `experiment_d/experiment_d_scenario_results.csv`. Age-specific safety policy is unsupported; organ pathway and dose checks request review where data permit and avoid invented thresholds.

### Experiment E: feedback governance

Backend unit and integration suites passed (25 unit tests and 14 integration tests). The integration harness copies the pre-existing SQLite database into a temporary directory and runs with a temporary AI model directory; the production databases, active models, and live deployment were not changed. It verifies unauthenticated rejection, doctor/admin role boundaries for review, pending submission, recorded admin adjudication, compatible eligibility, the configured minimum gate, isolated candidate creation, explicit admin deployment, recorded deployment history, and rollback. Synthetic test feedback exists only in the disposable test database and is software verification, not real feedback or model evidence. Separate unit coverage verifies DDI MINOR is excluded from the context target. The full requested matrix remains incomplete: patient-role request coverage, duplicate idempotency, rejected/pending/ineligible exclusion permutations, cross-target rejection, failed evaluation and unauthorized rollback/deployment cases need explicit request-level tests. The legacy feedback CSV was not used.

## 5. Statistical analysis

Pair-level 500-resample percentile bootstrap intervals were computed for macro-F1 and MAJOR recall for fresh candidates. These condition on held-out pairs and do not estimate independent-drug uncertainty. No paired significance tests or superiority claims were made because per-example predictions were not retained for inferential comparisons. The fixed comparison is not tuned and models have different capacities. Split checks show zero unordered-pair overlap; random split shares drug identities by design, while unseen splits hold out drugs. See the split inventory and `experiment_f/STATISTICAL_ANALYSIS.md`.

## 6. Closest-paper comparison: KITE-DDI

The primary methodological comparator is Tamir and Yuan's KITE-DDI, *IEEE Access* 13 (2025), 40028–40043, DOI 10.1109/ACCESS.2025.3547594. The full open-access paper and IEEE Xplore publication record were independently inspected. Verified extraction, metric provenance, capability comparison, reproduction feasibility, limitations and a contextual chart are in `closest_paper_comparison/`.

KITE-DDI reports DrugBank event-type prediction (65 classes in Dataset 1 and 100 in Dataset 2) from paired SMILES and DRKG TransE embeddings. SafeScript's research DDI task classifies DDInter-derived severity into MINOR/MODERATE/MAJOR from descriptor/fingerprint/ATC pair features. These taxonomies cannot be mapped, and the models use different datasets and feature systems. Therefore the metric comparison is cross-study context, not a direct head-to-head evaluation. The paper's preliminary Table 5 values were verified: Evaluation macro/weighted F1 0.6744/0.8883; U1 0.5118/0.6628; U2 0.0657/0.4698. The Table 5 Evaluation row is described in context as validation and is not established as a random holdout. SafeScript fresh candidate macro-F1 is 0.6826 random, 0.6133 one-unseen, and 0.5184 both-unseen; the analogously named splits are not equivalent datasets or protocols.

The public KITE-DDI code is MIT-licensed, while its data/model bundle is linked externally and requires a CUDA/PyTorch environment. A fair reproduction on SafeScript data is not possible because event labels, drug pairs and source data do not align. No labels were mapped or invented; no production model or database was changed. SafeScript's cold-start candidate scores decline under unseen-drug evaluation, and its both-unseen MAJOR recall is 0.4526 (FNR 0.5474). These are research-only metrics, not deployed-model or clinical outcomes. See `closest_paper_comparison/SAFE_SCRIPT_VS_KITE_DDI.md` for the IEEE-style discussion.

The wider literature seed set remains contextual rather than systematic; this additional audit closes the detailed extraction for the closest comparator only. It does not establish systematic-review completeness.

## 7. Limitations and threats to validity

The active artifact's historical split files are absent; its metadata cannot substitute for reproducibility. DDInter has interaction-only labels and no implicit negatives. Drug-level generalization depends on split construction; precomputed SVD features expose unsupervised information over the full vocabulary. Synthetic context labels are not clinical truth. The end-to-end system lacks a clinician-adjudicated case set. Operational databases have pre-existing user modifications and were not queried or changed. Matplotlib is missing. Literature comparisons are methodological, not direct. Source correctness does not establish clinical utility.

## 8. Ethics and reproducibility

No identifiable patient data were exported. No production data or model was modified, and no candidate was deployed. The audit excludes both operational SQLite files from experimental inputs. Reproduction metadata and hashes are in `manifests/`; the safe runner is `run_all.py`. Follow the README for commands. The package records pending work instead of fabricating cases or labels.

## 9. Conclusion

This checkout supports preliminary severity benchmarks for freshly trained research candidates and verifies implementation properties: SafeScript retains deterministic severity, treats missing evidence as unverified, and keeps context predictions advisory. It does not support a defensible quantitative claim that the deployed model or layered architecture improves prediction or clinical safety. That claim requires recoverable historical training/split provenance, tuned baseline comparisons, clinician-adjudicated end-to-end cases, temporary-database governance tests, and a pinned environment.

## References

See `verified_references.bib` and `literature_comparison.md`. Bibliographic evidence must be rechecked against publisher metadata when preparing final submission.
