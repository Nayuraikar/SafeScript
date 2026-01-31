import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';

export default function EmergencyOverrideModal({ patient, medicine, safetyBreakdown, doctorId, onClose, onSubmit }) {
    const [justification, setJustification] = useState('');
    const [patientCondition, setPatientCondition] = useState('Life-threatening');
    const [alternatives, setAlternatives] = useState('');

    const handleSubmit = () => {
        if (!justification.trim()) {
            alert('Justification is required for emergency override');
            return;
        }

        onSubmit({
            justification,
            patientCondition,
            alternativesConsidered: alternatives
        });
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden">

                {/* Header */}
                <div className="bg-blush/20 border-b-4 border-blush p-6">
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
                <div className="p-6 space-y-6 max-h-[60vh] overflow-y-auto">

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

                    {/* Warning Summary */}
                    {safetyBreakdown && (
                        <div className="bg-yellow-50 border-l-4 border-yellow-500 p-4 rounded-r-xl">
                            <p className="text-sm font-bold text-yellow-900 mb-2">Active Safety Warnings:</p>
                            <ul className="text-xs text-yellow-800 space-y-1">
                                {safetyBreakdown.filter(item => item.status !== 'SAFE').map((item, idx) => (
                                    <li key={idx}>• {item.name}: {item.interactions.length} interaction(s)</li>
                                ))}
                            </ul>
                        </div>
                    )}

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
                            placeholder="Explain why this medication is critical despite warnings (e.g., 'Patient in anaphylactic shock, only available antibiotic...')"
                            className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-red-500 focus:outline-none font-medium min-h-[100px]"
                        />
                    </div>

                    {/* Alternatives Considered */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">
                            Alternatives Considered (Optional)
                        </label>
                        <textarea
                            value={alternatives}
                            onChange={(e) => setAlternatives(e.target.value)}
                            placeholder="What other medications or approaches were evaluated? (e.g., 'Tried Azithromycin - patient allergic. Cephalosporin unavailable...')"
                            className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-gray-300 focus:outline-none font-medium min-h-[80px]"
                        />
                    </div>

                    {/* Warning Notice */}
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                        <p className="text-xs text-red-800 font-bold mb-2">⚠️ EMERGENCY PROTOCOL</p>
                        <ul className="text-xs text-red-700 space-y-1">
                            <li>• This request will be logged and reviewed by a supervisor</li>
                            <li>• You accept full responsibility for patient outcomes</li>
                            <li>• Prescription will be marked as "EMERGENCY OVERRIDE"</li>
                            <li>• Patient monitoring protocol will be automatically escalated</li>
                        </ul>
                    </div>
                </div>

                {/* Footer */}
                <div className="bg-gray-50 p-6 flex justify-end gap-3 border-t border-gray-200">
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
                        Submit Emergency Override
                    </button>
                </div>
            </div>
        </div>
    );
}
