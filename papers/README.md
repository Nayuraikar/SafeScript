# SafeScript publication documentation

This folder is the publication-facing entry point for the SafeScript research record. It is a Markdown and data package, not a manuscript export. No PDF, DOCX, or LaTeX manuscript is included.

## Start here

- [Comprehensive research document](SafeScript_IEEE_Access_Research_Documentation.md) — the project story, methods, results, limitations, and complete IEEE-style reference list.
- [Architecture figure](figures/safescript_architecture.svg) — editable vector overview of the implemented decision flow.
- [References in BibTeX](references.bib) — bibliographic records also cited by the main document.

## Folder map

| Path | Contents |
|---|---|
| `figures/` | Source-linked SVG figures. The architecture diagram is an explanatory rendering of audited source paths, not a performance result. |
| `figures/ui/` | Reserved for genuine screenshots captured from the running application. No screenshot was present in the repository or supplied for this package, so no image is placed here. The UI walkthrough records this limitation. |
| `references.bib` | BibTeX copy of the verified reference seed set. |
| `SafeScript_IEEE_Access_Research_Documentation.md` | Main comprehensive research document. |

## Detailed evidence already in the repository

The package links to the existing evaluation workspace rather than copying large data tables or repeating experiment reports:

- [Evaluation overview and claims boundary](../research_evaluation/IEEE_ACCESS_EVALUATION_REPORT.md)
- [Final audit and pending work](../research_evaluation/FINAL_AUDIT.md)
- [Implementation audit](../research_evaluation/IMPLEMENTATION_AUDIT.md)
- [Literature review records (CSV)](../research_evaluation/literature_review.csv) and [literature discussion](../research_evaluation/literature_comparison.md)
- [Experiment A metrics, class reports, split inventory, calibration, and confusion matrices](../research_evaluation/experiment_a/)
- [Experiment B baseline comparison (CSV)](../research_evaluation/experiment_b/experiment_b_baseline_comparison.csv)
- [Experiment C ablation status and source-level checks](../research_evaluation/experiment_c/)
- [Experiment D synthetic patient-context scenarios (CSV)](../research_evaluation/experiment_d/)
- [Experiment E governance and authorization matrices (CSV)](../research_evaluation/experiment_e/)
- [Statistical analysis](../research_evaluation/experiment_f/STATISTICAL_ANALYSIS.md)
- [KITE-DDI comparison, paper audit, limits, and data tables](../research_evaluation/closest_paper_comparison/)
- [Experiment blockers and unavailable evidence](../research_evaluation/limitations/EXPERIMENT_BLOCKERS.md)

## Evidence and integrity notes

All result files remain in their original locations. The main document identifies when a value is a historical artifact-manifest value, a fresh research candidate measurement, a software test, a synthetic scenario, or an unavailable result. It does not treat these evidence types as interchangeable. No production database or deployed model artifact was changed to assemble this package. No manuscript export was generated, and no commit or push was made.
