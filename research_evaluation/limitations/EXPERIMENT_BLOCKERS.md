# Experiment blockers

| Experiment | Missing evidence | Consequence |
|---|---|---|
| A deployed DDI model reproduction | Exact historical split membership and training recipe; active bundle trained on every available pair | Cannot estimate deployed model performance without leakage; fresh research candidates evaluated separately |
| B final baseline comparison | Nested CV/hyperparameter budgets and independent external cohort | Fixed-budget candidate comparison is available but not a final tuned benchmark |
| C layered ablation | Fixed independently adjudicated case set, especially valid non-interaction and unknown strata | Only existing software invariants can be asserted |
| D patient context | Independent clinician-adjudicated examples and outcome definitions | Synthetic consistency only, no clinical accuracy |
| E full governance | Test-only database harness and isolated service integration setup | Source review/unit tests only; no persistence/API/lifecycle end-to-end results |
| F statistical analysis | Paired held-out observations | No significance testing |
| Publication figures | Matplotlib missing | No figures rendered; candidate metrics are available as CSV |

The minimum data required for paper-level evaluation are (1) versioned DDInter rows and license/provenance, (2) exact existing split definitions and IDs or a documented reconstruction, (3) independent patient-context adjudication, and (4) a fixed end-to-end case set adjudicated by qualified clinicians. Do not substitute generated synthetic labels for any of these.
