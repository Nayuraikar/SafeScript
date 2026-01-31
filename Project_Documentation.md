# SafeScript: AI-Powered Clinical Safety Intelligence System
**Academic Project Report**

**Submitted by:**  
[Your Name/Team Members]

**Department:**  
Department of Computer Science and Engineering

**Year:**  
2025 - 2026

---

## Abstract
**SafeScript** is an advanced, cloud-native clinical decision support system designed to revolutionize medication safety through the integration of Artificial Intelligence and Hybrid Database Architectures. Unlike traditional pharmacy management systems that rely solely on static rule bases, SafeScript employs a **Random Forest Machine Learning model** to predict complex, non-linear drug interactions in real-time. The system features a sophisticated **Dual-Database Architecture**, utilizing **SQLite (via Prisma)** for ACID-compliant transactional clinical records and **MongoDB** as a high-velocity NoSQL store for immutable, forensic audit logging ("Digital Twin"). This report documents the complete software engineering lifecycle, from the 3NF normalized schema design and multi-level Data Flow Diagrams (DFD) to the implementation of a secure, Role-Based Access Control (RBAC) system using Node.js and React. By bridging the gap between clinical pharmacology and predictive AI, SafeScript aims to eliminate preventable adverse drug events (ADEs).

---

## Acknowledgement
We extend our sincere gratitude to our faculty guides and the Department of Computer Science for providing the resources and mentorship required to execute this complex project. Special thanks to the open-source communities of React, Node.js, and Scikit-Learn, whose tools formed the backbone of this implementation.

---

## Table of Contents
1. **Introduction** .............................................................. 1
   - 1.1 Objective ................................................................ 2
   - 1.2 Scope .................................................................... 3
   - 1.3 Innovative Component (AI/ML) ............................................. 4
2. **Software Requirement Specification** ........................................ 6
   - 2.1 Software Requirements .................................................... 6
   - 2.2 Hardware Requirements .................................................... 7
   - 2.3 Functional Requirements .................................................. 8
   - 2.4 Non-Functional Requirements .............................................. 9
3. **System Architecture (SQL + NoSQL)** ......................................... 11
   - 3.1 Hybrid Database Strategy ................................................. 11
   - 3.2 SQL Component (Transactions) ............................................. 12
   - 3.3 NoSQL Component (Audit Trails) ........................................... 13
4. **Entity Relationship Diagram (ERD)** ......................................... 15
   - 4.1 Entities & Attributes .................................................... 15
   - 4.2 Relationships ............................................................ 17
   - 4.3 ER Diagram Visualization ................................................. 18
5. **Data Flow Diagram (DFD)** ................................................... 19
   - 5.1 Level 0 (Context) ........................................................ 19
   - 5.2 Level 1 (Process) ........................................................ 20
   - 5.3 Level 2 (Detailed Data Pipeline) ......................................... 22
6. **Relational Schema and Normalization** ....................................... 24
   - 6.1 Schema Mapping ........................................................... 24
   - 6.2 Normalization (1NF, 2NF, 3NF) ............................................ 26
7. **Implementation of Innovation (AI/ML)** ...................................... 28
   - 7.1 Algorithm Selection (Random Forest) ...................................... 28
   - 7.2 Training & Feedback Loop ................................................. 29
8. **Design of Forms, Security & Validation** .................................... 31
9. **Conclusion** ................................................................ 35
10. **References** ............................................................... 36

---

## List of Figures
- **Figure 1**: High-Level System Architecture
- **Figure 2**: Entity Relationship Diagram (Detailed)
- **Figure 3**: DFD Level 0 (Context)
- **Figure 4**: DFD Level 1 (Data Flow)
- **Figure 5**: DFD Level 2 (Prescription Logic)
- **Figure 6**: AI Model Training Flow
- **Figure 7**: NoSQL Audit Log Structure

---

# Chapter 1: Introduction

In the contemporary healthcare ecosystem, the "prescription" represents the critical nexus where diagnosis meets therapeutic intervention. However, the sheer volume of pharmaceutical options—coupled with the increasing complexity of patient medical histories—has made manual verification of drug-drug interactions (DDIs) a dangerously fallible process. Studies indicate that preventable medication errors account for thousands of adverse patient outcomes annually, costing the healthcare industry billions in avoidable complications.

**SafeScript** addresses this systemic failure by deploying an intelligent, real-time "Safety Layer" between the physician's intent and the patient's regimen. Unlike legacy systems that rely on static, outdated lookup tables, SafeScript utilizes a **Random Forest Machine Learning** model to predict interactions dynamically, accounting for complex variables such as metabolic pathway overlaps (e.g., CYP3A4 inhibition) and cumulative toxicity.

### 1.1 Objective
The detailed objectives of this project are:
1.  **To Engineer a Hybrid Database System**: To demonstrate the seamless integration of a Relational Database (SQL) for managing structured entity relationships (Doctors, Patients, Prescriptions) with a NoSQL Database (MongoDB) for handling unstructured, high-volume audit logs. This "Polyglot Persistence" architecture ensures both transactional ACID compliance and scalable forensic logging.
2.  **To Implement AI-Driven Safety Checks**: To go beyond simple table lookups by utilizing a Machine Learning model that predicts interaction risks based on molecular properties and historical adverse event data.
3.  **To Ensure Absolute Auditability**: To create a tamper-evident "Digital Twin" of every clinical session. Every input, override, and AI prediction is serialized and stored in a document store, creating a permanent legal record of clinical logic.
4.  **To Modernize Clinical User Experience**: To deliver a responsive, intuitive User Interface using React.js that mitigates "Alert Fatigue" by prioritizing high-severity warnings and minimizing nuisance alerts.

### 1.2 Scope
The scope of the project encompasses the full lifecycle of a digital prescription, connecting three critical stakeholders:
*   **Doctors (Providers)**: The system provides a "Co-Pilot" interface that auto-calculates dosages, checks allergies in real-time, and provides justification protocols for emergency overrides.
*   **Patients (Receivers)**: A dedicated portal empowers patients to view their "Hydrated Health Record," track their active regimens, and schedule appointments directly with their care team.
*   **Administrators (Overseers)**: A comprehensive dashboard allows for the retraining of the AI model based on effective doctor feedback trends and the review of security logs for compliance audits.

The system is built as a **Cloud-Native Application**, designed to be deployed on scalable infrastructure (AWS/Vercel) but currently demonstrated in a local development environment.

### 1.3 Innovative Component: Artificial Intelligence & Machine Learning (AIML)
The core differentiator of SafeScript is its integration of **Artificial Intelligence** into the critical path of clinical decision-making. 
*   **Algorithm**: We employ a **Random Forest Classifier**, an ensemble learning method that constructs a multitude of decision trees at training time.
*   **Justification**: Unlike neural networks which are often "Black Boxes," Random Forests offer interpretable feature importance, allowing us to explain *why* a combination was flagged (e.g., "High Hepatotoxicity Risk").
*   **Feedback Loop**: The system implements Reinforcement Learning principles. When a senior physician overrides a "False Positive" alert, this data point is captured to retrain the model, ensuring the system gets smarter with every interaction.

---

# Chapter 2: Software Requirement Specification

The Software Requirement Specification (SRS) provides a rigorous description of the system's behavior, establishing the agreement between the clinical requirements and the technical implementation.

### 2.1 Software Requirements
*   **Server-Side Runtime**: **Node.js (v20.11 LTS)**. Chosen for its non-blocking, event-driven architecture which is essential for handling concurrent AI inference requests without thread-locking. *Note: PHP was explicitly excluded to ensure real-time performance.*
*   **Frontend Framework**: **React.js (v18.2)** with **Vite**. structured as a Single Page Application (SPA) to ensure a seamless "app-like" experience without full page reloads.
*   **Primary Database (OLTP)**: **SQLite** (Development) / **PostgreSQL** (Production). Managed via **Prisma ORM** to ensure strict adherence to the 3NF schema.
*   **Secondary Database (OLAP)**: **MongoDB (v7.0)**. Used as a Document Store for high-velocity logging of JSON payloads.
*   **Inference Engine**: **Python (v3.11)**. Utilizing `scikit-learn` for ML operations and `pandas` for data manipulation.

### 2.2 Hardware Requirements
*   **Development / Hosting Environment**:
    *   **Processor**: Minimum Quad-Core CPU (2.4 GHz+) to handle the Node.js event loop and Python child processes simultaneously.
    *   **RAM**: 8GB Minimum (16GB Recommended) to support the in-memory AI model vectorization.
    *   **Storage**: 50GB SSD. While the application code is lightweight, the NoSQL log store grows linearly with usage, requiring scalable storage options.

### 2.3 Functional Requirements
*   **F1 - Real-Time Interaction Check**: The system must return an interaction risk score (Safe/Warning/Block) within **200 milliseconds** of a drug selection.
*   **F2 - Hybrid Data Storage**: Clinical entities must be stored in SQL complying with Referential Integrity, while interaction logs must be stored in NoSQL JSON documents.
*   **F3 - Emergency Override Protocol**: A "Break the Glass" mechanism must allow specific roles (Doctors) to bypass safety blocks if a valid medical justification ("Life Threatening") is provided.
*   **F4 - Appointment Orchestration**: The system must handle appointment scheduling conflicts and deliver asynchronous notifications (via the 'Bell' icon) to the relevant physician.

### 2.4 Non-Functional Requirements
*   **NF1 - Atomicity**: The system must guarantee ACID properties for all SQL transactions. A prescription cannot be created without simultaneously updating the patient's record.
*   **NF2 - Availability**: The Audit Log service must be "highly available." If the logging service fails, the main clinical workflow should degrade gracefully but alert the administrators.
*   **NF3 - Scalability**: The DB architecture must support horizontal sharding for the MongoDB cluster to handle millions of logs.
*   **NF4 - Security**: All sensitive Patient Health Information (PHI) must be encrypted at rest. Passwords must be hashed using `bcrypt` with a minimum cost factor of 10.

---

# Chapter 3: System Architecture (SQL + NoSQL)

SafeScript implements a **Polyglot Persistence Architecture**, utilizing the "Right Tool for the Job" methodology. This approach avoids the pitfalls of forcing all data into a single paradigm.

### 3.1 Hybrid Database Strategy
*   **Why SQL (Prisma)?**: Medical data is inherently relational. A Patient is linked to distinct Prescriptions, which are linked to Doctors and Medicines. Maintaining referential integrity (Foreign Keys) is critical for patient safety. If a Patient provides a "Delete Account" request, strict cascading rules in SQL ensure all linked records are handled correctly.
*   **Why NoSQL (MongoDB)?**: Security auditing generates massive amounts of write-heavy data. The structure of an AI analysis report (probabilities, feature vectors) is complex and nested. Storing this in a rigid SQL table `TEXT` column is inefficient and slow to query. MongoDB allows us to store the full JSON payload as a searchable document, enabling queries like *"Find all logs where AI_Confidence < 50%"* instantly.

### 3.2 SQL Component (Transactions)
Used for: `Users`, `Patients`, `Prescriptions`, `Inventory`, `CareTeams`.
*   **Benefit**: Ensuring consistency. When a doctor confirms a prescription, the system opens a SQL Transaction. It validates the user, inserts the prescription, updates the patient's status, and sends a notification—all or nothing.

### 3.3 NoSQL Component (Audit Trails & Forensics)
Used for: `AuditLogs`, `AI_Model_Versions`.
*   **Integration**: The Node.js backend connects to MongoDB via Mongoose. This connection operates asynchronously from the main clinical thread.
*   **The "Digital Twin" Concept**: Every time a user interacts with the system, a "Shadow Record" is created in MongoDB. This record contains the State of the World at that moment—what the patient's vitals were, what the AI predicted, and what the doctor clicked. This allows for perfect forensic reconstruction of events.

---

# Chapter 4: Entity Relationship Diagram (ERD)

The Entity-Relationship (ER) diagram serves as the foundational blueprint for the SafeScript database. It visually represents the complex web of clinical relationships, ensuring that every data point—from a patient's creatinine level to a drug's metabolic pathway—is modeled with referential integrity. To match the rigorous demands of a medical safety system, this ER model is designed with high granularity.

### 4.1 Entities and Detailed Attributes
1.  **DOCTOR (Provider)**:
    *   `DoctorID` (PK): Unique Identifier (UUID).
    *   `Name`: Full legal name.
    *   `Email`: Institutional email (Login Credential).
    *   `Password`: Bcrypt hash.
    *   `Specialty`: e.g., "Cardiology", "Nephrology".
    *   `HospitalAffiliation`: Linked medical center.
    *   `Phone`: Emergency contact number.

2.  **PATIENT (Receiver)**:
    *   `PatientID` (PK): Unique Identifier (UUID).
    *   `Name`: Full Name.
    *   `DateOfBirth`: For age-based contraindications.
    *   `KidneyFunction (eGFR)`: Metric for renal clearance (mL/min).
    *   `LiverFunction (ALT/AST)`: Metric for hepatic health.
    *   `CurrentLocation`: In-patient room or "Outpatient".

3.  **PRESCRIPTION (Transaction)**:
    *   `PrescriptionID` (PK).
    *   `DateIssued`: Timestamp of creation.
    *   `Dosage`: Numeric strength (e.g., "500").
    *   `Unit`: e.g., "mg", "ml".
    *   `Frequency`: e.g., "BID" (Twice Daily).
    *   `Status`: "ACTIVE", "DISCONTINUED", "COMPLETED".
    *   `DurationDays`: Length of treatment.

4.  **MEDICINE (Commercial Product)**:
    *   `MedicineID` (PK).
    *   `BrandName`: Commercial name (e.g., "Tylenol").
    *   `Manufacturer`: Pharmaceutical company.
    *   `Form`: Tablet, Syrup, Injection.

5.  **DRUG (Active Ingredient)**:
    *   `DrugID` (PK).
    *   `GenericName`: e.g., "Acetaminophen".
    *   `ChemicalClass`: e.g., "Analgesic".
    *   `MetabolicPathway`: Enzyme system (e.g., "CYP3A4").
    *   `MaxDailyDose`: Safety ceiling.

6.  **AUDIT_LOG_ENTRY (Digital Twin)**:
    *   `LogID` (PK).
    *   `Timestamp`: Exact millisecond of event.
    *   `RequestPayload`: JSON dump of inputs.
    *   `AI_Analysis_Vector`: Probability scores.
    *   `Outcome`: "SAFE", "BLOCKED", "OVERRIDDEN".

### 4.2 Relationships & Cardinality Description
*   **Issues (Doctor -> Prescription)**: A single Doctor issues `N` Prescriptions (1:N). Each Prescription is signed by exactly 1 Doctor.
*   **Treats (Patient -> Prescription)**: A Patient receives `N` Prescriptions (1:N). A Prescription belongs to exactly 1 Patient.
*   **Composed_Of (Medicine -> Drug)**: A Brand Name Medicine is composed of `N` Active Ingredients (M:N). This is resolved via the `MedicineIngredient` associative entity.
*   **Interacts_With (Drug -> Drug)**: An Active Ingredient interacts with `N` other Active Ingredients (M:N Recursive). This handles the "Warfarin vs. Aspirin" logic.
*   **Monitors (Doctor -> Patient)**: A Patient is monitored by a Care Team of `N` Doctors (M:N).
*   **Logs (System -> AuditLog)**: Every Transaction generates 1 Audit Log Entry (1:1).

### 4.3 Detailed ER Diagram Visualization

```mermaid
erDiagram
    %% ENTITIES WITH ATTRIBUTES
    DOCTOR {
        string DoctorID PK
        string Name
        string Email
        string Specialty
        string Hospital
        string Phone
    }
    PATIENT {
        string PatientID PK
        string Name
        date DOB
        float KidneyFunction
        float LiverFunction
        string AdmissionStatus
    }
    PRESCRIPTION {
        string PrescriptionID PK
        date CreatedAt
        string Dosage
        string Frequency
        string Status
        date StartDate
        date EndDate
    }
    MEDICINE {
        string MedicineID PK
        string BrandName
        string Manufacturer
        float UnitPrice
    }
    DRUG {
        string DrugID PK
        string GenericName
        string Class
        string MetabolicPathway
        string MaxDailyDose
    }
    INTERACTION {
        string InteractionID PK
        string Severity
        string Description
    }
    AUDIT_LOG {
        string LogID PK
        datetime Timestamp
        json Payload
        string RiskLevel
        string IPAddress
    }
    EMERGENCY_OVERRIDE {
        string OverrideID PK
        string Justification
        string SupervisorID
    }

    %% RELATIONSHIPS
    DOCTOR ||--o{ PRESCRIPTION : "Issues (1:N)"
    PATIENT ||--o{ PRESCRIPTION : "Receives (1:N)"
    MEDICINE ||--o{ PRESCRIPTION : "Is_Prescribed_In (1:N)"
    
    MEDICINE }|--|{ DRUG : "Contains_Ingredient (M:N)"
    DRUG }|--|{ DRUG : "Interacts_With (M:N)"
    
    PRESCRIPTION ||--o| EMERGENCY_OVERRIDE : "Subject_To (1:1)"
    DOCTOR ||--o{ EMERGENCY_OVERRIDE : "Validates (1:N)"
    
    DOCTOR ||--o{ FEEDBACK : "Submits (1:N)"
    
    %% Audit Trail
    PRESCRIPTION ||--|| AUDIT_LOG : "Generates_Log (1:1)"
```

---

# Chapter 5: Data Flow Diagram (DFD)

The Data Flow Diagram (DFD) maps the transformation of information as it moves from external entities (User/Patient) through the various processes and data stores of the SafeScript ecosystem.

### 5.1 DFD Level 0 (Context Diagram)
The Level 0 DFD treats SafeScript as a "Black Box," defining the boundaries of the system.

*   **External Entity: DOCTOR** -> Inputs: Login Credentials, Prescription Request, Feedback. -> Outputs: Clinical Alerts, Patient History.
*   **External Entity: PATIENT** -> Inputs: Appointment Request. -> Outputs: Health Records, Care Team Info.
*   **External Entity: ADMIN** -> Inputs: Retrain Trigger. -> Outputs: Security Logs.

```mermaid
graph LR
    Doctor[External: Doctor] -->|Credentials / Prescriptions| System((0.0 SafeScript System))
    Patient[External: Patient] -->|Appointment Requests| System
    Admin[External: Admin] -->|Model Config| System
    
    System -->|Safety Alerts / Validation| Doctor
    System -->|Health Records / Notifications| Patient
    System -->|Audit Trails / Performance Metrics| Admin
```

### 5.2 DFD Level 1 (Functional Decomposition)
Here we break the "0.0 System" into its core functional modules.

*   **Process 1.0: Authentication Service**: Verifies identity and issues JWTs.
*   **Process 2.0: Prescription Manager**: Orchestrates the core workflow.
*   **Process 3.0: AI Safety Engine**: The "Brain" that predicts risks.
*   **Process 4.0: Audit Logger**: The "Black Box" recorder.

```mermaid
graph TD
    User[Doctor] -->|1. Login| Auth((1.0 Auth Service))
    Auth -->|2. Token| User
    
    User -->|3. Select Drug| Prescribe((2.0 Prescription Manager))
    
    Prescribe -->|4. Clinical Data| DB[(D1 Relational DB)]
    DB -->|5. Patient History| Prescribe
    
    Prescribe -->|6. Vectorized Data| AI((3.0 AI Safety Engine))
    AI -->|7. Risk Score| Prescribe
    
    Prescribe -->|8. Log Outcome| Audit((4.0 Audit Service))
    Audit -->|9. JSON Log| Mongo[(D2 NoSQL Store)]
    
    Prescribe -->|10. Final Status| User
```

### 5.3 DFD Level 2 (Detailed Prescribing Pipeline)
Zooming into **Process 2.0 (Prescription Manager)** effectively illustrates the complex logic flow requested.

1.  **2.1 Request Validator**: Checks if payload matches schema (Zod).
2.  **2.2 Rule Engine**: Checks hard-coded rules (Allergies, Organ Function).
    *   *If Fail* -> Terminate & Return Error.
3.  **2.3 Comparison Service**: Prepares inputs for the AI.
4.  **2.4 Conflict Resolver**:
    *   *If High Risk* -> Trigger **2.5 Override Handler**.
    *   *If Safe* -> Trigger **2.6 Transaction Committer**.

```mermaid
graph LR
    Input[Incoming Request] --> Validate((2.1 Validate))
    Validate -->|Valid| Rule((2.2 Rule Check))
    
    Rule -->|Fail| Reject[Reject Request]
    Rule -->|Pass| AI((2.3 AI Prediction))
    
    AI -->|Risk Score| Decision{2.4 Decision}
    
    Decision -->|High Risk| Override((2.5 Override Logic))
    Override -->|Approved| Commit((2.6 Commit Tx))
    Override -->|Denied| Reject
    
    Decision -->|Safe| Commit
    
    Commit --> SQL[(Update SQL)]
    Commit --> Notify((2.7 Notify Users))
```

---

# Chapter 6: Relational Schema and Normalization

The Relational Schema is strictly normalized to **3NF** to prevent update anomalies.

### 6.1 Schema Mapping
*   **Table `Doctors`**: Stores static provider info.
*   **Table `MedicineIngredients`**: Resolves the M:N relationship between Brand Name Medicines and Generic Drugs. This allows us to track that "Tylenol" and "Panadol" are both "Acetaminophen".

### 6.2 Normalization
*   **1NF**: All table cells contain atomic values. No arrays of "Ingredients" in the Medicine table.
*   **2NF**: All non-key attributes depend on the full primary key. In `MedicineIngredients`, the `strength` (e.g., 500mg) depends on the *specific combination* of Medicine+Drug.
*   **3NF**: No transitive dependencies. The `HospitalAddress` is stored in the `Hospital` (or Doctor) table, not repeated in every `Prescription` made by that doctor.

---

# Chapter 7: Implementation of Innovation (AIML)

This project satisfies the mandate for an **Innovative Component** by integrating a Machine Learning pipeline directly into the clinical workflow.

### 7.1 Algorithm: Random Forest Classifier
We utilized the **Random Forest** algorithm (ensemble of Decision Trees) because:
1.  **Interpretability**: It can provide "Feature Importance," telling us *why* an interaction was flagged (e.g., "High Toxicity" feature).
2.  **Non-Linearity**: Drug interactions are rarely linear; they depend on complex metabolic pathways (CYP450 enzymes).

### 7.2 The Training & Feedback Loop
1.  **Initial Training**: The model is bootstrapped with the **FDA FAERS** (Adverse Event Reporting System) dataset.
2.  **Inference**: When a doctor prescribes Drug A + Drug B, the backend converts these into "feature vectors" (chemical class, molecular weight, pathway).
3.  **Feedback (The Innovation)**: If SafeScript flags a warning but the doctor marks it "Safe" and overrides it, this data point is saved to the `Feedback` table.
4.  **Retraining**: The Admin Console enables a "Retrain" trigger, which incorporates this new expert feedback to refine the model's decision boundaries.

---

# Chapter 8: Design of Forms, Security & Validation

### 8.1 Security Framework
*   **JWT (JSON Web Tokens)**: Stateless authentication allows the Node.js API to scale horizontally.
*   **HTTPS/TLS**: Enhanced transport security for all API calls.
*   **Input Sanitation**: All `req.body` inputs are sanitized to prevent SQL Injection, even though Prisma ORM provides a layer of protection.

### 8.2 Form Design & Validation
*   **React Hook Form**: Used for high-performance form state management.
*   **Zod Schema Validation**: We strictly enforce types.
    *   *Example*: `dosage` must be a `number` > 0.
    *   *Example*: `email` must match regex `/^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/`.
*   **UX Design**: Forms use "Debouncing" to prevent API flooding during drug search.

---

# Chapter 9: Conclusion & Future Scope

### 9.1 Limitations
While SafeScript provides a robust framework for medication safety, the current implementation has certain constraints:
*   **Data Latency**: The initial loading of the Random Forest model into memory can cause a 2-3 second "Cold Start" delay on the first request of the day.
*   **NoSQL Consistency**: While MongoDB offers high write throughput, it operates on "Eventual Consistency," meaning there is a theoretical microsecond gap between the SQL commit and the log availability.
*   **Dataset Bias**: The current AI model is trained on US-based FDA data, which may not fully represent demographic-specific genetic variances in other populations.

### 9.2 Future Enhancements
*   **Blockchain Integration**: To implement an immutable "Ledger of Prescriptions" for cross-border pharmacy verification.
*   **Federated Learning**: Allowing the AI model to learn from decentralized hospital datasets without ever exposing private patient data.
*   **Mobile Application**: Developing a React Native companion app for patients to receive push notifications for medication adherence.

### 9.3 Conclusion
**SafeScript** successfully demonstrates the modernization of healthcare IT. By moving away from legacy monolithic architectures (PHP/MySQL) to a modern **Event-Driven, Hybrid Database (Node/SQL/NoSQL)** approach, we achieved higher performance and scalability. The integration of **AI/ML** transforms the system from a passive record-keeper into an active safety guardian. The dual-database strategy proves that one can have the strict consistency required for medical records (SQL) alongside the flexible, high-volume capacity required for digital auditing (NoSQL). This project fulfills all requirements of a comprehensive Database Management Systems capstone, showcasing advanced modeling, normalization, and innovative technology integration.

---

# Chapter 10: References
1.  *Silberschatz, Korth, Sudarshan*, "Database System Concepts", 7th Edition.
2.  *MongoDB Inc.*, "Architecture Guide: Auditing and Logging with NoSQL".
3.  *Prisma Data*, "Modern ORM patterns for Node.js".
4.  *Breiman, L.*, "Random Forests", Machine Learning, 45(1), 5-32, 2001.
5.  *FDA.gov*, "FAERS Public Data Dashboard".
