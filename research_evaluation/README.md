# SafeScript research evaluation workspace

This is an isolated research package. It does not change production model artifacts, the application database, or the deployed safety rules. The repository currently contains user changes to both frontend files and SQLite files; those files are intentionally outside this workspace and have not been used as experimental storage.

## Status

The implementation audit and artifact verification are complete. Eight raw DDInter exports reconcile to the bundle's 90,350 unique labeled pairs. The active model's historical split definitions and original training recipe are absent, and it was trained on those rows, so it cannot be validly evaluated on a new split of the same records. An isolated runner fits fresh research candidate models on documented, leakage-checked splits; these results do not evaluate the active model. The patient-context dataset is generated synthetic data, without clinical adjudication. The available feedback CSV is historical/unstructured and has no approved governance status; it is ineligible for model training.

Experiments C and E can be extended with isolated fixtures. Results from synthetic or contract fixtures are software verification only, not clinical performance evidence. Experiments requiring ground-truth clinical cases are marked pending.

## Running

From repository root:

```sh
ai_service/venv/bin/python research_evaluation/run_all.py --inventory
cd ai_service && ./venv/bin/python -m unittest discover -s tests -v
cd research_evaluation && ../ai_service/venv/bin/python scripts/benchmark_ddi_research_models.py
cd research_evaluation && ../ai_service/venv/bin/python scripts/patient_context_synthetic_scenarios.py
```

`run_all.py` performs a read-only artifact inventory and records environment and file hashes. It does not modify databases or models. The candidate benchmark trains only fresh research candidates in memory on disjoint splits; it never evaluates or writes the deployed DDI booster. The patient-context probe loads the active model read-only and writes only nine synthetic scenario outputs. Run DDI tests only through the project virtual environment. The DDI tests load the service module and perform inference; one test copies a model into a temporary directory and exercises a test-only reload pointer.

The package intentionally does not install dependencies. `matplotlib` is missing from the project virtual environment; the smallest safe path is a separate research virtualenv with a pinned lock file. Clinician-adjudicated end-to-end cases remain unavailable.

## Provenance and safety

- DDI bundle metadata and SHA-256 values are recorded in `manifests/artifact_inventory.json`.
- Patient context base data comes from `ai_service/medical_training_data.csv`; source code in `ai_service/generate_data.py` generates synthetic rows.
- No patient identifiers are exported.
- Do not point this framework at `backend/prisma/dev.db` or `backend/prisma/prisma/dev.db` for experiments. Use disposable copies under this workspace or temporary directories.
- Never use `UNKNOWN`, `UNVERIFIED`, or missing lookup records as SAFE labels.
- Never use the DDI model as a no-interaction detector.
- Do not deploy research candidates.

See `IMPLEMENTATION_AUDIT.md`, `IEEE_ACCESS_EVALUATION_REPORT.md`, and `FINAL_AUDIT.md` for current conclusions and blockers.
