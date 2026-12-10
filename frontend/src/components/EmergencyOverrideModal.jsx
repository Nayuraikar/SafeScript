import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, ShieldCheck, Activity, BrainCircuit } from 'lucide-react';

export default function EmergencyOverrideModal({ patient, medicine, token, onClose, onSubmit }) {
    const [justification, setJustification] = useState('');
    const [patientCondition, setPatientCondition] = useState('Life-threatening');
    const alternatives = '';

    // AI Analysis State
    const [analyzing, setAnalyzing] = useState(false);
    const [aiResult, setAiResult] = useState(null); // { score, confidence, factors }

    const runAiAnalysis = useCallback(async () => {
        setAnalyzing(true);
        try {
            const res = await fetch('http://localhost:3000/analyze-override', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ justification, patientCondition })
            });
            const data = await res.json();
            setAiResult(data);
        } catch (err) {
            console.error("AI Check failed", err);
        } finally {
            setAnalyzing(false);
        }
    }, [token, justification, patientCondition]);

    // Debounced Analysis Trigger
    useEffect(() => {
        const timer = setTimeout(() => {
            runAiAnalysis();
        }, 800);

        return () => clearTimeout(timer);
    }, [runAiAnalysis]);

    const handleSubmit = () => {
        if (!justification.trim()) {
            alert('Justification is required for emergency override');
            return;
        }

        onSubmit({
            justification,
            patientCondition,
            alternativesConsidered: alternatives,
            aiScore: aiResult?.score
        });
    };

    const getScoreColor = (score) => {
        if (score >= 80) return 'text-green-600 bg-green-50 border-green-200';
        if (score >= 50) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
        return 'text-red-600 bg-red-50 border-red-200';
    };

    const getProgressColor = (score) => {
        if (score >= 80) return 'bg-green-500';
        if (score >= 50) return 'bg-yellow-500';
        return 'bg-red-500';
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="bg-blush/20 border-b-4 border-blush p-6 shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="bg-blush/20 p-3 rounded-full">
                            <AlertTriangle size={32} className="text-navy" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-extrabold text-navy">Emergency Override Request</h2>
                            <p className="text-sm text-navy/70 font-medium mt-1">
                                This will override safety warnings and require supervisor review
                            </p>
                        </div>
                    </div>
                </div>

                {/* Body */}
                <div className="p-6 space-y-6 overflow-y-auto flex-1">

                    {/* Patient & Medicine Info */}
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <p className="text-gray-500 font-semibold">Patient</p>
                                <p className="text-gray-900 font-bold">{patient?.name || 'Unknown'}</p>
                            </div>
                            <div>
                                <p className="text-gray-500 font-semibold">Medication</p>
                                <p className="text-gray-900 font-bold">{medicine || 'Unknown'}</p>
                            </div>
                        </div>
                    </div>

                    {/* Patient Condition */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">
                            Patient Condition <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={patientCondition}
                            onChange={(e) => setPatientCondition(e.target.value)}
                            className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-red-500 focus:outline-none font-medium"
                        >
                            <option value="Life-threatening">Life-threatening - Immediate risk of death</option>
                            <option value="Critical">Critical - Requires urgent intervention</option>
                            <option value="Urgent">Urgent - Cannot wait for alternative</option>
                        </select>
                    </div>

                    {/* Justification */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">
                            Medical Justification <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            value={justification}
                            onChange={(e) => setJustification(e.target.value)}
                            placeholder="Explain why this medication is critical despite warnings..."
                            className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-red-500 focus:outline-none font-medium min-h-[100px]"
                        />
                    </div>

                    {/* AI Safety Confidence Meter */}
                    <div className="border border-gray-200 rounded-xl p-5 bg-white shadow-sm relative overflow-hidden">
                        <div className="flex justify-between items-center mb-3">
                            <div className="flex items-center gap-2">
                                <BrainCircuit size={20} className="text-navy/60" />
                                <h3 className="text-sm font-extrabold text-navy">AI Safety Probability</h3>
                            </div>
                            {analyzing && <span className="text-xs font-bold text-navy/40 animate-pulse">ANALYZING PRUDENCE...</span>}
                        </div>

                        {aiResult ? (
                            <div className="space-y-3">
                                {/* Meter */}
                                <div className="h-4 w-full bg-gray-100 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-1000 ease-out ${getProgressColor(aiResult.score)}`}
                                        style={{ width: `${aiResult.score}%` }}
                                    ></div>
                                </div>

                                <div className="flex justify-between items-end">
                                    <span className={`px-3 py-1 rounded-lg text-xs font-bold border ${getScoreColor(aiResult.score)}`}>
                                        {aiResult.confidence} Confidence ({aiResult.score}%)
                                    </span>
                                </div>

                                {/* Factors */}
                                <div className="flex flex-wrap gap-2 mt-2">
                                    {aiResult.factors.map((f, i) => (
                                        <span key={i} className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-1 rounded-md">
                                            {f.name}: <span className={f.impact.startsWith('+') ? 'text-green-600' : 'text-red-600'}>{f.impact}</span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ) : analyzing ? (
                            <div className="bg-gray-50 h-12 rounded-lg flex items-center justify-center gap-2 text-xs text-navy/50 font-bold animate-pulse">
                                <BrainCircuit size={14} /> Initializing AI Safety Protocols...
                            </div>
                        ) : (
                            <div className="bg-gray-50 h-12 rounded-lg flex items-center justify-center text-xs text-gray-400 font-medium italic">
                                Waiting for analysis...
                            </div>
                        )}
                    </div>

                    {/* Warning Notice */}
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                        <p className="text-xs text-red-800 font-bold mb-2">⚠️ EMERGENCY PROTOCOL</p>
                        <ul className="text-xs text-red-700 space-y-1">
                            <li>• You accept full responsibility for patient outcomes</li>
                            <li>• Prescription will be marked as "EMERGENCY OVERRIDE"</li>
                        </ul>
                    </div>
                </div>

                {/* Footer */}
                <div className="bg-gray-50 p-6 flex justify-end gap-3 border-t border-gray-200 shrink-0">
                    <button
                        onClick={onClose}
                        className="px-6 py-3 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        className="px-6 py-3 bg-blush hover:bg-blush/90 text-navy font-bold rounded-xl shadow-lg transition-all transform active:scale-95 border border-blush/50"
                    >
                        Confirm Override
                    </button>
                </div>
            </div>
        </div>
    );
}
