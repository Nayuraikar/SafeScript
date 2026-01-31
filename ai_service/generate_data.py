import pandas as pd
import random

data = []

# ✅ FINAL VOCABULARY LIST
drug_classes = [
    'Statin', 'Antibiotic', 'Retinoid', 'Painkiller', 'Antifungal', 'BetaBlocker',
    'Analgesic', 'Decongestant', 'Beta-Lactamase Inhibitor', 'Anticoagulant'
]

pathways = ['CYP3A4', 'Renal', 'Liver_Enzyme_X', 'CYP2D6', 'Liver', 'CYP2C9']

kidney_status = ['NORMAL', 'LOW', 'FAILURE']
liver_status = ['NORMAL', 'FATTY', 'CIRRHOSIS']
admission_status = ['Admitted', 'Outpatient'] # <--- The AI looks at this now
dosages = ["LOW", "MEDIUM", "HIGH"]

print("🧪 Generating 1,000 synthetic records with HOSPITAL ADMISSION RULES...")

for _ in range(1000):
    # 1. Patient
    age = random.randint(20, 90)
    kidney = random.choice(kidney_status)
    liver = random.choice(liver_status)
    admitted = random.choice(admission_status)
    
    # 2. Drug A
    class_a = random.choice(drug_classes)
    path_a = random.choice(pathways)
    dose_a = random.choice(dosages)
    
    # 3. Drug B
    class_b = random.choice(drug_classes)
    path_b = random.choice(pathways)
    dose_b = random.choice(dosages)
    
    # --- REAL WORLD RULES ---
    risk_level = "SAFE"
    
    # Rule 1: Pathway Overload
    if path_a == path_b:
        if dose_a == "HIGH" or dose_b == "HIGH":
            risk_level = "MAJOR_RISK"
        elif dose_a == "MEDIUM" and dose_b == "MEDIUM":
            risk_level = "MODERATE_RISK"
            
    # Rule 2: Kidney Failure + Renal Drugs
    if kidney == 'FAILURE' and (path_a == 'Renal' or path_b == 'Renal'):
        risk_level = "MAJOR_RISK"
        
    # Rule 3: Decongestants + Sick Organs
    if (class_a == 'Decongestant' or class_b == 'Decongestant') and (kidney != 'NORMAL' or liver != 'NORMAL'):
         risk_level = "MODERATE_RISK"

    # Rule 4: Warfarin Interactions
    if (class_a == 'Anticoagulant' and class_b == 'Antibiotic') or \
       (class_b == 'Anticoagulant' and class_a == 'Antibiotic'):
        risk_level = "MAJOR_RISK"

    # ✅ Rule 5: HOSPITAL ADMISSION PROTOCOL
    # If patient is ADMITTED, Anticoagulants are inherently riskier (Fall risk / Surgery risk)
    if admitted == 'Admitted' and (class_a == 'Anticoagulant' or class_b == 'Anticoagulant'):
        # Even if safe otherwise, bump it to MODERATE
        if risk_level == "SAFE":
            risk_level = "MODERATE_RISK"

    data.append([age, kidney, liver, admitted, class_a, path_a, dose_a, class_b, path_b, dose_b, risk_level])

# Save
df = pd.DataFrame(data, columns=[
    'Age', 'Kidney', 'Liver', 'Admitted', 
    'DrugA_Class', 'Pathway_A', 'Dose_A', 
    'DrugB_Class', 'Pathway_B', 'Dose_B', 
    'Risk_Label'
])

df.to_csv("medical_training_data.csv", index=False)
print("✅ Data generated with HOSPITAL PROTOCOLS.")