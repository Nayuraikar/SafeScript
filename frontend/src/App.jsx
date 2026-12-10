import React, { useState, useEffect } from 'react';
import AlertCard from './components/AlertCard';
import FeedbackModal from './components/FeedbackModal';
import AdminDashboard from './AdminDashboard';
import SecurityLogs from './components/SecurityLogs';
import SystemSettings from './components/SystemSettings';
import Login from './Login';
import DoctorStatsModal from './components/DoctorStatsModal';
import DischargeModal from './components/DischargeModal';
import PatientPortal from './PatientPortal';
import LandingPage from './components/LandingPage';
import EmergencyOverrideModal from './components/EmergencyOverrideModal';
import NotificationBell from './components/NotificationBell';
import RegisterPatientModal from './components/RegisterPatientModal';
import { Search, ShieldAlert, Settings, Check, CheckCircle, ChevronDown, Activity, Calendar, Building2, UserPlus, LayoutDashboard, LogOut, HeartPulse } from 'lucide-react';
import CustomSelect from './components/CustomSelect';
import MedicineDeconstructor from './components/MedicineDeconstructor';
import AnalyticsDashboard from './components/AnalyticsDashboard';

function App() {
    // 1. UI STATE
    const [showLogin, setShowLogin] = useState(false);
    const [searchTerm, setSearchTerm] = useState(""); // Added state

    // 2. AUTHENTICATION STATE
    const [sessionToken, setSessionToken] = useState(() => localStorage.getItem("sessionToken"));
    const [user, setUser] = useState(() => localStorage.getItem("sessionToken") ? JSON.parse(localStorage.getItem("user")) : null);
    const [role, setRole] = useState(() => localStorage.getItem("sessionToken") ? localStorage.getItem("role") : null);

    // 3. DOCTOR VIEW STATE
    const [patients, setPatients] = useState([]);
    const [medicines, setMedicines] = useState([]);
    const [doctors, setDoctors] = useState([]);

    const [selectedPatient, setSelectedPatient] = useState(null);
    const [selectedMedicineId, setSelectedMedicineId] = useState("");
    const [dosage, setDosage] = useState("");
    const [frequency, setFrequency] = useState("Once daily");
    const [duration, setDuration] = useState("");

    const [alerts, setAlerts] = useState(null);
    const [safetyBreakdown, setSafetyBreakdown] = useState(null);
    const [safetyMeta, setSafetyMeta] = useState(null);
    const [successMsg, setSuccessMsg] = useState("");
    const [showFeedbackModal, setShowFeedbackModal] = useState(false);
    const [showStats, setShowStats] = useState(false);
    const [showDischargeModal, setShowDischargeModal] = useState(false);
    const [showEmergencyModal, setShowEmergencyModal] = useState(false);
    const [showRegisterModal, setShowRegisterModal] = useState(false);
    const [activeAlert, setActiveAlert] = useState(null);
    const [activeTab, setActiveTab] = useState('DASHBOARD'); // 'DASHBOARD', 'PATIENTS', 'LOGS', 'SETTINGS'
    const [doctorTab, setDoctorTab] = useState('PATIENTS'); // 'PATIENTS', 'LAB'
    const [hospitals, setHospitals] = useState([]);
    const [selectedHospital, setSelectedHospital] = useState("ALL");

    // Filter logic - name/ID search + hospital filter
    // Filter logic - Smart Search (Name, ID, Status) + Hospital Filter
    const filteredPatients = patients.filter(p => {
        const searchLower = searchTerm.toLowerCase();
        const matchesSearch =
            p.name.toLowerCase().includes(searchLower) ||
            p.id.toString().includes(searchLower) ||
            (p.admissionStatus && p.admissionStatus.toLowerCase().includes(searchLower));

        // Hospital filter (check if patient has prescriptions from selected hospital)
        if (selectedHospital === "ALL") return matchesSearch;

        const hasPresFromHospital = p.prescriptions?.some(rx =>
            doctors.find(d => d.id === rx.doctorId)?.hospital === selectedHospital
        );

        return matchesSearch && (hasPresFromHospital || p.currentLocation === selectedHospital);
    });

    const refreshData = () => {
        if (user && role === "DOCTOR") {
            fetch('http://localhost:3000/doctors').then(res => res.json()).then(setDoctors);
            fetch('http://localhost:3000/patients').then(res => res.json()).then(setPatients);
            fetch('http://localhost:3000/medicines').then(res => res.json()).then(setMedicines);
            fetch('http://localhost:3000/hospitals').then(res => res.json()).then(setHospitals);
        }
        if (user && role === "PATIENT") {
            fetch(`http://localhost:3000/patients/${user.id}`)
                .then(res => res.json())
                .then(data => {
                    setUser(data);
                    localStorage.setItem("user", JSON.stringify(data));
                });
        }
    };

    // 4. FETCH DATA (DOCTOR & PATIENT)
    useEffect(() => {
        refreshData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [role]); // Dependency on role to trigger on login

    // 5. AUTH HANDLERS
    const handleLogin = (userData, userRole, token) => {
        setUser(userData);
        setRole(userRole);
        localStorage.setItem("user", JSON.stringify(userData));
        localStorage.setItem("role", userRole);
        localStorage.setItem("sessionToken", token);
        window.location.reload();
    };

    const handleLogout = () => {
        localStorage.clear();
        setUser(null);
        setRole(null);
        setSessionToken(null);
        setSelectedPatient(null);
        setShowLogin(false); // Reset to landing page
    };

    // 6. DOCTOR ACTION HANDLERS
    const handleCheckSafety = async () => {
        if (!selectedMedicineId || !selectedPatient) {
            alert("Please select a medicine");
            return;
        }

        setAlerts(null);
        setSuccessMsg("");
        setSafetyBreakdown(null); // Clear old breakdown

        const res = await fetch('http://localhost:3000/prescribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
            body: JSON.stringify({
                patientId: selectedPatient.id,
                medicineId: selectedMedicineId,
                dosage,
                frequency,
                duration: duration ? parseInt(duration) : null,
                checkOnly: true
            })
        });

        const result = await res.json();

        if (result.breakdown) {
            setSafetyBreakdown(result.breakdown);
            setSafetyMeta(result.meta || null);
            setAlerts(null);
            if (result.status === "SAFE_CHECK") {
                setSuccessMsg("Safe to Prescribe");
            } else if (result.status === "ALLERGY_BLOCK") {
                setSuccessMsg("Blocked: documented allergy");
            } else if (result.status === "CRITICAL") {
                setSuccessMsg("Blocked: critical interaction");
            } else if (result.status === "REVIEW_REQUIRED") {
                setSuccessMsg("Review required: unverified pair");
            }
        } else if (result.alerts) {
            setAlerts(result.alerts);
        }
    };

    const handleConfirmPrescribe = async (forceArg = false) => {
        const force = forceArg === true; // Safety check to prevent circular structure errors if an event is passed
        const res = await fetch('http://localhost:3000/prescribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
            body: JSON.stringify({
                patientId: selectedPatient.id,
                medicineId: selectedMedicineId,
                dosage,
                frequency,
                duration: duration ? parseInt(duration) : null,
                checkOnly: false,
                force: force
            })
        });

        const result = await res.json();
        if (result.status === "SUCCESS") {
            setSuccessMsg("Prescription Officially Saved");
            setSafetyBreakdown(null); // Clear the safety card
            setAlerts(null); // Clear any hard alerts
            fetch('http://localhost:3000/patients').then(res => res.json()).then(setPatients);
        } else {
            if (result.breakdown) setSafetyBreakdown(result.breakdown);
            setSuccessMsg("");
            alert(result.error || `Prescription was not saved (${result.status || res.status}).`);
        }
    };

    const handleFeedbackSubmit = async (feedbackData) => {
        // Calculate age
        const age = new Date().getFullYear() - new Date(selectedPatient.dateOfBirth).getFullYear();

        const feedbackResponse = await fetch('http://localhost:3000/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
            body: JSON.stringify({
                doctorId: user.id,
                drugA: medicines.find(m => m.id === selectedMedicineId)?.name,
                drugB: activeAlert?.medicine || "Unknown",

                // NEW: Send Context for AI Retraining
                patientAge: age,
                kidneyFunction: selectedPatient.kidneyFunction,
                liverFunction: selectedPatient.liverFunction,
                isAdmitted: selectedPatient.admissionStatus === "ADMITTED",
                originalModelVersion: safetyMeta?.contextAI?.observations?.[0]?.modelVersion || null,
                predictionMetadata: { contextObservations: safetyMeta?.contextAI?.observations || [] },
                safetyFindings: { status: safetyMeta?.decision || null, findings: safetyBreakdown || [] },
                idempotencyKey: crypto.randomUUID(),

                ...feedbackData
            })
        });
        if (!feedbackResponse.ok) {
            const response = await feedbackResponse.json().catch(() => ({}));
            alert(response.error || 'Feedback could not be saved. Please sign in again and retry.');
            return;
        }

        // After feedback, actually trigger the prescription
        await handleConfirmPrescribe(true);

        setShowFeedbackModal(false);
        setSuccessMsg("Feedback submitted for authorised review");
    };

    const handleRegisterPatient = async (formData) => {
        try {
            const res = await fetch('http://localhost:3000/patients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            const data = await res.json();

            if (data.error) {
                alert(data.error);
                return;
            }

            // Refresh patients list
            const patientsRes = await fetch('http://localhost:3000/patients');
            const updatedPatients = await patientsRes.json();
            setPatients(updatedPatients);

            setShowRegisterModal(false);
            alert(`Patient ${data.patient.name} registered successfully!`);
        } catch (error) {
            alert("Failed to register patient: " + error.message);
        }
    };


    const togglePatientStatus = async () => {
        if (!selectedPatient) return;

        const isAdmitted = selectedPatient.admissionStatus === "ADMITTED";
        const action = isAdmitted ? "DISCHARGE" : "TRANSFER";
        const payload = isAdmitted ? {} : { location: "Cleveland Clinic" };

        try {
            const response = await fetch('http://localhost:3000/manage-patient-status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patientId: selectedPatient.id,
                    action: action,
                    payload: payload
                })
            });

            if (response.ok) {
                const result = await response.json();
                const updatedPatient = result.patient;

                // Update local state
                setPatients(prev => prev.map(p => p.id === updatedPatient.id ? updatedPatient : p));
                setSelectedPatient(updatedPatient);
            } else {
                console.error("Server returned error");
            }
        } catch (error) {
            console.error("Failed to update status", error);
        }
    };

    const handleEmergencyOverride = async (overrideData) => {
        try {
            // First, create the prescription
            const prescribeResponse = await fetch('http://localhost:3000/prescribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
                body: JSON.stringify({
                    patientId: selectedPatient.id,
                    medicineId: selectedMedicineId,
                    checkOnly: false,
                    force: true
                })
            });

            const prescribeResult = await prescribeResponse.json();

            if (prescribeResult.status === "SUCCESS") {
                // Then create emergency override record
                await fetch('http://localhost:3000/emergency-override', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
                    body: JSON.stringify({
                        prescriptionId: prescribeResult.prescription.id,
                        ...overrideData
                    })
                });

                setShowEmergencyModal(false);
                setSafetyBreakdown(null);
                setSuccessMsg("Emergency Override Submitted - Awaiting Supervisor Review");
                fetch('http://localhost:3000/patients').then(res => res.json()).then(setPatients);
            }
        } catch (error) {
            console.error("Failed to submit emergency override", error);
            alert("Failed to submit emergency override");
        }
    };

    // ---------------- ROUTING LOGIC ----------------

    if (!user) {
        // MODIFIED: Toggle between Landing Page and Login
        if (showLogin) {
            return <Login onLogin={handleLogin} />;
        }
        return <LandingPage onLoginClick={() => setShowLogin(true)} />;
    }

    if (role === "ADMIN") {
        return (
            <div className="flex h-screen w-screen bg-sand overflow-hidden font-sans text-navy">
                {/* ---------------- ADMIN SIDEBAR (Floating Aesthetic) ---------------- */}
                <aside className="w-96 bg-white/40 flex flex-col z-20 flex-shrink-0 relative transition-all duration-300 border-r border-tan/30">
                    {/* Header */}
                    <div className="pl-10 pr-8 py-9 flex items-center gap-4">
                        <div className="bg-navy p-2.5 rounded-2xl text-white shadow-lg shadow-navy/20">
                            <ShieldAlert size={22} />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-navy leading-none tracking-tight">SafeScript</h1>
                            <p className="text-[11px] text-navy/60 font-bold tracking-widest uppercase mt-1.5">Admin Console</p>
                        </div>
                    </div>

                    {/* Navigation Pills */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar px-6 space-y-2 py-4">
                        <div className="px-4 pb-3 text-[10px] font-bold text-navy/50 uppercase tracking-widest opacity-50 pl-6">Main Menu</div>

                        <button
                            onClick={() => setActiveTab('DASHBOARD')}
                            className={`w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex items-center gap-4 ${activeTab === 'DASHBOARD' ? 'bg-white shadow-lg shadow-tan/20 text-navy scale-[1.02]' : 'text-navy/60 hover:bg-white/40 hover:text-navy'}`}
                        >
                            <LayoutDashboard size={20} className={activeTab === 'DASHBOARD' ? 'text-navy' : 'group-hover:text-navy transition-colors'} />
                            <div>
                                <div className="font-bold text-[15px]">Dashboard</div>
                            </div>
                        </button>

                        <button
                            onClick={() => setActiveTab('ANALYTICS')}
                            className={`w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex items-center gap-4 ${activeTab === 'ANALYTICS' ? 'bg-white shadow-lg shadow-tan/20 text-navy scale-[1.02]' : 'text-navy/60 hover:bg-white/40 hover:text-navy'}`}
                        >
                            <Activity size={20} className={activeTab === 'ANALYTICS' ? 'text-navy' : 'group-hover:text-navy transition-colors'} />
                            <div>
                                <div className="font-bold text-[15px]">Safety Analytics</div>
                                <div className="text-[11px] font-medium text-navy/60 mt-0.5">Risk Telemetry</div>
                            </div>
                        </button>

                        <button
                            onClick={() => setActiveTab('SETTINGS')}
                            className={`w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex items-center gap-4 ${activeTab === 'SETTINGS' ? 'bg-white shadow-md text-navy' : 'text-navy/60 hover:bg-white/40 hover:text-navy'}`}
                        >
                            <Settings size={20} className="group-hover:text-navy transition-colors" />
                            <div>
                                <div className="font-bold text-[15px]">System Settings</div>
                                <div className="text-[11px] font-medium text-navy/40 mt-0.5 group-hover:text-navy/60 transition-colors">Configuration</div>
                            </div>
                        </button>

                        <button
                            onClick={() => setActiveTab('LOGS')}
                            className={`w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex items-center gap-4 ${activeTab === 'LOGS' ? 'bg-white shadow-md text-navy' : 'text-navy/60 hover:bg-white/40 hover:text-navy'}`}
                        >
                            <ShieldAlert size={20} className="group-hover:text-navy transition-colors" />
                            <div>
                                <div className="font-bold text-[15px]">Security Logs</div>
                                <div className="text-[11px] font-medium text-navy/40 mt-0.5 group-hover:text-navy/60 transition-colors">Audit Trails</div>
                            </div>
                        </button>
                    </div>

                    {/* Minimal User Footer */}
                    <div className="px-8 pb-8 pt-2">
                        <div className="p-2 pl-3 pr-2 bg-white rounded-full shadow-sm border border-tan/30 flex items-center justify-between">
                            <div className="flex items-center gap-3 flex-1 overflow-hidden">
                                <div className="w-9 h-9 bg-coastal rounded-full flex items-center justify-center text-xs font-bold text-navy flex-shrink-0">
                                    {(user?.name || 'A').charAt(0)}
                                </div>
                                <div className="overflow-hidden">
                                    <div className="text-xs font-bold text-navy truncate">{user?.name || 'Admin'}</div>
                                    <div className="text-[10px] text-navy/60 truncate">Administrator</div>
                                </div>
                            </div>
                            <button
                                onClick={handleLogout}
                                className="w-9 h-9 flex items-center justify-center rounded-full text-navy/40 hover:bg-blush hover:text-white transition-colors flex-shrink-0"
                                title="Logout"
                            >
                                <LogOut size={16} />
                            </button>
                        </div>
                    </div>
                </aside>

                {/* ---------------- MAIN CANVAS (Fluid) ---------------- */}
                <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-sand relative">
                    {/* Soft Gradient Blob */}
                    <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-gradient-to-b from-coastal/60 to-transparent rounded-full filter blur-3xl -z-10 opacity-60 pointer-events-none"></div>

                    <div className="flex-1 overflow-auto p-12 bg-[#FBF9F6]">
                        {activeTab === 'DASHBOARD' && <AdminDashboard token={sessionToken} />}
                        {activeTab === 'ANALYTICS' && <AnalyticsDashboard token={sessionToken} />}
                        {activeTab === 'LOGS' && <SecurityLogs token={sessionToken} />}
                        {activeTab === 'SETTINGS' && <SystemSettings token={sessionToken} />}
                    </div>
                </main>
            </div>
        );
    }

    if (role === "PATIENT") {
        return (
            <div className="flex h-screen w-screen bg-sand overflow-hidden font-sans text-navy">
                {/* ---------------- PATIENT SIDEBAR ---------------- */}
                <aside className="w-96 bg-white/40 flex flex-col z-20 flex-shrink-0 relative transition-all duration-300 border-r border-tan/30">
                    {/* Header */}
                    <div className="pl-10 pr-8 py-9 flex items-center gap-4">
                        <div className="bg-navy p-2.5 rounded-2xl text-white shadow-lg shadow-navy/20">
                            <HeartPulse size={22} />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-navy leading-none tracking-tight">SafeScript</h1>
                            <p className="text-[11px] text-navy/60 font-bold tracking-widest uppercase mt-1.5">Patient Portal</p>
                        </div>
                    </div>

                    {/* Patient Navigation */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar px-6 space-y-2 py-4">
                        <div className="px-4 pb-3 text-[10px] font-bold text-navy/50 uppercase tracking-widest opacity-50 pl-6">My Health</div>

                        <button className="w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex items-center gap-4 bg-white shadow-lg shadow-tan/20 text-navy scale-[1.02]">
                            <Activity size={20} className="text-navy" />
                            <div>
                                <div className="font-bold text-[15px]">Overview</div>
                                <div className="text-[11px] font-medium text-navy/60 mt-0.5">Active Prescriptions</div>
                            </div>
                        </button>

                        <button className="w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex items-center gap-4 hover:bg-white hover:shadow-md hover:shadow-tan/20 text-navy/60 hover:text-navy">
                            <Calendar size={20} className="group-hover:text-navy transition-colors" />
                            <div>
                                <div className="font-bold text-[15px]">Appointments</div>
                                <div className="text-[11px] font-medium text-navy/40 mt-0.5 group-hover:text-navy/60 transition-colors">Upcoming Visits</div>
                            </div>
                        </button>
                    </div>

                    {/* Minimal User Footer */}
                    <div className="px-8 pb-8 pt-2">
                        <div className="p-2 pl-3 pr-2 bg-white rounded-full shadow-sm border border-tan/30 flex items-center justify-between">
                            <div className="flex items-center gap-3 flex-1 overflow-hidden">
                                <div className="w-9 h-9 bg-coastal rounded-full flex items-center justify-center text-xs font-bold text-navy flex-shrink-0">
                                    {(user?.name || 'P').charAt(0)}
                                </div>
                                <div className="overflow-hidden">
                                    <div className="text-xs font-bold text-navy truncate">{user?.name || 'Patient'}</div>
                                    <div className="text-[10px] text-navy/60 truncate">Patient</div>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <NotificationBell doctorId={user.id} /> {/* Reusing notification bell for patients too if appropriate, or generic */}
                                <button
                                    onClick={handleLogout}
                                    className="w-9 h-9 flex items-center justify-center rounded-full text-navy/40 hover:bg-blush hover:text-white transition-colors flex-shrink-0"
                                    title="Logout"
                                >
                                    <LogOut size={16} />
                                </button>
                            </div>
                        </div>
                    </div>
                </aside>

                {/* ---------------- MAIN CANVAS (Fluid) ---------------- */}
                <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-sand relative">
                    {/* Soft Gradient Blob */}
                    <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-gradient-to-b from-coastal/60 to-transparent rounded-full filter blur-3xl -z-10 opacity-60 pointer-events-none"></div>

                    <div className="flex-1 overflow-auto bg-[#FBF9F6]">
                        <PatientPortal patient={user} onRefresh={refreshData} />
                    </div>
                </main>
            </div>
        );
    }

    if (role === "DOCTOR") {
        return (
            <div className="flex h-screen w-screen bg-sand overflow-hidden font-sans text-navy">
                {/* ---------------- SIDEBAR (Floating Aesthetic) ---------------- */}
                <aside className="w-96 bg-white/40 flex flex-col z-20 flex-shrink-0 relative transition-all duration-300">
                    {/* Header */}
                    <div className="pl-10 pr-8 py-9 flex items-center gap-4">
                        <div className="bg-navy p-2.5 rounded-2xl text-white shadow-lg shadow-navy/20">
                            <ShieldAlert size={22} />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-navy leading-none tracking-tight">SafeScript</h1>
                            <p className="text-[11px] text-navy/60 font-bold tracking-widest uppercase mt-1.5">Clinical AI</p>
                        </div>
                    </div>

                    {/* Navigation Tabs (Doctor) */}
                    <div className="px-6 mb-2 grid grid-cols-2 gap-2">
                        <button
                            onClick={() => setDoctorTab("PATIENTS")}
                            className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${doctorTab === "PATIENTS" ? "bg-navy text-white shadow-lg" : "text-navy/40 hover:bg-white/50"}`}
                        >
                            Patients
                        </button>
                        <button
                            onClick={() => setDoctorTab("LAB")}
                            className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${doctorTab === "LAB" ? "bg-navy text-white shadow-lg" : "text-navy/40 hover:bg-white/50"}`}
                        >
                            Lab
                        </button>
                    </div>

                    {/* Search Pill */}
                    <div className="px-8 mb-4">
                        <div className="relative group">
                            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-navy/40 group-focus-within:text-navy transition-colors" size={18} />
                            <input
                                type="text"
                                placeholder="Search patients..."
                                className="w-full pl-12 pr-4 py-3.5 bg-white shadow-sm border-none rounded-full text-sm focus:ring-2 focus:ring-coastal outline-none transition-all placeholder-navy/40 font-medium text-navy"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Hospital Filter */}
                    {hospitals.length > 1 && (
                        <div className="px-8 mb-4">
                            <CustomSelect
                                options={[
                                    { value: "ALL", label: `All Hospitals (${patients.length})` },
                                    ...hospitals.map(h => ({
                                        value: h.name,
                                        label: `${h.name.split(' ')[0]} (${h.doctorCount} docs)`
                                    }))
                                ]}
                                value={selectedHospital}
                                onChange={setSelectedHospital}
                                placeholder="Select Hospital"
                                icon={Building2}
                            />
                        </div>
                    )}

                    {/* Register Patient Button */}
                    <div className="px-8 mb-6">
                        <button
                            onClick={() => setShowRegisterModal(true)}
                            className="w-full py-3 px-4 bg-gradient-to-r from-navy to-gray-800 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-navy/20 transition-all transform active:scale-95 flex items-center justify-center gap-2"
                        >
                            <UserPlus size={18} />
                            Register New Patient
                        </button>
                    </div>

                    {/* Patient List (Floating Pills) */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar px-6 space-y-2 py-4">
                        <div className="px-4 pb-3 text-[10px] font-bold text-navy/50 uppercase tracking-widest opacity-50 pl-6">Active Directory</div>
                        {filteredPatients.length > 0 ? (
                            filteredPatients.map(patient => (
                                <button
                                    key={patient.id}
                                    onClick={() => {
                                        setSelectedPatient(patient);
                                        setAlerts(null);
                                        setSafetyBreakdown(null);
                                        setSuccessMsg("");
                                        setSelectedMedicineId("");
                                    }}
                                    className={`w-full text-left px-6 py-4 rounded-[1.2rem] transition-all duration-300 group relative flex justify-between items-center ${selectedPatient?.id === patient.id
                                        ? 'bg-white shadow-lg shadow-tan/20 text-navy scale-[1.02]'
                                        : 'hover:bg-white hover:shadow-md hover:shadow-tan/10 text-navy/60 hover:text-navy'
                                        }`}
                                >
                                    <div>
                                        <div className="font-bold text-[15px]">{patient.name}</div>
                                        <div className={`text-[11px] font-medium mt-1 ${selectedPatient?.id === patient.id ? 'text-cyan-500' : 'text-gray-400'}`}>
                                            #{patient.id.toString().slice(-4)}
                                        </div>
                                    </div>
                                    {patient.admissionStatus === "ADMITTED" && (
                                        <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-sm ring-2 ring-rose-100" title={`Admitted: ${patient.currentLocation}`}></div>
                                    )}
                                </button>
                            ))
                        ) : (
                            <div className="text-center py-12 text-navy/30">
                                <p className="text-sm">No patients found.</p>
                            </div>
                        )}
                    </div>

                    {/* Minimal User Footer */}
                    <div className="px-8 pb-8 pt-2">
                        <div className="p-2 pl-3 pr-2 bg-white rounded-full shadow-sm border border-gray-100/50 flex items-center justify-between">
                            <button
                                onClick={() => setShowStats(true)}
                                className="flex items-center gap-3 rounded-lg transition-colors flex-1 text-left"
                            >
                                <div className="w-9 h-9 bg-coastal rounded-full flex items-center justify-center text-xs font-bold text-navy">
                                    {(user?.name || 'D').charAt(0)}
                                </div>
                                <div className="overflow-hidden">
                                    <div className="text-xs font-bold text-navy truncate">{user?.name || 'Doctor'}</div>
                                    <div className="text-[10px] text-navy/60 truncate">{user?.specialty || 'Physician'}</div>
                                </div>
                            </button>
                            <button
                                onClick={() => setShowStats(true)}
                                className="w-9 h-9 flex items-center justify-center rounded-full text-navy/40 hover:bg-coastal hover:text-navy transition-colors"
                                title="View Statistics"
                            >
                                <Activity size={16} />
                            </button>

                            {/* Notification Bell */}
                            <NotificationBell doctorId={user.id} />

                            <button
                                onClick={handleLogout}
                                className="w-9 h-9 flex items-center justify-center rounded-full text-navy/40 hover:bg-blush hover:text-white transition-colors"
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                            </button>
                        </div>
                    </div>
                </aside>

                {/* ---------------- MAIN CANVAS (Fluid) ---------------- */}
                <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-sand relative">
                    {/* Soft Gradient Blob */}
                    <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-gradient-to-b from-coastal/60 to-transparent rounded-full filter blur-3xl -z-10 opacity-60 pointer-events-none"></div>

                    {doctorTab === "LAB" ? (
                        <MedicineDeconstructor />
                    ) : selectedPatient ? (
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                            <div className="max-w-6xl mx-auto p-10 lg:p-14">
                                {/* Large Fluid Header */}
                                <div className="flex justify-between items-end mb-16">
                                    <div>
                                        <div className="flex items-center gap-4 mb-1">
                                            <h2 className="text-5xl font-extrabold text-gray-900 tracking-tight">{selectedPatient.name}</h2>
                                        </div>
                                        <div className="flex gap-6 text-sm text-gray-400 font-medium mt-4">
                                            <span className="flex items-center gap-2"><Calendar size={14} className="text-gray-300" />Born {new Date(selectedPatient.dateOfBirth).toLocaleDateString()}</span>
                                            <span className="flex items-center gap-2"><Activity size={14} className="text-cyan-400" />Kidney: {selectedPatient.kidneyFunction}</span>
                                            <span className="flex items-center gap-2"><Activity size={14} className="text-indigo-400" />Liver: {selectedPatient.liverFunction}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4">
                                        <button
                                            onClick={togglePatientStatus}
                                            className={`px-4 py-2 rounded-full text-xs font-bold tracking-wider uppercase transition-all hover:opacity-80 ${selectedPatient.admissionStatus === "ADMITTED"
                                                ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                                                : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                                                }`}
                                        >
                                            {selectedPatient.admissionStatus === "ADMITTED" ? `Inpatient • ${selectedPatient.currentLocation}` : "Outpatient"}
                                        </button>
                                        <button
                                            onClick={() => setShowDischargeModal(true)}
                                            className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-50 text-gray-400 hover:bg-cyan-50 hover:text-cyan-600 transition-colors"
                                            title="Manage Details"
                                        >
                                            <Settings size={16} />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-12 gap-12">
                                    {/* Timeline Flow (Left) */}
                                    <div className="col-span-12 lg:col-span-7 pb-20">
                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-8 pl-1">Clinical Timeline</h3>

                                        <div className="relative border-l-2 border-gray-100/80 ml-3 space-y-12">
                                            {/* Active Meds */}
                                            {selectedPatient.prescriptions?.filter(p => p.status === "ACTIVE").map(p => (
                                                <div key={p.id} className="pl-8 relative group">
                                                    {/* Timeline Dot */}
                                                    <div className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-white border-4 border-cyan-500 shadow-sm z-10"></div>

                                                    <div className="transition-all duration-300 hover:translate-x-1">
                                                        <div className="flex justify-between items-baseline">
                                                            <h4 className="text-xl font-bold text-gray-900">{p.medicine?.name}</h4>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs font-bold text-gray-500 bg-gray-100 px-3 py-1 rounded-full flex items-center gap-1">
                                                                    <Building2 size={12} />
                                                                    {p.doctor?.hospital?.split(' ')[0] || 'Unknown'}
                                                                </span>
                                                                <span className="text-xs font-bold text-cyan-600 bg-cyan-50 px-2 py-1 rounded-full">{p.doctor?.name}</span>
                                                            </div>
                                                        </div>
                                                        <p className="text-sm text-gray-500 mt-1 leading-relaxed">{p.reason || "Prescribed for general care"}</p>

                                                        {/* Dosage, Frequency, Duration */}
                                                        {(p.dosage || p.frequency || p.duration) && (
                                                            <div className="flex items-center gap-2 mt-2">
                                                                {p.dosage && (
                                                                    <span className="text-xs font-bold text-purple-600 bg-purple-50 px-2 py-1 rounded-full">
                                                                        {p.dosage}
                                                                    </span>
                                                                )}
                                                                {p.frequency && (
                                                                    <span className="text-xs font-semibold text-gray-500">
                                                                        • {p.frequency}
                                                                    </span>
                                                                )}
                                                                {p.duration && (
                                                                    <span className="text-xs font-semibold text-gray-500">
                                                                        • {p.duration} days
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}

                                                        <div className="text-xs text-gray-400 mt-2 font-medium flex items-center gap-1">
                                                            <Calendar size={10} />
                                                            Started {new Date(p.startDate).toLocaleDateString()}
                                                            {p.endDate && (
                                                                <span className="ml-2">• Ends {new Date(p.endDate).toLocaleDateString()}</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}

                                            {/* Spacer for Empty Active */}
                                            {selectedPatient.prescriptions?.filter(p => p.status === "ACTIVE").length === 0 && (
                                                <div className="pl-8 text-sm text-gray-300 italic">No active medications recorded.</div>
                                            )}

                                            {/* Past Meds (Faded) */}
                                            {selectedPatient.prescriptions?.filter(p => p.status !== "ACTIVE").length > 0 && (
                                                <div className="pt-8 opacity-40 hover:opacity-100 transition-opacity duration-500">
                                                    <div className="absolute -left-[5px] top-[calc(100%-2rem)] w-2 h-2 rounded-full bg-gray-200"></div>
                                                    <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-6 pl-8">History</h3>
                                                    {selectedPatient.prescriptions?.filter(p => p.status !== "ACTIVE").map(p => (
                                                        <div key={p.id} className="pl-8 mb-6 relative">
                                                            <div className="absolute -left-[5px] top-2 w-2 h-2 rounded-full bg-gray-200"></div>
                                                            <div className="flex items-center gap-3">
                                                                <span className="text-md font-medium text-gray-600 line-through decoration-gray-300">{p.medicine?.name}</span>
                                                                <span className="text-[10px] bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full uppercase">{p.status}</span>
                                                            </div>
                                                            <div className="text-xs text-gray-400 mt-1">{new Date(p.startDate).toLocaleDateString()} — {p.endDate ? new Date(p.endDate).toLocaleDateString() : "Stopped"}</div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Action Panel (Right - Floating Glass) */}
                                    <div className="col-span-12 lg:col-span-5 relative">
                                        <div className="sticky top-4 max-h-[calc(100vh-2rem)] max-h-[calc(100dvh-2rem)] min-h-0 overflow-y-auto overscroll-contain">
                                            <div className="bg-white/80 backdrop-blur-xl p-5 sm:p-8 rounded-[2rem] shadow-2xl shadow-cyan-900/10 border border-white/50 relative overflow-hidden">
                                                {/* Decor */}
                                                <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-400/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>

                                                <h3 className="text-xl font-bold text-gray-900 mb-2 relative z-10">Prescriber Engine</h3>
                                                <p className="text-sm text-gray-500 mb-8 relative z-10">AI-assisted interactions check.</p>

                                                <div className="space-y-6 relative z-10">
                                                    <div className="relative z-20">
                                                        <CustomSelect
                                                            options={medicines.map(med => ({
                                                                value: med.id,
                                                                label: med.name
                                                            }))}
                                                            value={selectedMedicineId}
                                                            onChange={(val) => {
                                                                setSelectedMedicineId(val);
                                                                setSuccessMsg("");
                                                                setAlerts(null);
                                                                setSafetyBreakdown(null);
                                                            }}
                                                            placeholder="Select Medication..."
                                                        />
                                                    </div>

                                                    {/* Dosage Input */}
                                                    <div>
                                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Dosage</label>
                                                        <input
                                                            type="text"
                                                            className="w-full p-4 bg-gray-50/80 border-none rounded-2xl text-gray-800 font-medium hover:bg-gray-100 transition-colors focus:ring-2 focus:ring-cyan-500/20 outline-none"
                                                            placeholder="e.g., 500mg, 10mg"
                                                            value={dosage}
                                                            onChange={(e) => setDosage(e.target.value)}
                                                        />
                                                    </div>

                                                    {/* Frequency Dropdown */}
                                                    <div className="relative">
                                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Frequency</label>
                                                        <select
                                                            className="w-full p-4 pl-5 bg-gray-50/80 border-none rounded-2xl text-gray-800 font-medium appearance-none cursor-pointer hover:bg-gray-100 transition-colors focus:ring-2 focus:ring-cyan-500/20 outline-none"
                                                            value={frequency}
                                                            onChange={(e) => setFrequency(e.target.value)}
                                                        >
                                                            <option value="Once daily">Once daily</option>
                                                            <option value="Twice daily">Twice daily</option>
                                                            <option value="Three times daily">Three times daily</option>
                                                            <option value="Every 4-6 hours">Every 4-6 hours</option>
                                                            <option value="As needed">As needed</option>
                                                        </select>
                                                        <div className="absolute right-5 top-[58%] -translate-y-1/2 pointer-events-none text-gray-400">
                                                            <ChevronDown size={16} />
                                                        </div>
                                                    </div>

                                                    {/* Duration Input */}
                                                    <div>
                                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Duration (days)</label>
                                                        <input
                                                            type="number"
                                                            className="w-full p-4 bg-gray-50/80 border-none rounded-2xl text-gray-800 font-medium hover:bg-gray-100 transition-colors focus:ring-2 focus:ring-cyan-500/20 outline-none"
                                                            placeholder="e.g., 7, 14, 30"
                                                            value={duration}
                                                            onChange={(e) => setDuration(e.target.value)}
                                                            min="1"
                                                        />
                                                    </div>

                                                    {successMsg === "Safe to Prescribe" ? (
                                                        <button
                                                            onClick={() => handleConfirmPrescribe(false)}
                                                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-4 rounded-2xl shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 transform hover:scale-[1.02] active:scale-[0.98]"
                                                        >
                                                            <Check size={20} /> Confirm & Sign
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={handleCheckSafety}
                                                            disabled={!selectedMedicineId}
                                                            className="w-full bg-gray-900 hover:bg-black text-white font-bold py-4 rounded-2xl shadow-xl transition-all disabled:opacity-20 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                                        >
                                                            Check Interactions
                                                        </button>
                                                    )}

                                                    {/* Alerts Area */}
                                                    <div className="mt-4">
                                                        {alerts && alerts.map((alert, idx) => (
                                                            <AlertCard
                                                                key={idx}
                                                                breakdown={[{ name: alert.medicine, status: "WARNING", interactions: [{ conflict: "ALLERGY", reason: alert.reason, source: "Allergy DB" }] }]}
                                                                medicineName={medicines.find(m => m.id === selectedMedicineId)?.name}
                                                                onCancel={() => setAlerts(null)}
                                                                onEmergency={() => setShowEmergencyModal(true)}
                                                                onOverride={() => handleConfirmPrescribe(true)}
                                                            />
                                                        ))}

                                                        {safetyBreakdown && (
                                                            <AlertCard
                                                                breakdown={safetyBreakdown}
                                                                medicineName={medicines.find(m => m.id === selectedMedicineId)?.name}
                                                                onCancel={() => { setSafetyBreakdown(null); setSuccessMsg(""); }}
                                                                onConfirm={() => handleConfirmPrescribe(false)}
                                                                onFeedback={() => {
                                                                    setActiveAlert({
                                                                        medicine: medicines.find(m => m.id === selectedMedicineId)?.name,
                                                                        isSafeOverride: safetyBreakdown.every(i => i.status !== "REVIEW_REQUIRED"),
                                                                        isUnverified: safetyBreakdown.some(i => i.status === "REVIEW_REQUIRED"),
                                                                        severity: safetyBreakdown[0]?.status || "WARNING"
                                                                    });
                                                                    setShowFeedbackModal(true);
                                                                }}
                                                                onOverride={() => {
                                                                    setActiveAlert({
                                                                        medicine: medicines.find(m => m.id === selectedMedicineId)?.name,
                                                                        isUnverified: safetyBreakdown.some(i => i.status === "REVIEW_REQUIRED"),
                                                                        severity: safetyBreakdown[0]?.status || "WARNING"
                                                                    });
                                                                    setShowFeedbackModal(true);
                                                                }}
                                                                onEmergency={() => setShowEmergencyModal(true)}
                                                            />
                                                        )}

                                                        {successMsg && !safetyBreakdown && (
                                                            <div className="bg-emerald-50/50 backdrop-blur text-emerald-700 p-4 rounded-2xl text-center text-sm font-bold border border-emerald-100 animate-in fade-in slide-in-from-bottom-2 flex items-center justify-center gap-2">
                                                                <CheckCircle size={18} /> {successMsg}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-300 select-none bg-dots-pattern">
                            <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mb-6 shadow-inner">
                                <Search size={32} className="opacity-20" />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-300 tracking-tight">Select a Patient</h2>
                        </div>
                    )
                    }
                </main >

                {/* MODALS RENDERED HERE */}
                {
                    showFeedbackModal && (
                        <FeedbackModal
                            alert={activeAlert}
                            onClose={() => setShowFeedbackModal(false)}
                            onSubmit={handleFeedbackSubmit}
                        />
                    )
                }
                {
                    showStats && (
                        <DoctorStatsModal
                            doctor={user}
                            onClose={() => setShowStats(false)}
                        />
                    )
                }
                {
                    showDischargeModal && selectedPatient && (
                        <DischargeModal
                            patient={selectedPatient}
                            onClose={() => setShowDischargeModal(false)}
                            onUpdate={() => {
                                fetch('http://localhost:3000/patients')
                                    .then(res => res.json())
                                    .then(data => {
                                        setPatients(data);
                                        const updated = data.find(p => p.id === selectedPatient.id);
                                        if (updated) setSelectedPatient(updated);
                                    });
                            }}
                        />
                    )
                }
                {
                    showEmergencyModal && selectedPatient && (
                        <EmergencyOverrideModal
                            patient={selectedPatient}
                            medicine={medicines.find(m => m.id === selectedMedicineId)?.name}
                            token={sessionToken}
                            onClose={() => setShowEmergencyModal(false)}
                            onSubmit={handleEmergencyOverride}
                        />
                    )
                }

                {/* Register Patient Modal */}
                {
                    showRegisterModal && (
                        <RegisterPatientModal
                            hospitals={hospitals}
                            onClose={() => setShowRegisterModal(false)}
                            onSubmit={handleRegisterPatient}
                        />
                    )
                }
            </div >
        );
    }

    // Fallback
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100 flex-col gap-4">
            <div className="text-xl font-bold text-red-600">⚠️ Error: Unknown User Role</div>
            <p>Role detected: {role || "None"}</p>
            <button onClick={handleLogout} className="bg-blue-600 text-white px-6 py-2 rounded shadow">Reset & Logout</button>
        </div>
    );
}

export default App;
