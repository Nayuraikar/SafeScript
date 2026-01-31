import requests
import json
import os

# Configuration
BACKEND_URL = "http://localhost:3000"
MODEL_FILE = "model_rules.json"

def fetch_feedback():
    """1. Get the corrections from the Database (via Node.js)"""
    print("📥 Fetching doctor feedback...")
    # In a real app, we would have a GET /feedback endpoint.
    # For now, let's simulate fetching the data we just saved.
    # (Since we didn't build a GET /feedback route yet, we will mock it for this test)
    
    # SIMULATED DATA (This matches what you just submitted)
    new_rules = [
        {
            "drugA": "Simvastatin",
            "drugB": "Isotretinoin",
            "correction": "SAFE",
            "confidence": 0.98
        }
    ]
    print(f"   Found {len(new_rules)} new corrections.")
    return new_rules

def update_model(new_rules):
    """2. Update the 'Brain' (Rules File)"""
    print("🧠 Retraining model...")
    
    # Load existing rules if they exist
    current_knowledge = {}
    if os.path.exists(MODEL_FILE):
        with open(MODEL_FILE, 'r') as f:
            current_knowledge = json.load(f)
            
    # Apply new rules (Overwriting old beliefs)
    for rule in new_rules:
        key = f"{rule['drugA']}_vs_{rule['drugB']}"
        current_knowledge[key] = {
            "prediction": rule['correction'],
            "confidence": rule['confidence'],
            "reason": "Learned from Doctor Feedback (Retrained)"
        }
        print(f"   Learned: {rule['drugA']} + {rule['drugB']} -> {rule['correction']}")

    # Save the new brain
    with open(MODEL_FILE, 'w') as f:
        json.dump(current_knowledge, f, indent=2)
        
    print("✅ Model updated successfully!")

if __name__ == "__main__":
    feedback = fetch_feedback()
    update_model(feedback)