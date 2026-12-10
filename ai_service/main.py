import os
import sys

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, constr

app = FastAPI(title="SafeScript AI Service")

HERE = os.path.dirname(os.path.abspath(__file__))
DDI_MODEL_DIR = os.path.join(HERE, "ddi_model", "ddi-20261208-ed1d56da32967755")

# DDInter/model vocabulary uses canonical ingredient names. The application
# catalogue still contains a few common synonyms; normalise them here so a
# direct API caller cannot accidentally turn a known pair into UNKNOWN.
DDI_ALIASES = {
    "aspirin": "acetylsalicylic acid",
    "paracetamol": "acetaminophen",
    "insulin": "insulin glargine",
}


def normalize_ddi_name(name):
    n = str(name or "").strip().lower()
    return DDI_ALIASES.get(n, n)


# ---------------------------------------------------------------------------
# 1. Load the existing patient-context model (Layer D, synthetic/advisory)
# ---------------------------------------------------------------------------
print("⏳ Loading context AI brain...")
context_model = None
if os.path.exists(os.path.join(HERE, "ai_brain.pkl")):
    try:
        context_model = joblib.load(os.path.join(HERE, "ai_brain.pkl"))
        print("✅ Context AI brain loaded")
    except Exception as e:
        print(f"❌ ERROR loading context AI brain: {e}")
else:
    print("❌ ai_brain.pkl not found (context AI disabled)")


# ---------------------------------------------------------------------------
# 2. Load the verified LightGBM DDI model bundle (Layer C)
# ---------------------------------------------------------------------------
print("⏳ Loading DDI LightGBM bundle...")
ddi_model = None
ddi_load_error = None
if os.path.isdir(DDI_MODEL_DIR):
    try:
        # ddi_service.py imports ddi_features as a top-level module.
        if DDI_MODEL_DIR not in sys.path:
            sys.path.insert(0, DDI_MODEL_DIR)
        from ddi_service import DDIModel  # noqa: E402

        ddi_model = DDIModel(DDI_MODEL_DIR)
        print(
            f"✅ DDI model loaded: {ddi_model.version} "
            f"({len(ddi_model.idx)} drugs, threshold={ddi_model.thr})"
        )
    except Exception as e:  # hash mismatch, missing lightgbm, etc.
        ddi_load_error = f"{type(e).__name__}: {e}"
        print(f"❌ ERROR loading DDI model: {ddi_load_error}")
else:
    ddi_load_error = f"model directory not found: {DDI_MODEL_DIR}"
    print(f"❌ {ddi_load_error}")


# ---------------------------------------------------------------------------
# 3. Request models
# ---------------------------------------------------------------------------
class PrescriptionCheck(BaseModel):
    age: int
    kidney: str  # "NORMAL", "LOW", "FAILURE"
    liver: str   # "NORMAL", "FATTY", "CIRRHOSIS"
    admitted: str  # "Admitted", "Outpatient"

    drugA_class: str
    pathwayA: str
    doseA: str  # "LOW", "MEDIUM", "HIGH"

    drugB_class: str
    pathwayB: str
    doseB: str  # "LOW", "MEDIUM", "HIGH"


class DDIPair(BaseModel):
    drug_a: constr(strip_whitespace=True, min_length=1, max_length=200)
    drug_b: constr(strip_whitespace=True, min_length=1, max_length=200)


class DDIBatchRequest(BaseModel):
    pairs: list[DDIPair]


# ---------------------------------------------------------------------------
# 4. Context AI endpoint (unchanged contract, additive Layer D)
# ---------------------------------------------------------------------------
@app.post("/predict")
def predict_risk(data: PrescriptionCheck):
    if context_model is None:
        return {"prediction": "UNKNOWN", "confidence": 0, "reason": "Context AI brain not loaded"}

    try:
        input_data = {
            "Age": [data.age],
            "Kidney": [data.kidney],
            "Liver": [data.liver],
            "Admitted": [data.admitted],
            "DrugA_Class": [data.drugA_class],
            "Pathway_A": [data.pathwayA],
            "Dose_A": [data.doseA],
            "DrugB_Class": [data.drugB_class],
            "Pathway_B": [data.pathwayB],
            "Dose_B": [data.doseB],
        }
        features = pd.DataFrame(input_data)
        prediction_label = context_model.predict(features)[0]
        probs = context_model.predict_proba(features)[0]
        confidence = round(max(probs) * 100, 1)
        return {
            "prediction": str(prediction_label),
            "confidence": confidence,
            "reason": (
                f"Synthetic context model analyzed {data.doseA} dose "
                f"{data.drugA_class} and {data.doseB} dose {data.drugB_class}. "
                "Advisory only; not a validated clinical model."
            ),
            "advisory": True,
        }
    except Exception as e:
        print(f"❌ Context AI error: {e}")
        return {"prediction": "UNKNOWN", "confidence": 0, "reason": f"Error: {e}", "advisory": True}


# ---------------------------------------------------------------------------
# 5. DDI endpoints (Layer C). Never return SAFE for an unseen pair.
# ---------------------------------------------------------------------------
def _ddi_predict_one(drug_a, drug_b):
    if ddi_model is None:
        return {
            "prediction": "UNKNOWN",
            "reason": f"DDI model unavailable ({ddi_load_error})",
            "model_version": None,
            "advisory": False,
        }
    try:
        result = ddi_model.predict(normalize_ddi_name(drug_a), normalize_ddi_name(drug_b))
        result["advisory"] = False
        return result
    except Exception as e:
        print(f"❌ DDI inference error for {drug_a}+{drug_b}: {e}")
        return {
            "prediction": "UNKNOWN",
            "reason": "DDI inference failed; clinician review required",
            "model_version": getattr(ddi_model, "version", None),
            "advisory": False,
        }


@app.get("/ddi/health")
def ddi_health():
    if ddi_model is None:
        raise HTTPException(
            status_code=503,
            detail={
            "status": "unavailable",
            "error": ddi_load_error,
            "model_version": None,
            "n_drugs": 0,
            },
        )
    return {
        "status": "ok",
        "model_version": ddi_model.version,
        "n_drugs": len(ddi_model.idx),
        "classes": ddi_model.classes,
        "major_threshold": ddi_model.thr,
        "note": (
            "LightGBM grades severity only for DDInter-listed pairs. "
            "It has no 'no-interaction' class and must never be used to clear a pair."
        ),
    }


@app.post("/ddi/predict")
def ddi_predict(pair: DDIPair):
    return _ddi_predict_one(pair.drug_a, pair.drug_b)


@app.post("/ddi/batch")
def ddi_batch(req: DDIBatchRequest):
    # Preserve input order for deterministic backend matching. Duplicate pairs
    # are still cheap; the model inference is the dominant cost and catalogues
    # are small.
    if not req.pairs:
        raise HTTPException(status_code=422, detail="pairs must contain at least one pair")
    if len(req.pairs) > 256:
        raise HTTPException(status_code=422, detail="a batch may contain at most 256 pairs")
    results = [_ddi_predict_one(p.drug_a, p.drug_b) for p in req.pairs]
    return {
        "model_version": getattr(ddi_model, "version", None),
        "available": ddi_model is not None,
        "results": results,
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "context_model_loaded": context_model is not None,
        "ddi_model_loaded": ddi_model is not None,
        "ddi_model_version": getattr(ddi_model, "version", None),
    }


# To run: uvicorn main:app --reload --port 8000
