# SafeScript: Layered Medication-Safety Decision Support — Research Documentation

**Document status:** comprehensive research documentation package; not a clinical validation report.  
**Evidence cutoff:** 11 December 2026.  
**Project:** SafeScript.  
**Reproducibility workspace:** [`research_evaluation/`](../research_evaluation/README.md).

## Abstract

Medication-safety decision support must do more than assign a label to a drug pair. It must resolve product identities, account for the limits of interaction evidence, preserve deterministic evidence when a model is uncertain, incorporate patient information only where supported, and govern how clinician feedback may affect future models. SafeScript is an implemented prototype that combines a React prescribing interface, an Express orchestration backend, deterministic local/DDInter interaction evidence, a restricted LightGBM severity service, patient-context advisories, patient-specific checks, audit records, and a review-gated feedback lifecycle. This document describes the system and reports the evaluation evidence available in the repository.

Eight DDInter exports reconcile to 90,350 unique labeled interaction pairs across 1,402 drugs: 66,840 MODERATE, 19,131 MAJOR, and 4,379 MINOR. The deployed DDI model was trained on these source pairs and its historical split membership is unavailable, so it was not rescored. Fresh research-only LightGBM candidates achieved macro-F1 of 0.6826 on a random pair split, 0.6133 with one unseen drug, and 0.5184 with both drugs unseen. A fixed-budget baseline comparison is reported on the same split examples. These are preliminary severity-classification measurements, not deployed-model or clinical outcomes. The patient-context training data and scenario probe are synthetic; no clinician-adjudicated end-to-end case set exists. Source inspection and selected software tests support specific implementation properties, including unknown-state preservation, deterministic severity precedence, and core feedback lifecycle behavior. Layered case-level ablations remain unevaluated. Accordingly, this work documents a safety-oriented architecture and preliminary component evidence, but does not establish clinical effectiveness, reduced medication harm, or superiority over another system.

## 1. Introduction and motivation

Computational drug–drug interaction (DDI) prediction has developed from curated databases and feature-based classifiers toward multimodal molecular models and biomedical knowledge graphs [1]–[4], [7]–[14]. Yet a prescribing decision involves more than pairwise prediction. The application must decide what a entered product contains, whether a pair is represented in an evidence source, what to do when a source is silent, whether patient-specific factors require review, and who is authorized to turn feedback into a model change.

SafeScript was built as a medication-safety workflow prototype. Its central design choice is to combine deterministic evidence and learned predictions under an explicit decision policy. A DDI classifier has only three severity classes and no no-interaction class. It therefore cannot establish that a drug pair is safe. Unknown identity, missing evidence, and unavailable model results are kept as unresolved or review states. Patient-context machine learning is advisory and is not mapped to DDI severity.

This package distinguishes implementation evidence, software verification, research-candidate benchmarks, synthetic scenarios, historical artifact metadata, and clinical evidence. The last category is absent: SafeScript has not been evaluated against a clinician-adjudicated prescription cohort or patient outcomes.

## 2. Problem statement

Given a prescription and available catalogue and patient records, the system must resolve medication identity and aggregate available interaction, patient-context, and patient-specific findings into an actionable result. The system must not treat missing interaction records, unknown drugs, model failures, or a three-class severity prediction as evidence of no risk. It must retain the source and type of each finding and constrain model updates to reviewed, eligible feedback and explicit authorization.

This is a system-design and preliminary component-evaluation problem. The available labeled DDI task concerns severity among known positive interaction records. It does not contain a validated no-interaction class, and the synthetic context labels do not represent clinical outcomes. Therefore, neither benchmark can answer whether SafeScript safely clears prescriptions or improves patient outcomes.

## 3. Literature survey

The reviewed literature spans several related but distinct tasks. Deng et al. introduced a multimodal framework for predicting DDI events [1]. MUFFIN fuses features at multiple scales [2], while MDNN combines modalities in a deep neural model [6]. Graph-based methods represent drugs and relations through molecular or biomedical graphs: SumGNN summarizes multi-typed knowledge graphs [3], and later work explores molecular graph attention, multi-type feature fusion, dual graphs, emerging interaction prediction, and cross-domain graph learning [7]–[13]. RichDDI combines knowledge-graph and text representations and reports an instrument-validation study [4]. Zhao et al. survey DDI databases, web servers, and computational models [14].

Clinical decision support research addresses workflow and human outcomes rather than only benchmark labels. A systematic review and meta-analysis examines prescribing CDSS effects [5]; a systematic review studies clinician performance with machine-learning decision support [6]; and Levivien et al. assess a hybrid decision-support system in medication review practice [17]. These studies motivate evaluation at the point of care, but they do not validate SafeScript.

KITE-DDI is the closest methodological comparator audited for this package. It combines paired SMILES with DRKG TransE embeddings and predicts DrugBank-derived event classes [16]. It is not a common benchmark for SafeScript: the source data, label taxonomy, model inputs, partitions, and reported test sizes differ. A review CSV of 19 candidate literature records and the verified reference seed set are linked in the [folder guide](README.md#detailed-evidence-already-in-the-repository).

## 4. Research gaps

The literature and implementation audit expose five gaps relevant to this prototype:

1. **Task-to-workflow gap:** benchmark severity classification does not by itself resolve product identity, evidence absence, patient factors, or clinician action.
2. **Cold-start evidence gap:** random pair partitions can share drug identities across train and test; performance must also be examined under drug holdout.
3. **Unknown-state gap:** a positive-only severity dataset cannot validate safe clearance for unlisted or unverified pairs.
4. **Clinical-context gap:** this project's context training data are synthetic and no adjudicated context labels or patient outcomes are available.
5. **Governance evidence gap:** feedback and lifecycle mechanisms exist, but some authorization, idempotency, exclusion, and failure-mode cases remain untested.

## 5. Research objectives and contributions

The objectives are to characterize the implemented architecture and its data provenance; evaluate fresh DDI candidates using explicit pair and drug partitions; compare fixed-budget baselines on the same examples; inspect identity, severity, unknown-state, patient-context, and governance behavior; and state precisely which claims remain unsupported.

The documented contributions are: (a) an audited account of a layered medication-safety implementation; (b) a research-only DDI benchmark that avoids scoring the deployed model on training-overlapping source pairs; (c) an explicit distinction between deterministic, predictive, advisory, and governance pathways; (d) a KITE-DDI comparison with non-equivalence limitations; and (e) an evidence inventory and reproducibility package that preserves unavailable experiments as unavailable.

## 6. Complete system architecture

The user interface is implemented with React and Vite. It sends prescribing requests to an Express backend. Prisma provides access to SQLite operational records; the implementation also uses a MongoDB audit component. The backend resolves medication identities and orchestrates local/DDInter lookup, DDI model requests, patient-context inference, supported patient-specific checks, and decision aggregation. The FastAPI service exposes context and DDI endpoints. The source audit and current-state description are available in the [implementation audit](../research_evaluation/IMPLEMENTATION_AUDIT.md) and [current-state audit](../SAFESCRIPT_CURRENT_STATE.md).

![SafeScript architecture overview](figures/safescript_architecture.svg)

**Fig. 1.** Audited system flow. Solid arrows represent request/decision flow; dashed arrows represent advisory, audit, or governed feedback flow. This is an explanatory architecture figure, not an experimental result.

The runtime flow is: (1) receive the prescription; (2) resolve products to ingredient identities; (3) retrieve deterministic local/DDInter evidence; (4) request a severity estimate only for eligible listed pairs whose deterministic record does not already settle severity; (5) evaluate supported patient checks and request a context advisory; (6) aggregate findings under explicit precedence; and (7) expose the result and record relevant audit information. The feedback lifecycle is a separate governed path described in Section 14.

## 7. Dataset descriptions

### 7.1 DDInter interaction severity data

Eight DDInter export files in `Dataset/` were deduplicated to 90,350 unique supported-severity pairs. Their labels are 66,840 MODERATE, 19,131 MAJOR, and 4,379 MINOR, covering 1,402 drugs appearing in labeled interactions. The deployed bundle manifest lists 1,412 vocabulary entries; this is a vocabulary count and differs from the count of drugs represented in labeled pairs. The raw-data audit is `research_evaluation/experiment_a/dataset_audit.json`; split details are in `experiment_a_split_inventory.csv`.

The task is three-class severity classification over known positive interaction records. It contains no SAFE/no-interaction class. Absence from this source therefore cannot be interpreted as evidence that a pair has no interaction.

### 7.2 Drug features

The feature representation contains 82 per-drug features: ten descriptors, 64 fingerprint SVD components, and eight ATC features. Symmetric pair construction concatenates the two per-drug vectors' sum, absolute difference, and elementwise product, producing 246 pair features. SVD is fit over the full drug vocabulary, a transductive exposure limitation documented in the experiment status.

### 7.3 Patient-context data

The context model was trained using 1,000 synthetic rows: SAFE (565), MODERATE_RISK (271), and MAJOR_RISK (164). These records are generated, not observed patient cases. They support software-path exercises only and cannot establish context-model accuracy or clinical validity.

### 7.4 Feedback data

The controlled feedback pipeline separates pending submissions from administrator-reviewed records and only selects compatible, approved, unused patient-context examples for its context target. DDI severity labels are not context labels; MINOR is excluded from that target. The legacy feedback CSV was not used in these evaluations. No real feedback was used to create a research candidate in the documented governance tests.

## 8. Methodology

The evaluation workspace preserves a read-only artifact inventory and executes isolated research candidate experiments. Because the active DDI bundle was trained on the full set of source pairs and the original split membership is unavailable, the active artifact was excluded from new scoring. Fresh candidate models were fit for the explicit split protocols and compared against baseline models on matching examples.

The random-pair split uses a stratified 80/20 split of unordered pairs with seed 20261211. The one-unseen protocol holds out 20% of the drug vocabulary and evaluates pairs with exactly one held-out drug, while training uses pairs containing no held-out drug. The both-unseen protocol tests pairs containing two held-out drugs and trains on pairs containing neither; cross-boundary pairs are excluded. Split checks assert no unordered-pair overlap and record drug overlap. Full implementation and split details are in [`experiment_a/STATUS.md`](../research_evaluation/experiment_a/STATUS.md) and [`experiment_a_split_inventory.csv`](../research_evaluation/experiment_a/experiment_a_split_inventory.csv).

Fresh candidate probabilities are uncalibrated and use argmax classification. This differs from the deployed bundle's calibration and threshold policy. The comparison is preliminary and fixed-budget; it does not include broad hyperparameter search or nested cross-validation. The benchmark script and run metadata are retained in the evaluation workspace.

## 9. Model architectures

### 9.1 DDI severity candidate

The evaluated research candidate is LightGBM multiclass classification over 246 symmetric pair features, with MINOR, MODERATE, and MAJOR outputs. It is a severity grader only for pairs represented by the source vocabulary and should not be interpreted as a no-interaction detector. Its three split-specific candidate results are summarized in Section 16 and the full per-class metrics are in `experiment_a/`.

### 9.2 Deployed DDI bundle

The checked-in DDI bundle is version `ddi-20261208-ed1d56da32967755`, with LightGBM, preprocessing, calibration, thresholds, drug features, and a manifest. The runtime applies isotonic one-vs-rest calibration, renormalizes probabilities, and uses a configured MAJOR flag threshold. Unknown vocabulary is returned as UNKNOWN. The bundle's historical scores are metadata only for this report because exact split membership and training recipe are unavailable and the model saw the source pairs.

### 9.3 Patient-context model

The context model is a RandomForest pipeline over age and categorical medication/patient status, class, pathway, and dose features. It emits SAFE, MODERATE_RISK, or MAJOR_RISK as an advisory output. These labels are distinct from DDI severity labels. The source data are synthetic; no clinical performance estimate is warranted.

## 10. Drug identity resolution

Identity resolution normalizes text and canonical names, consults aliases and catalogue records, and maps products to their ingredient records. Duplicate candidates are deduplicated. Ambiguous or absent matches remain unresolved rather than being silently treated as a known drug. This process is implemented in `backend/src/safety/identity.js`; deterministic DDI name and pair lookup is in `backend/src/safety/ddiLookup.js`.

Identity resolution is necessary because branded products and ingredient names may differ, and combination products can contain multiple active ingredients. Available tests exercise selected normalization and duplicate-resolution behavior. There is no clinician-adjudicated identity benchmark, so identity accuracy, coverage, and ambiguity rates have not been estimated. Supporting checks are summarized in [Experiment C status](../research_evaluation/experiment_c/STATUS.md).

## 11. Layered safety engine

The backend engine is organized as cooperating decision paths rather than a single classifier. It constructs medication ingredient sets and pair combinations, retrieves deterministic interaction records, optionally obtains a model severity estimate for eligible DDInter-listed pairs, evaluates patient-specific checks, converts findings into decision records, and applies severity/review precedence. Unknown, unavailable, or unverified evidence remains visible as such.

The main invariant is that a model result cannot downgrade a stronger deterministic severity. For example, a deterministic MAJOR record remains MAJOR even if an injected model returns MINOR. Source-level behavior and software regression checks are recorded in `experiment_c_severity_precedence.csv`. These checks verify implementation behavior; they do not estimate clinical sensitivity or false-negative risk.

## 12. Patient-context processing

The context model is invoked as an advisory pathway. Its output is not a DDI grade and is not clinical ground truth. Supported deterministic checks include allergy matching, duplicate ingredient detection, dose comparisons where maximum-dose data exist, and selected organ-pathway review. Unsupported thresholds are not inferred; when needed data or policy are absent, the engine cannot claim that the check has cleared the prescription.

No age-specific thresholds or clinician-validated renal/hepatic decision rules were added for this evaluation. A synthetic scenario experiment varies kidney and liver categories for one fixed feature row; those scenarios are reported in Section 18. They demonstrate code-path behavior only.

## 13. Feedback governance

The controlled lifecycle is: clinician submission as PENDING; administrator review with a recorded decision; filtering to approved and compatible context examples; enforcement of a minimum data gate; isolated candidate training; evaluation against an existing synthetic holdout; and explicit administrator deployment only after the gate passes. Prior context artifacts can be restored through an administrator rollback path. The lifecycle and evidence boundaries are detailed in [`SAFESCRIPT_MODEL_GOVERNANCE.md`](../SAFESCRIPT_MODEL_GOVERNANCE.md).

Software tests ran against a temporary database copy and temporary artifact storage. Tests cover pending feedback, role-checked review, eligibility, minimum-count blocking, candidate creation without automatic activation, explicit deployment, and rollback. Some negative and edge paths remain not evaluated, including explicit duplicate idempotency, complete exclusion permutations, failed-evaluation blocking, and request-level unauthorized deployment/rollback. The matrix is in [`experiment_e_governance_test_results.csv`](../research_evaluation/experiment_e/experiment_e_governance_test_results.csv). Synthetic fixtures are not real feedback evidence and do not show model improvement.

## 14. Experimental setup

Experiments used the current repository's raw DDInter exports and an isolated candidate training path. Seed, split rules, pair-overlap checks, and model settings are recorded in the experiment scripts, status files, and outputs. Baselines included majority and stratified dummy classifiers, scaled logistic regression, random forest, and LightGBM. Learned scaling was fitted on training rows. The deployed booster was omitted because it had been exposed to the full labeled pair table.

The documented environment reports a scikit-learn version mismatch against the deployed calibration artifact metadata, which emits a compatibility warning. The active model files were not changed. Reproduction should use a pinned clean research environment and preserve artifact hashes; the limitations are listed in [`EXPERIMENT_BLOCKERS.md`](../research_evaluation/limitations/EXPERIMENT_BLOCKERS.md).

## 15. Baseline comparisons

On identical split examples, fixed-budget macro-F1 for majority dummy, stratified dummy, logistic regression, random forest, and the fresh LightGBM candidate was:

| Split | Majority dummy | Stratified dummy | Logistic regression | Random forest | LightGBM candidate |
|---|---:|---:|---:|---:|---:|
| Random pair | 0.2835 | 0.3361 | 0.4499 | 0.6179 | **0.6826** |
| One unseen drug | 0.2852 | 0.3299 | 0.4248 | 0.4756 | **0.6133** |
| Both unseen drugs | 0.2899 | 0.3171 | 0.3849 | 0.3317 | **0.5184** |

The complete numerical comparison is [`experiment_b_baseline_comparison.csv`](../research_evaluation/experiment_b/experiment_b_baseline_comparison.csv). This fixed-budget comparison does not establish statistical superiority: no tuning search or paired inferential test was conducted, and candidate predictions were not retained for paired comparisons.

## 16. Ablation studies

### 16.1 DDI model baselines and feature ablation

The available baseline comparison is reported above. A complete, case-level ablation of the layered safety engine was **not evaluated** because there is no fixed adjudicated case set covering known interactions, known negatives, unknown drugs, unverified pairs, and ambiguous identities. Source-level regression tests verify selected invariants, including severity preservation and unknown handling. No ablation performance values are manufactured. The status and required offline-only design are described in [`experiment_c/STATUS.md`](../research_evaluation/experiment_c/STATUS.md).

### 16.2 Patient-context ablation

The context scenario probe varied kidney and liver states for a single synthetic row; it is not a labeled ablation or performance study. No accuracy, sensitivity, or incremental benefit estimate is available.

## 17. Patient-context results

Nine synthetic kidney/liver combinations were evaluated. The classifier returned SAFE for all nine. Hepatic review was flagged for each non-normal liver state, while the renal review flag was not raised in this selected scenario. These outputs show that model advice and deterministic pathway review are separate code paths. The result does not establish whether either response is clinically correct, and no ground-truth label exists for the scenario. See [`experiment_d_scenario_results.csv`](../research_evaluation/experiment_d/experiment_d_scenario_results.csv) and [`experiment_d_patient_context.csv`](../research_evaluation/experiment_d/experiment_d_patient_context.csv).

## 18. Governance evaluation

The backend unit suite passed 25/25 tests and the integration suite passed 14/14 using a copied temporary database and temporary artifact directory. Covered paths include unauthenticated request rejection, doctor/admin review boundaries, pending submission, administrator adjudication, compatible feedback selection, minimum gate, isolated candidate creation, explicit admin deployment, history recording, and rollback. The complete result matrix distinguishes PASSED, PARTIAL, and NOT EVALUATED states in [`experiment_e_governance_test_results.csv`](../research_evaluation/experiment_e/experiment_e_governance_test_results.csv).

These are software governance checks, not an assessment of whether feedback is clinically correct or whether a candidate improves patient safety. Patient-role authorization, idempotency, all rejected/pending/ineligible permutations, evaluation failure, and explicit unauthorized deployment/rollback cases remain incompletely tested.

## 19. Closest-paper comparison with KITE-DDI

Tamir and Yuan's KITE-DDI [16] is the closest paper selected for methodological comparison. KITE-DDI uses paired SMILES and DRKG TransE embeddings, with transformer, convolutional, and knowledge-graph attention components, to predict DrugBank event types (65 classes in Dataset 1 and 100 in Dataset 2). SafeScript's research candidate uses LightGBM and 246 engineered symmetric pair features to classify three DDInter severity labels. Event types and severity classes are not interchangeable.

KITE-DDI Table 5 reports Evaluation macro-F1 0.6744 and weighted-F1 0.8883; U1 0.5118 and 0.6628; U2 0.0657 and 0.4698. SafeScript's corresponding candidate macro-F1 values are 0.6826, 0.6133, and 0.5184. These values are contextual only: KITE-DDI's Evaluation row is not established as a random pair holdout; U1/U2 data construction is not shown equivalent; label sets, datasets, sample composition, feature representation, training, and uncertainty reporting differ. They cannot support a ranking or superiority claim.

SafeScript implements additional workflow mechanisms—identity resolution, deterministic evidence, patient advisories, severity precedence, feedback governance, and prescribing integration—that KITE-DDI's standalone prediction benchmark does not measure. Their clinical benefit is also unmeasured here. See the [paper audit](../research_evaluation/closest_paper_comparison/KITE_DDI_PAPER_AUDIT.md), [comparison discussion](../research_evaluation/closest_paper_comparison/SAFE_SCRIPT_VS_KITE_DDI.md), [metrics CSV](../research_evaluation/closest_paper_comparison/comparison_metrics.csv), and [capability matrix](../research_evaluation/closest_paper_comparison/closest_paper_comparison_table.csv).

## 20. Statistical analysis

For fresh candidates, 500-resample pair-level percentile bootstrap intervals were calculated for macro-F1 and MAJOR recall. Macro-F1 95% intervals were 0.6728–0.6918 (random), 0.6048–0.6218 (one unseen), and 0.4942–0.5414 (both unseen). These intervals condition on the fixed test pairs and do not account for dependence among pairs sharing drugs. They are not drug-cluster confidence intervals.

No paired model significance tests, effect-size tests, or superiority claims were made because per-example prediction files were not retained. There was no drug-cluster bootstrap. For future work, the statistical analysis note recommends paired retained predictions, drug-cluster resampling for unseen-drug splits, and corrected comparisons where appropriate. See [`STATISTICAL_ANALYSIS.md`](../research_evaluation/experiment_f/STATISTICAL_ANALYSIS.md).

## 21. UI walkthrough with screenshots

The implemented interface is a React/Vite prescribing workflow that presents prescription outcomes and finding breakdowns, including review-required and override paths. The frontend is located in [`frontend/src/`](../frontend/src/); its primary workflow is in `App.jsx` and supporting alert/feedback/override components are under `frontend/src/components/`.

**Screenshots:** no actual application screenshots were present in the repository or supplied with this task. Therefore `papers/figures/ui/` contains no screenshots, and this package makes no visual claims about exact screen states. Captures should be made from the running application and labeled with the screen, build/version, and capture date before insertion. No illustrations or generated mockups are presented as application screenshots.

The walkthrough should capture: prescription entry; a deterministic interaction finding with evidence source; an unknown/review-required result; patient-context advisory alongside deterministic checks; feedback submission; and administrator review/deployment controls. These are suggested capture targets, not claims that a captured state was verified here.

## 22. Discussion

The measured results support a limited conclusion: a fresh LightGBM severity candidate outperformed the included fixed-budget baselines in macro-F1 on the three constructed DDInter splits. Its macro-F1 decreased as test conditions moved from random pair sharing to one and then two unseen drugs. The both-unseen MAJOR recall was 0.4526, corresponding to a 0.5474 MAJOR false-negative rate for this candidate under that split. The random split alone would overstate performance for a cold-start interpretation.

The system architecture explicitly treats evidence resolution, deterministic records, model predictions, patient context, and clinician governance as separate concerns. Tests support selected software invariants and governance paths. The available evidence does not quantify the accuracy of the complete pipeline, the rate of unsafe clearance, the value of patient-context checks, or the effect of clinician feedback. Thus, the main research value of this package is a traceable architecture and a bounded preliminary evaluation, not a clinical efficacy result.

## 23. Limitations and threats to validity

1. **No end-to-end clinical test set:** no clinician-adjudicated prescriptions, known non-interaction set, or patient outcomes are available.
2. **Positive-only DDI labels:** the three-class dataset cannot validate safe clearance or negative predictive behavior.
3. **Deployed model not re-evaluated:** it was trained on the source pairs and exact historical split details are unavailable; its manifest metrics are not reproduced results.
4. **Candidate protocol limitations:** probabilities are uncalibrated; argmax decisions differ from deployed threshold policy; hyperparameter tuning is limited; pair-level bootstrap ignores drug clustering.
5. **Transductive representation:** SVD components were constructed over the full vocabulary, exposing the feature pipeline to held-out drug identities.
6. **Synthetic context data:** synthetic labels and one fixed scenario cannot estimate clinical accuracy or generalization.
7. **Incomplete ablation and governance matrices:** case-level layered ablation and several negative lifecycle paths are not evaluated.
8. **Cross-paper comparison:** KITE-DDI uses different data, labels, features, and incompletely aligned partitions; numerical proximity is not head-to-head evidence.
9. **Runtime reproducibility:** package-version mismatch warnings exist; results should be reproduced in a pinned research environment.
10. **UI evidence:** actual screenshots were unavailable, so the walkthrough is source-based and contains no visual captures.

The consolidated blockers and audit are available in [`FINAL_AUDIT.md`](../research_evaluation/FINAL_AUDIT.md) and [`EXPERIMENT_BLOCKERS.md`](../research_evaluation/limitations/EXPERIMENT_BLOCKERS.md).

## 24. Ethical considerations

Medication safety is high stakes. This prototype must not be represented as clinically validated or used as a substitute for professional judgment on the basis of these experiments. In particular, a model prediction cannot clear an unrepresented pair, and a missing record is not a known negative. Patient-context model classes are synthetic-trained advisories, not clinically established risk categories.

The feedback workflow includes review and explicit approval controls, but the governance matrix is incomplete and passing software tests do not prove appropriate clinical adjudication. Operational deployment would require privacy and access controls, audit retention policy, monitoring, clinician oversight, robust authorization testing, and prospective evaluation. The evidence package does not disclose patient records; the reported scenario data are synthetic. Dataset and model use should retain source attribution and license obligations recorded with the source materials.

## 25. Conclusion and future work

SafeScript demonstrates an implemented architecture that combines drug identity resolution, deterministic interaction evidence, restricted severity modeling, patient-context advisories, patient-specific checks, and governed feedback. Fresh DDInter candidates and fixed-budget baselines provide preliminary component measurements, and selected software tests verify parts of the safety and lifecycle behavior. The evidence does not establish clinical effectiveness or end-to-end safety.

The next research steps are to construct clinician-adjudicated positive and negative prescription cases; measure identity resolution and each engine layer against fixed cases; evaluate context checks with clinically labeled scenarios; retain per-example outputs and use drug-clustered uncertainty; tune baselines under training-only folds; complete governance failure and authorization tests; reproduce results in a pinned environment; and capture genuine UI screenshots. Until those steps are complete, claims should remain limited to audited implementation behavior and the reported research-only candidate benchmarks.

## 26. Complete IEEE-style references

[1] Y. Deng, X. Xu, Y. Qiu, J. Xia, W. Zhang, and S. Liu, “A multimodal deep learning framework for predicting drug-drug interaction events,” *Bioinformatics*, vol. 36, no. 15, pp. 4316–4322, 2020, doi: 10.1093/bioinformatics/btaa501.

[2] Y. Chen, T. Ma, X. Yang, J. Wang, B. Song, and X. Zeng, “MUFFIN: Multi-scale feature fusion for drug-drug interaction prediction,” *Bioinformatics*, vol. 37, no. 17, pp. 2651–2658, 2021, doi: 10.1093/bioinformatics/btab169.

[3] Y. Yu, K. Huang, C. Zhang, L. M. Glass, J. Sun, and C. Xiao, “SumGNN: Multi-typed drug interaction prediction via efficient knowledge graph summarization,” *Bioinformatics*, vol. 37, no. 18, pp. 2988–2995, 2021, doi: 10.1093/bioinformatics/btab207.

[4] M. Wang, H. Wang, X. Liu, X. Ma, and B. Wang, “Drug-drug interaction predictions via knowledge graph and text embedding: Instrument validation study,” *JMIR Medical Informatics*, vol. 9, no. 6, Art. no. e28277, 2021, doi: 10.2196/28277.

[5] S. Taheri Moghadam, F. Sadoughi, F. Velayati, S. J. Ehsanzadeh, and S. Poursharif, “The effects of clinical decision support system for prescribing medication on patient outcomes and physician practice performance: A systematic review and meta-analysis,” *BMC Medical Informatics and Decision Making*, vol. 21, no. 1, Art. no. 98, 2021, doi: 10.1186/s12911-020-01376-8.

[6] B. Vasey *et al*., “Association of clinician diagnostic performance with machine learning-based decision support systems: A systematic review,” *JAMA Network Open*, vol. 4, no. 3, Art. no. e211276, 2021, doi: 10.1001/jamanetworkopen.2021.1276.

[7] T. Lyu, J. Gao, L. Tian, Z. Li, P. Zhang, and J. Zhang, “MDNN: A multimodal deep neural network for predicting drug-drug interaction events,” in *Proc. 30th Int. Joint Conf. Artificial Intelligence*, 2021, pp. 3536–3542, doi: 10.24963/ijcai.2021/487.

[8] Y. Feng and S. Zhang, “Prediction of drug-drug interaction using an attention-based graph neural network on drug molecular graphs,” *Molecules*, vol. 27, no. 9, Art. no. 3004, 2022, doi: 10.3390/molecules27093004.

[9] C. He *et al*., “Multi-type feature fusion based on graph neural network for drug-drug interaction prediction,” *BMC Bioinformatics*, vol. 23, no. 1, Art. no. 224, 2022, doi: 10.1186/s12859-022-04763-2.

[10] M. H. Al-Rabeah and A. Lakizadeh, “Prediction of drug-drug interaction events using graph neural networks based feature extraction,” *Scientific Reports*, vol. 12, Art. no. 15590, 2022, doi: 10.1038/s41598-022-19999-4.

[11] M. Ma and X. Lei, “A dual graph neural network for drug-drug interactions prediction based on molecular structure and interactions,” *PLOS Computational Biology*, vol. 19, no. 1, Art. no. e1010812, 2023, doi: 10.1371/journal.pcbi.1010812.

[12] Y. Zhang *et al*., “Emerging drug interaction prediction enabled by a flow-based graph neural network with biomedical network,” *Nature Computational Science*, vol. 3, no. 12, pp. 1023–1033, 2023, doi: 10.1038/s43588-023-00558-4.

[13] J. Feng, Y. Liang, and T. Yu, “MM-GANN-DDI: Multimodal graph-agnostic neural networks for predicting drug-drug interaction events,” *Computers in Biology and Medicine*, vol. 166, Art. no. 107492, 2023, doi: 10.1016/j.compbiomed.2023.107492.

[14] H. Yu, K. Li, W. Dong, S. Song, C. Gao, and J. Shi, “Attention-based cross domain graph neural network for prediction of drug-drug interactions,” *Briefings in Bioinformatics*, vol. 24, no. 4, pp. 1–9, 2023, doi: 10.1093/bib/bbad155.

[15] Y. Zhao, J. Yin, L. Zhang, Y. Zhang, and X. Chen, “Drug-drug interaction prediction: Databases, web servers and computational models,” *Briefings in Bioinformatics*, vol. 25, no. 1, Art. no. bbad445, 2024, doi: 10.1093/bib/bbad445.

[16] A. Tamir and J.-S. Yuan, “KITE-DDI: A knowledge graph integrated transformer model for accurately predicting drug-drug interaction events from drug SMILES and biomedical knowledge graph,” *IEEE Access*, vol. 13, pp. 40028–40044, 2025, doi: 10.1109/ACCESS.2025.3547594.

[17] C. Levivien *et al*., “Assessment of a hybrid decision support system using machine learning with artificial intelligence to safely rule out prescriptions from medication review in daily practice,” *International Journal of Clinical Pharmacy*, vol. 44, no. 2, pp. 459–465, 2022, doi: 10.1007/s11096-021-01366-4.

[18] Z. Barut and T. T. Bilgin, “Accelerating pharmaceutical innovation through AI: A systematic review of machine learning and deep learning technologies for drug-drug interaction prediction,” *IEEE Access*, vol. 14, pp. 36102–36125, 2026, doi: 10.1109/ACCESS.2026.3670441.

## 27. Supporting records

The source evaluation package, numerical tables, scripts, checksums, paper audit, and experiment-status files remain in [`research_evaluation/`](../research_evaluation/README.md). Folder navigation is summarized in [`papers/README.md`](README.md). Bibliographic machine-readable entries are in [`references.bib`](references.bib).
