"""Technical behavior probe on synthetic model inputs only; no clinical scoring."""
import csv, json
from pathlib import Path
import joblib, pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parents[1]
FEATURES = ["Age", "Kidney", "Liver", "Admitted", "DrugA_Class", "Pathway_A", "Dose_A", "DrugB_Class", "Pathway_B", "Dose_B"]

def main():
    data = pd.read_csv(ROOT / "ai_service/medical_training_data.csv")
    model = joblib.load(ROOT / "ai_service/ai_brain.pkl")
    # Select one existing synthetic example, then vary only organ-context fields.
    base = data.iloc[0][FEATURES].to_dict()
    rows=[]
    for kidney in ["NORMAL", "LOW", "FAILURE"]:
        for liver in ["NORMAL", "FATTY", "CIRRHOSIS"]:
            row = dict(base); row["Kidney"] = kidney; row["Liver"] = liver
            frame = pd.DataFrame([row], columns=FEATURES)
            pred = str(model.predict(frame)[0]); probs = model.predict_proba(frame)[0]
            pathways = f"{row['Pathway_A']} {row['Pathway_B']}".lower()
            renal_review = kidney != "NORMAL" and ("renal" in pathways or "kidney" in pathways)
            hepatic_review = liver != "NORMAL" and ("liver" in pathways or "hepatic" in pathways)
            rows.append({"scenario_id":f"synthetic_base0_kidney_{kidney}_liver_{liver}","synthetic_inputs":json.dumps(row,sort_keys=True),"model_prediction":pred,"model_probabilities":json.dumps({str(c):float(v) for c,v in zip(model.classes_,probs)},sort_keys=True),"deterministic_renal_review_flag":renal_review,"deterministic_hepatic_review_flag":hepatic_review,"ground_truth":"NOT_AVAILABLE","interpretation":"Technical model behavior only; no clinical correctness or direction is asserted."})
    target=OUT/"experiment_d/experiment_d_scenario_results.csv"
    with target.open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    print(json.dumps({"synthetic_rows":len(rows),"source_dataset_rows":len(data),"model":"ai_brain.pkl (read only)","output":str(target)}))

if __name__ == "__main__": main()
