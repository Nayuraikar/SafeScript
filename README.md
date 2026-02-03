# SafeScript: AI-Powered Clinical Safety System

**SafeScript** is a next-generation Clinical Decision Support System (CDSS) that uses a Hybrid Database Architecture (SQL + NoSQL) and Real-Time AI to prevent adverse drug interactions.

---

## 🚀 Getting Started

This guide will help you set up the project locally after cloning from GitHub.

### 1. Prerequisites
Ensure you have the following installed:
*   **Node.js** (v22+ recommended)
*   **Python** (v3.10+)
*   **MongoDB** (Locally installed or Atlas URI)
*   **SQLite** (Pre-installed on most systems)

---

### 2. Implementation & Setup Guide

#### **Step 1: Clone the Repository**
```bash
git clone https://github.com/Nayuraikar/SafeScript.git
cd SafeScript
```

#### **Step 2: Setup Backend (Node.js)**
The backend handles API requests, SQL database (Prisma), and orchestration.
```bash
cd backend
npm install
```

**Configure Environment Variables:**
Create a `.env` file in the `/backend` folder:
```env
PORT=3000
DATABASE_URL="file:./dev.db"
MONGO_URI="mongodb://localhost:27017/safescript_audit"
JWT_SECRET="super_secret_key_123"
```

**Initialize Database:**
```bash
# Generate Prisma Client
npx prisma generate

# Push Schema to SQLite
npx prisma db push

# (Optional) Seed Initial Data
npx prisma db seed
```

**Start the Backend:**
```bash
npx nodemon src/index.js
# Server runs on http://localhost:3000
```

---

#### **Step 3: Setup AI Service (Python)**
The AI Service runs as a microservice using FastAPI and Scikit-Learn.

Open a **new terminal**:
```bash
cd ai_service

# Create Virtual Environment
python3 -m venv venv
source venv/bin/activate  # Mac/Linux
# .\venv\Scripts\activate # Windows

# Install Dependencies
pip install -r requirements.txt

# Train the Initial Model
python train_model.py
```
*You should see `✅ Model Trained & Saved!` and a `.pkl` file generated.*

**Start the AI API:**
```bash
uvicorn main:app --reload --port 8000
# AI Service runs on http://localhost:8000
```

---

#### **Step 4: Setup Frontend (React)**
The frontend is the User Interface for Doctors and Admins.

Open a **third terminal**:
```bash
cd frontend
npm install
```

**Start the UI:**
```bash
npm run dev
# App runs on http://localhost:5173
```

---

## 🧪 Testing the Application

1.  **Doctor Login**: 
    *   Email: `dr.smith@hospital.com`
    *   Password: `password123`
2.  **Test an Alert**:
    *   Go to "New Prescription".
    *   Select Patient: **Sarah Johnson**.
    *   Prescribe: **Warfarin**.
    *   *Result*: You should see a **RED ALERT** (Interaction with Aspirin).
3.  **Test AI Retraining**:
    *   Log in as Admin (`admin@safescript.com` / `admin123`).
    *   Go to Dashboard -> Click "Retrain Model".
    *   Watch the Accuracy Graph update.

---

## 📂 Project Structure

*   **/backend**: Node.js + Express API + Prisma (SQL) + MongoDB (Logs).
*   **/frontend**: React + TailwindCSS + Vite.
*   **/ai_service**: Python FastAPI + Scikit-Learn + Random Forest Model.
*   **/prisma**: Database Schema descriptions.

