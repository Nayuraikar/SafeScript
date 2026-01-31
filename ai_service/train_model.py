import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
import joblib
import os
import sys

# Get version parameter from command line (default: no version)
model_version = sys.argv[1] if len(sys.argv) > 1 else ""

# ==========================================
# AI MODEL AUTO-RETRAINING SCHEDULER
# ==========================================

print(f"📚 Loading base medical knowledge...")
df_base = pd.read_csv("medical_training_data.csv")

# 2. Check for New Doctor Feedback (The "New Knowledge")
feedback_file = "feedback_data.csv"
if os.path.exists(feedback_file):
    df_feedback = pd.read_csv(feedback_file)
    
    # Map Feedback columns to Training columns
    df_feedback['Risk_Label'] = df_feedback['Doctor_Correction']
    
    # Fill missing columns robustly
    for col in df_base.columns:
        if col not in df_feedback.columns:
            if col == 'Age':
                df_feedback[col] = df_base['Age'].mean()
            else:
                df_feedback[col] = "Unknown"
    
    # Keep only relevant columns ordered correctly
    df_feedback = df_feedback[df_base.columns]
    
    # Merge datasets (Old Knowledge + New Knowledge)
    df = pd.concat([df_base, df_feedback], ignore_index=True)
    print(f"   - Added {len(df_feedback)} corrections from doctors.")
else:
    df = df_base
    print("   - No new feedback found. Using base knowledge only.")

# 3. Separate Features (X) and Target (y)
X = df.drop('Risk_Label', axis=1)
y = df['Risk_Label']

# 4. Define Preprocessing (Handle Text Columns)
categorical_features = ['Kidney', 'Liver', 'Admitted', 'DrugA_Class', 'Pathway_A', 'Dose_A', 'DrugB_Class', 'Pathway_B', 'Dose_B']

preprocessor = ColumnTransformer(
    transformers=[
        ('cat', OneHotEncoder(handle_unknown='ignore'), categorical_features)
    ],
    remainder='passthrough'
)

# 5. Build Pipeline (Preprocessor + Model)
model = Pipeline(steps=[
    ('preprocessor', preprocessor),
    ('classifier', RandomForestClassifier(n_estimators=100, random_state=42))
])

# 6. Train the Model
print(f"🏃‍♂️ Retraining AI Model...")
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
model.fit(X_train, y_train)

# 7. Evaluate
score = model.score(X_test, y_test)
print(f"✅ Model Trained! Accuracy: {score:.2f}")
print(f"Training Size: {len(X_train)}")

# 8. Save the Brain with version suffix
if model_version:
    model_filename = f"ai_brain_{model_version}.pkl"
    print(f"💾 Saving versioned model: {model_filename}")
else:
    model_filename = "ai_brain.pkl"
    print(f"💾 Saving model: {model_filename}")

joblib.dump(model, model_filename)
print(f"✨ Model saved successfully!")