"""Materialize aggregate tables from completed experiment CSV outputs."""
import csv
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]

def read_csv(path):
    with path.open(newline="") as f: return list(csv.DictReader(f))

def write_csv(path, rows):
    with path.open("w", newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)

def main():
    rows=read_csv(HERE/"experiment_a/experiment_a_metrics.csv")
    general=[{"split":r["split"],"model":r["model"],"n_train":r["n_train"],"n_test":r["n_test"],"macro_f1":r["macro_f1"],"macro_f1_ci95_low":r["macro_f1_ci95_low"],"macro_f1_ci95_high":r["macro_f1_ci95_high"],"major_recall":r["major_recall"],"major_recall_ci95_low":r["major_recall_ci95_low"],"major_recall_ci95_high":r["major_recall_ci95_high"],"major_fnr":r["major_fnr"],"accuracy":r["accuracy"],"balanced_accuracy":r["balanced_accuracy"],"notes":"Fresh research candidate; pair bootstrap intervals do not model drug clustering"} for r in rows if r["split"]!="random_pair_80_20"]
    write_csv(HERE/"experiment_a/experiment_a_generalisation.csv",general)
    # B uses the exact same paired split results as A's research candidates and baselines.
    write_csv(HERE/"experiment_b/experiment_b_baseline_comparison.csv",rows)
    print(f"Wrote {len(general)} generalisation rows and {len(rows)} baseline rows")

if __name__=="__main__":main()
