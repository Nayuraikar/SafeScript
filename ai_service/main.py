import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel
import numpy as np
import os

app = FastAPI()

# 1. Load the Brain
print("⏳ Loading AI Brain...")
model = None
if os.path.exists("ai_brain.pkl"):
    try:
        model = joblib.load("ai_brain.pkl")
        print("✅ Brain Loaded!")
    except Exception as e:
        print(f"❌ ERROR loading brain: {e}")
else:
    print("❌ ERROR: ai_brain.pkl not found! Did you run train_model.py?")

# 2. Define Input (Must match training features exactly)
class PrescriptionCheck(BaseModel):
    age: int
    kidney: str       # "NORMAL", "LOW", "FAILURE"
    liver: str        # "NORMAL", "FATTY", "CIRRHOSIS"
    admitted: str     # "Admitted", "Outpatient"
    
    drugA_class: str
    pathwayA: str
    doseA: str        # "LOW", "MEDIUM", "HIGH"
    
    drugB_class: str
    pathwayB: str
    doseB: str        # "LOW", "MEDIUM", "HIGH"

@app.post("/predict")
def predict_risk(data: PrescriptionCheck):
    if model is None:
        return {"prediction": "UNKNOWN", "confidence": 0, "reason": "AI Brain not loaded"}

    try:
        # 3. Create DataFrame from raw input (Pipeline handles encoding)
        input_data = {
            'Age': [data.age],
            'Kidney': [data.kidney],
            'Liver': [data.liver],
            'Admitted': [data.admitted],
            
            'DrugA_Class': [data.drugA_class],
            'Pathway_A': [data.pathwayA],
            'Dose_A': [data.doseA],
            
            'DrugB_Class': [data.drugB_class],
            'Pathway_B': [data.pathwayB],
            'Dose_B': [data.doseB]
        }
        
        features = pd.DataFrame(input_data)
        
        # 4. Predict Risk (Directly returns label string)
        prediction_label = model.predict(features)[0]
        
        # 5. Get Confidence Score
        probs = model.predict_proba(features)[0]
        confidence = round(max(probs) * 100, 1)

        return {
            "prediction": str(prediction_label),
            "confidence": confidence,
            "reason": f"Analyzed interaction between {data.doseA} dose {data.drugA_class} and {data.doseB} dose {data.drugB_class}."
        }

    except Exception as e:
        print(f"❌ AI Error: {e}")
        return {
            "prediction": "UNKNOWN", 
            "confidence": 0, 
            "reason": f"Error: {e}"
        }

# To run: uvicorn main:app --reload --port 8000