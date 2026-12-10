"""Train an isolated patient-context candidate from approved, compatible rows.

This never writes ai_brain.pkl or the DDInter bundle. Metrics are research
checks on a held-out split of the synthetic base data, not clinical validation.
"""
import json
import os
import sys

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

HERE = os.path.dirname(os.path.abspath(__file__))
ARTIFACT_ROOT = os.path.realpath(os.environ.get("SAFESCRIPT_AI_ARTIFACT_DIR", HERE))
FEATURES = ["Age", "Kidney", "Liver", "Admitted", "DrugA_Class", "Pathway_A", "Dose_A", "DrugB_Class", "Pathway_B", "Dose_B"]
LABELS = ["SAFE", "MODERATE_RISK", "MAJOR_RISK"]
CATEGORICAL = ["Kidney", "Liver", "Admitted", "DrugA_Class", "Pathway_A", "Dose_A", "DrugB_Class", "Pathway_B", "Dose_B"]


def score(model, x, y):
    predictions = model.predict(x)
    probabilities = model.predict_proba(x)
    classes = list(model.classes_)
    one_hot = np.column_stack([(y.to_numpy() == label).astype(float) for label in classes])
    return {
        "macroF1": float(f1_score(y, predictions, average="macro", zero_division=0)),
        "accuracy": float(accuracy_score(y, predictions)),
        "perClass": classification_report(y, predictions, output_dict=True, zero_division=0),
        "confusionMatrix": {"labels": classes, "values": confusion_matrix(y, predictions, labels=classes).tolist()},
        "majorRiskRecall": float(classification_report(y, predictions, output_dict=True, zero_division=0).get("MAJOR_RISK", {}).get("recall", 0.0)),
        "multiclassBrier": float(np.mean(np.sum((probabilities - one_hot) ** 2, axis=1))),
    }


def main():
    if len(sys.argv) not in (3, 4):
        raise SystemExit("usage: train_candidate.py <approved_rows.json> <candidate_output.pkl> [baseline_model.pkl]")
    rows_path, output_path = sys.argv[1:3]
    baseline_path = os.path.realpath(sys.argv[3] if len(sys.argv) == 4 else os.path.join(HERE, "ai_brain.pkl"))
    if os.path.commonpath([ARTIFACT_ROOT, baseline_path]) != ARTIFACT_ROOT or not baseline_path.endswith(".pkl"):
        raise ValueError("Baseline must be a pickle inside the configured AI artifact directory")
    base = pd.read_csv(os.path.join(HERE, "medical_training_data.csv"))
    base["Age"] = pd.to_numeric(base["Age"], errors="raise")
    train_base, holdout = train_test_split(base, test_size=0.2, random_state=42, stratify=base["Risk_Label"])
    with open(rows_path, "r", encoding="utf-8") as handle:
        rows = json.load(handle)
    approved = pd.DataFrame(rows)
    if len(approved) < 2:
        raise ValueError("At least two approved compatible feedback rows are required")
    if any(column not in approved.columns for column in FEATURES + ["Risk_Label"]):
        raise ValueError("Approved feedback is missing required model features")
    if not set(approved["Risk_Label"]).issubset(LABELS):
        raise ValueError("Feedback labels are incompatible with patient-context model")
    approved = approved[FEATURES + ["Risk_Label"]].copy()
    approved["Age"] = pd.to_numeric(approved["Age"], errors="raise")
    if not np.isfinite(approved["Age"].to_numpy()).all() or (approved["Age"] < 0).any() or (approved["Age"] > 125).any():
        raise ValueError("Feedback contains invalid age feature values")
    if approved[FEATURES].isnull().any().any():
        raise ValueError("Feedback contains missing model features")
    training = pd.concat([train_base, approved], ignore_index=True)
    x_train, y_train = training[FEATURES], training["Risk_Label"]
    x_holdout, y_holdout = holdout[FEATURES], holdout["Risk_Label"]
    preprocessor = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL)], remainder="passthrough")
    candidate = Pipeline([("preprocessor", preprocessor), ("classifier", RandomForestClassifier(n_estimators=200, random_state=42, class_weight="balanced_subsample"))])
    candidate.fit(x_train, y_train)
    baseline = joblib.load(baseline_path)
    baseline_metrics = score(baseline, x_holdout, y_holdout)
    candidate_metrics = score(candidate, x_holdout, y_holdout)
    candidate_metrics["gatePassed"] = bool(
        candidate_metrics["macroF1"] >= baseline_metrics["macroF1"] - 0.02
        and candidate_metrics["majorRiskRecall"] >= baseline_metrics["majorRiskRecall"]
    )
    candidate_metrics["gatePolicy"] = "macroF1 no worse than baseline by >0.02 and MAJOR_RISK recall not lower"
    candidate_metrics["evaluation"] = "stratified 20% holdout of synthetic base dataset; no drug IDs available for drug-generalisation split; not clinical validation"
    candidate_metrics["baseline"] = baseline_metrics
    candidate_metrics["baselineArtifact"] = os.path.relpath(baseline_path, HERE)
    candidate_metrics["trainingSize"] = int(len(training))
    candidate_metrics["approvedFeedbackCount"] = int(len(approved))
    if os.path.exists(output_path):
        raise FileExistsError("Candidate output already exists; refusing to overwrite an artifact")
    output_path = os.path.realpath(output_path)
    if os.path.commonpath([ARTIFACT_ROOT, output_path]) != ARTIFACT_ROOT or not output_path.endswith(".pkl"):
        raise ValueError("Candidate output must be a pickle inside the configured AI artifact directory")
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)
    joblib.dump(candidate, output_path)
    print(json.dumps(candidate_metrics, separators=(",", ":")))


if __name__ == "__main__":
    main()
