"""Isolated DDI benchmark candidates; never loads or overwrites deployed model weights."""
import csv, glob, hashlib, json, os, random, sys, time
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import bootstrap
from sklearn.ensemble import RandomForestClassifier
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, classification_report,
                             confusion_matrix, f1_score, precision_score, recall_score,
                             roc_auc_score, average_precision_score, brier_score_loss)
from sklearn.preprocessing import label_binarize, StandardScaler
from sklearn.pipeline import make_pipeline
import lightgbm as lgb

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parents[1]
ART = ROOT / "ai_service/ddi_model/ddi-20261208-ed1d56da32967755"
CLASSES = ["Minor", "Moderate", "Major"]
SEED = 20261211


def write_csv(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    if rows:
        with path.open("w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader(); w.writerows(rows)


def main():
    random.seed(SEED); np.random.seed(SEED)
    raw = pd.concat([pd.read_csv(p) for p in sorted(glob.glob(str(ROOT / "Dataset/ddinter_downloads_code_*.csv")))], ignore_index=True)
    data_files = sorted(glob.glob(str(ROOT / "Dataset/ddinter_downloads_code_*.csv")))
    table = pd.read_csv(ART / "drug_table.csv")
    vocab = set(table.key.str.lower())
    raw = raw[raw.Level.isin(CLASSES)].copy()
    raw["a"] = raw.Drug_A.str.strip().str.lower()
    raw["b"] = raw.Drug_B.str.strip().str.lower()
    raw = raw[raw.a.isin(vocab) & raw.b.isin(vocab)].copy()
    raw["pair"] = raw.apply(lambda r: "|".join(sorted((r.a, r.b))), axis=1)
    conflicts = raw.groupby("pair").Level.nunique()
    if (conflicts > 1).any():
        raise ValueError("Conflicting severity labels for unordered pairs")
    data = raw.drop_duplicates("pair").reset_index(drop=True)
    if len(data) != 90350:
        raise ValueError(f"Expected 90350 unique known-severity pairs from matching bundle; found {len(data)}")
    z = np.load(ART / "drug_features.npz")
    key_to_i = {str(k): i for i, k in enumerate(z["keys"].tolist())}
    sys.path.insert(0, str(ART))
    from ddi_features import sym_pair_features
    idx_a = data.a.map(key_to_i).to_numpy(); idx_b = data.b.map(key_to_i).to_numpy()
    X = sym_pair_features(z["D"][idx_a], z["D"][idx_b])
    y = data.Level.to_numpy()
    names = np.array(["|".join((a, b)) for a, b in zip(data.a, data.b)])
    drugs = np.array([a + "\0" + b for a, b in zip(data.a, data.b)])
    all_drugs = np.array(sorted(set(data.a) | set(data.b)))
    rng = np.random.default_rng(SEED)
    held = set(rng.choice(all_drugs, size=int(round(len(all_drugs)*0.2)), replace=False))
    has_held_a = np.array([a in held for a in data.a]); has_held_b = np.array([b in held for b in data.b])
    split_masks = {
        "random_pair_80_20": (None, None),
        "one_unseen_drug_20pct_holdout": (~has_held_a & ~has_held_b, has_held_a ^ has_held_b),
        "both_unseen_drugs_20pct_holdout": (~has_held_a & ~has_held_b, has_held_a & has_held_b),
    }
    # Random pair split uses deterministic stratified permutation.
    from sklearn.model_selection import train_test_split
    random_train, random_test = train_test_split(np.arange(len(y)), test_size=.2, random_state=SEED, stratify=y)
    split_indices = {"random_pair_80_20": (random_train, random_test)}
    for label in list(split_masks)[1:]:
        tr_mask, te_mask = split_masks[label]
        tr_idx = np.flatnonzero(tr_mask)
        te_idx = np.flatnonzero(te_mask)
        if label.startswith("one_"):
            observed = set(np.concatenate((data.a.iloc[tr_idx].to_numpy(), data.b.iloc[tr_idx].to_numpy())))
            # A nominally seen drug with no edge in the training partition is unseen in practice.
            te_idx = np.array([i for i in te_idx if sum(d not in observed for d in (data.a.iloc[i], data.b.iloc[i])) == 1])
        split_indices[label] = (tr_idx, te_idx)
    split_inventory, metric_rows, report_rows, cm_rows, calibration_rows, generalization_rows, predictions_by_split = [], [], [], [], [], [], {}
    model_factories = {
        "MajorityClass": lambda: DummyClassifier(strategy="most_frequent"),
        "StratifiedDummy": lambda: DummyClassifier(strategy="stratified", random_state=SEED),
        "LogisticRegression": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced", solver="lbfgs", random_state=SEED)),
        "RandomForest": lambda: RandomForestClassifier(n_estimators=100, min_samples_leaf=2, class_weight="balanced_subsample", n_jobs=-1, random_state=SEED),
        "LightGBM_research_candidate": lambda: lgb.LGBMClassifier(n_estimators=300, learning_rate=.05, num_leaves=31, objective="multiclass", class_weight="balanced", verbosity=-1, n_jobs=-1, random_state=SEED),
    }
    for split_name, (tr, te) in split_indices.items():
        if len(tr) == 0 or len(te) == 0:
            raise ValueError(f"Empty split: {split_name}")
        train_pairs = set(names[tr]); test_pairs = set(names[te]); overlap = train_pairs & test_pairs
        if overlap: raise ValueError(f"Pair leakage in {split_name}: {len(overlap)}")
        if split_name != "random_pair_80_20":
            train_drugs = set(np.concatenate((data.a.iloc[tr].to_numpy(), data.b.iloc[tr].to_numpy())))
            test_drugs = set(np.concatenate((data.a.iloc[te].to_numpy(), data.b.iloc[te].to_numpy())))
            expected_overlap = "one" if split_name.startswith("one_") else "zero"
            unseen_counts = [sum(d not in train_drugs for d in (data.a.iloc[i], data.b.iloc[i])) for i in te]
            if expected_overlap == "one" and any(v != 1 for v in unseen_counts): raise ValueError("one-unseen split invalid")
            if expected_overlap == "zero" and any(v != 2 for v in unseen_counts): raise ValueError("both-unseen split invalid")
        else:
            train_drugs = set(np.concatenate((data.a.iloc[tr].to_numpy(), data.b.iloc[tr].to_numpy())))
            test_drugs = set(np.concatenate((data.a.iloc[te].to_numpy(), data.b.iloc[te].to_numpy())))
        split_inventory.append({"split":split_name,"seed":SEED,"train_pairs":len(tr),"test_pairs":len(te),"unordered_pair_overlap":len(overlap),"train_drugs":len(train_drugs),"test_drugs":len(test_drugs),"drug_overlap":len(train_drugs & test_drugs),"class_distribution_train":json.dumps(pd.Series(y[tr]).value_counts().reindex(CLASSES, fill_value=0).to_dict()),"class_distribution_test":json.dumps(pd.Series(y[te]).value_counts().reindex(CLASSES, fill_value=0).to_dict()),"heldout_drug_count":len(held) if split_name != "random_pair_80_20" else "NA","excluded_cross_boundary_pairs":int(sum(has_held_a ^ has_held_b)) if split_name == "both_unseen_drugs_20pct_holdout" else 0})
        predictions_by_split[split_name] = {}
        for model_name, factory in model_factories.items():
            model = factory(); t0 = time.perf_counter(); model.fit(X[tr], y[tr]); train_s = time.perf_counter()-t0
            # latency measured in bounded batches, including model predict_proba only
            sample_n = min(2000, len(te)); sample = X[te[:sample_n]]
            lat = []
            for _ in range(5):
                t0 = time.perf_counter(); model.predict_proba(sample); lat.append((time.perf_counter()-t0)*1000/sample_n)
            t0 = time.perf_counter(); probs = model.predict_proba(X[te]); inference_s = time.perf_counter()-t0
            classes = list(model.classes_); aligned = np.zeros((len(te), len(CLASSES)))
            for j, c in enumerate(classes): aligned[:, CLASSES.index(c)] = probs[:, j]
            pred = np.array(CLASSES)[np.argmax(aligned, axis=1)]; true = y[te]
            report = classification_report(true, pred, labels=CLASSES, output_dict=True, zero_division=0)
            onehot = label_binarize(true, classes=CLASSES)
            try: auc = roc_auc_score(onehot, aligned, average="macro", multi_class="ovr")
            except ValueError: auc = float("nan")
            pr = [average_precision_score(onehot[:, j], aligned[:, j]) for j in range(len(CLASSES))]
            bs = float(np.mean(np.sum((aligned-onehot)**2, axis=1)))
            maj = true == "Major"; maj_pred = pred == "Major"
            # Fixed 95% percentile bootstrap on held-out pairs, descriptive; pairs are not independent by drug.
            b_rng = np.random.default_rng(SEED)
            boot = []
            major_recall_boot = []
            for _ in range(500):
                ii = b_rng.integers(0, len(te), len(te))
                boot.append(f1_score(true[ii], pred[ii], labels=CLASSES, average="macro", zero_division=0))
                major_recall_boot.append(recall_score(true[ii], pred[ii], labels=["Major"], average="macro", zero_division=0))
            ci_lo, ci_hi = np.quantile(boot, [.025,.975])
            major_ci_lo, major_ci_hi = np.quantile(major_recall_boot, [.025,.975])
            eces=[]
            for j,c in enumerate(CLASSES):
                ece=0.0
                for lo in np.linspace(0,1,11)[:-1]:
                    hi=lo+.1
                    mask=(aligned[:,j]>=lo)&((aligned[:,j]<hi) if hi<1 else (aligned[:,j]<=hi))
                    if mask.any(): ece += mask.mean()*abs(aligned[mask,j].mean()-onehot[mask,j].mean())
                eces.append(ece)
            core = model[-1] if hasattr(model, "steps") else model
            complexity = f"{core.n_estimators} trees" if hasattr(core, "n_estimators") else (f"{core.coef_.shape[0]}x{core.coef_.shape[1]} coefficients" if hasattr(core, "coef_") else "constant or empirical class prior")
            metric_rows.append({"split":split_name,"model":model_name,"n_train":len(tr),"n_test":len(te),"accuracy":accuracy_score(true,pred),"balanced_accuracy":balanced_accuracy_score(true,pred),"macro_precision":precision_score(true,pred,labels=CLASSES,average="macro",zero_division=0),"macro_recall":recall_score(true,pred,labels=CLASSES,average="macro",zero_division=0),"macro_f1":f1_score(true,pred,labels=CLASSES,average="macro",zero_division=0),"macro_f1_ci95_low":ci_lo,"macro_f1_ci95_high":ci_hi,"weighted_f1":f1_score(true,pred,labels=CLASSES,average="weighted",zero_division=0),"major_precision":report["Major"]["precision"],"major_recall":report["Major"]["recall"],"major_recall_ci95_low":major_ci_lo,"major_recall_ci95_high":major_ci_hi,"major_fnr":1-report["Major"]["recall"],"major_specificity":float(np.sum((~maj)&(~maj_pred))/np.sum(~maj)),"macro_ovr_roc_auc":auc,"macro_ovr_pr_auc":float(np.mean(pr)),"multiclass_brier":bs,"mean_class_ece_10bin":float(np.mean(eces)),"probability_calibration":"uncalibrated estimator probabilities; 10-bin ECE descriptive","train_seconds":train_s,"inference_all_seconds":inference_s,"inference_ms_per_pair_median":float(np.median(lat)),"n_features":X.shape[1],"complexity":complexity})
            for c in CLASSES:
                report_rows.append({"split":split_name,"model":model_name,"class":c,"precision":report[c]["precision"],"recall":report[c]["recall"],"f1":report[c]["f1-score"],"support":report[c]["support"]})
            cm=confusion_matrix(true,pred,labels=CLASSES)
            for i,tc in enumerate(CLASSES):
                for j,pc in enumerate(CLASSES): cm_rows.append({"split":split_name,"model":model_name,"true_label":tc,"predicted_label":pc,"count":int(cm[i,j])})
            for j,c in enumerate(CLASSES):
                calibration_rows.append({"split":split_name,"model":model_name,"class":c,"bin":"ALL","n":len(te),"mean_predicted_probability":"","observed_fraction":"","ece_10bin":eces[j],"brier_binary":brier_score_loss(onehot[:,j],aligned[:,j]),"average_precision":pr[j],"roc_auc_ovr":roc_auc_score(onehot[:,j],aligned[:,j]) if len(np.unique(onehot[:,j]))==2 else "NA"})
                for bi, lo in enumerate(np.linspace(0,1,11)[:-1]):
                    hi=lo+.1; mask=(aligned[:,j]>=lo)&((aligned[:,j]<hi) if hi<1 else (aligned[:,j]<=hi))
                    calibration_rows.append({"split":split_name,"model":model_name,"class":c,"bin":f"[{lo:.1f},{hi:.1f}{']' if hi==1 else ')'}","n":int(mask.sum()),"mean_predicted_probability":float(aligned[mask,j].mean()) if mask.any() else "","observed_fraction":float(onehot[mask,j].mean()) if mask.any() else "","ece_10bin":"","brier_binary":"","average_precision":"","roc_auc_ovr":""})
            predictions_by_split[split_name][model_name] = {"pred":pred,"probs":aligned,"true":true,"indices":te}
    write_csv(OUT/"experiment_a/experiment_a_split_inventory.csv",split_inventory)
    write_csv(OUT/"experiment_a/experiment_a_metrics.csv",metric_rows)
    write_csv(OUT/"experiment_a/experiment_a_classification_report.csv",report_rows)
    write_csv(OUT/"experiment_a/experiment_a_confusion_matrix.csv",cm_rows)
    write_csv(OUT/"experiment_a/experiment_a_calibration.csv",calibration_rows)
    write_csv(OUT/"experiment_b/experiment_b_baseline_comparison.csv",metric_rows)
    info={"seed":SEED,"unique_pairs":len(data),"class_counts":data.Level.value_counts().to_dict(),"n_drugs":len(all_drugs),"source_files":[{"path":Path(p).relative_to(ROOT).as_posix(),"sha256":hashlib.sha256(Path(p).read_bytes()).hexdigest()} for p in data_files],"label_conflicts":int((conflicts>1).sum()),"reverse_duplicates_removed":int(len(raw)-len(raw.drop_duplicates("pair"))),"candidate_note":"Fresh research-only models fitted on disjoint train splits. Deployed bundle is excluded because manifest indicates training on these same 90,350 labeled pairs; it cannot be scored on them without leakage."}
    (OUT/"experiment_a/dataset_audit.json").write_text(json.dumps(info,indent=2)+"\n")
    print(json.dumps({"dataset":info,"metrics":metric_rows},indent=2))

if __name__ == "__main__": main()
