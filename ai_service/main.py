import os
import sys
import json
import secrets
import tempfile

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, Header, HTTPException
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
context_model_path = os.path.join(HERE, "ai_brain.pkl")
context_model_version = "ai_brain.pkl"
active_pointer = os.path.join(HERE, "active_context_model.json")
if os.path.exists(active_pointer):
    try:
        with open(active_pointer, "r", encoding="utf-8") as handle:
            pointer = json.load(handle)
            configured_path = os.path.realpath(os.path.join(HERE, pointer["modelPath"]))
        if os.path.commonpath([configured_path, os.path.realpath(HERE)]) != os.path.realpath(HERE) or not configured_path.endswith(".pkl"):
            raise ValueError("Active context model must be a pickle inside the AI service directory")
        context_model_path = configured_path
        context_model_version = pointer.get("modelVersion") or os.path.basename(configured_path)
    except Exception as e:
        print(f"❌ Invalid active context model pointer; using baseline: {e}")
if os.path.exists(context_model_path):
    try:
        context_model = joblib.load(context_model_path)
        print(f"✅ Context AI model loaded: {os.path.relpath(context_model_path, HERE)}")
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


class ContextReloadRequest(BaseModel):
    model_path: constr(strip_whitespace=True, min_length=1, max_length=300)
    model_version: constr(strip_whitespace=True, min_length=1, max_length=120) = "unknown"


@app.post("/admin/reload-context-model")
def reload_context_model(request: ContextReloadRequest, admin_token: str = Header(default="", alias="X-SafeScript-Admin-Token")):
    global context_model, context_model_path, context_model_version
    expected = os.environ.get("SAFESCRIPT_MODEL_ADMIN_TOKEN", "")
    supplied = admin_token
    if not expected or not secrets.compare_digest(supplied, expected):
        raise HTTPException(status_code=403, detail="Authorised model reload is not configured")
    service_root = os.path.realpath(HERE)
    requested = os.path.realpath(os.path.join(HERE, request.model_path))
    if os.path.commonpath([service_root, requested]) != service_root or not requested.endswith(".pkl") or not os.path.isfile(requested):
        raise HTTPException(status_code=400, detail="Patient-context model path is invalid")
    try:
        loaded = joblib.load(requested)
        if not hasattr(loaded, "predict") or not hasattr(loaded, "predict_proba"):
            raise ValueError("artifact does not implement the expected prediction interface")
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Candidate could not be loaded: {type(exc).__name__}")
    pointer = {"modelPath": os.path.relpath(requested, service_root), "modelVersion": request.model_version}
    fd, temp_path = tempfile.mkstemp(prefix="active_context_model.", dir=HERE)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(pointer, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, active_pointer)
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)
    context_model = loaded
    context_model_path = requested
    context_model_version = request.model_version
    return {"status": "RELOADED", "model_path": pointer["modelPath"]}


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
            "model_version": context_model_version,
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
        "context_model_version": context_model_version,
        "context_model_path": os.path.relpath(context_model_path, HERE),
        "ddi_model_loaded": ddi_model is not None,
        "ddi_model_version": getattr(ddi_model, "version", None),
    }


# To run: uvicorn main:app --reload --port 8000
