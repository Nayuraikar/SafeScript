import React, { useState } from 'react';
import { X, ArrowRightLeft, LogOut, Hospital, CheckCircle2, ClipboardList } from 'lucide-react';

export default function DischargeModal({ patient, onClose, onUpdate }) {
  const isOutpatient = patient.admissionStatus === "OUTPATIENT";

  // Set initial tab based on patient status
  const [activeTab, setActiveTab] = useState(isOutpatient ? "ADMIT" : "DISCHARGE");
  const [isLoading, setIsLoading] = useState(false);

  // Discharge State
  const [medsToStop, setMedsToStop] = useState([]);
  const [summary, setSummary] = useState("");

  // Transfer/Admit State
  const [location, setLocation] = useState("");
  const [reason, setReason] = useState("");

  const toggleMedStop = (id) => {
    setMedsToStop(prev =>
      prev.includes(id) ? prev.filter(mid => mid !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    setIsLoading(true);
    const action = activeTab;

    let payload = {};
    if (action === "DISCHARGE") {
      payload = { dischargeSummary: summary, medsToStop };
    } else {
      payload = { location, reason };
    }

    try {
      await fetch('http://localhost:3000/manage-patient-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: patient.id,
          action,
          payload
        })
      });
      onUpdate();
      onClose();
    } catch (err) {
      console.error("Movement failed", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[100] backdrop-blur-md animate-fade-in font-sans">
      <div className="bg-[#f8fafc] rounded-[2rem] shadow-2xl w-[620px] overflow-hidden border border-white/50 relative">

        {/* HEADER - Nova Deep Blue */}
        <div className="bg-navy text-white p-8 relative">
          <button
            onClick={onClose}
            className="absolute top-6 right-6 p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-all"
          >
            <X size={24} />
          </button>

          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-coastal rounded-xl flex items-center justify-center shadow-lg">
              <ArrowRightLeft size={24} className="text-navy" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Patient Movement</h2>
              <p className="text-slate-300 text-sm font-medium uppercase tracking-wider">{patient.name}</p>
            </div>
          </div>

          {/* TAB SYSTEM */}
          {!isOutpatient ? (
            <div className="flex bg-black/20 p-1 rounded-xl gap-1">
              <button
                onClick={() => setActiveTab("DISCHARGE")}
                className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 
                  ${activeTab === "DISCHARGE" ? "bg-coastal text-navy shadow-lg" : "text-white/40 hover:text-white hover:bg-white/5"}`}
              >
                <LogOut size={16} /> Discharge
              </button>
              <button
                onClick={() => setActiveTab("TRANSFER")}
                className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2
                  ${activeTab === "TRANSFER" ? "bg-coastal text-navy shadow-lg" : "text-slate-400 hover:text-white hover:bg-white/5"}`}
              >
                <ArrowRightLeft size={16} /> Transfer
              </button>
            </div>
          ) : (
            <div className="bg-blush/20 border border-blush/30 p-3 rounded-xl flex items-center gap-3">
              <Hospital size={20} className="text-blush" />
              <span className="text-sm font-bold text-blush">Patient is Outpatient: New Admission Required</span>
            </div>
          )}
        </div>

        {/* BODY */}
        <div className="p-8 max-h-[60vh] overflow-y-auto custom-scrollbar">

          {/* ADMIT MODE */}
          {activeTab === "ADMIT" && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Assigned Unit / Ward</label>
                <div className="relative">
                  <Hospital className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    type="text"
                    className="w-full bg-white border border-slate-200 p-4 pl-12 rounded-2xl text-sm focus:border-navy focus:ring-4 focus:ring-navy/5 outline-none transition-all shadow-sm"
                    placeholder="e.g. ICU, General Ward 4B..."
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Admission Protocol Reason</label>
                <textarea
                  className="w-full bg-white border border-slate-200 p-4 rounded-2xl h-32 text-sm focus:border-navy focus:ring-4 focus:ring-navy/5 outline-none transition-all shadow-sm resize-none"
                  placeholder="Clinical indication for hospital admission..."
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* DISCHARGE MODE */}
          {activeTab === "DISCHARGE" && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Clinical Discharge Summary</label>
                <textarea
                  className="w-full bg-white border border-slate-200 p-4 rounded-2xl h-32 text-sm focus:border-navy focus:ring-4 focus:ring-navy/5 outline-none transition-all shadow-sm resize-none"
                  placeholder="Summarize treatment and post-discharge instructions..."
                  value={summary}
                  onChange={e => setSummary(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-center mb-1 ml-1">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Medication Reconciliation</label>
                  <span className="text-[10px] text-blush font-bold bg-blush/10 px-2 py-0.5 rounded border border-blush/20">Select to STOP</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {patient.prescriptions?.filter(p => p.status === "ACTIVE").map(p => (
                    <div
                      key={p.id}
                      onClick={() => toggleMedStop(p.id)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between
                        ${medsToStop.includes(p.id)
                          ? 'bg-blush/10 border-blush/30 ring-2 ring-blush/20'
                          : 'bg-white border-slate-200 hover:border-coastal shadow-sm'}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${medsToStop.includes(p.id) ? 'bg-blush text-white' : 'bg-slate-100 text-slate-500'}`}>
                          <ClipboardList size={20} />
                        </div>
                        <div>
                          <div className="font-bold text-slate-800 text-sm">{p.medicine.name}</div>
                          <div className="text-[10px] text-slate-400 font-medium tracking-wide">{p.doctor.name} • {p.doctor.hospital}</div>
                        </div>
                      </div>
                      {medsToStop.includes(p.id) && <CheckCircle2 size={20} className="text-blush" />}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TRANSFER MODE */}
          {activeTab === "TRANSFER" && (
            <div className="space-y-6 animate-fade-in">
              <div className="bg-blue-50 border border-blue-100 p-4 rounded-2xl text-[11px] text-blue-700 font-medium leading-relaxed">
                Patient will remain in <strong>ADMITTED</strong> status. Medication continuity will be preserved during the transition between clinical units.
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Target Facility / Unit</label>
                <input
                  type="text"
                  className="w-full bg-white border border-slate-200 p-4 rounded-2xl text-sm focus:border-navy focus:ring-4 focus:ring-navy/5 outline-none shadow-sm"
                  placeholder="Enter new ward or external facility name..."
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Transfer Rationale</label>
                <input
                  type="text"
                  className="w-full bg-white border border-slate-200 p-4 rounded-2xl text-sm focus:border-navy focus:ring-4 focus:ring-navy/5 outline-none shadow-sm"
                  placeholder="e.g. Requires specialized cardiac intervention..."
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 font-bold text-sm transition-colors"
          >
            Cancel
          </button>

          <button
            onClick={handleSubmit}
            disabled={isLoading || ((activeTab === "TRANSFER" || activeTab === "ADMIT") && !location)}
            className={`px-8 py-3.5 rounded-2xl font-black text-sm text-navy shadow-xl shadow-navy/10 transition-all active:scale-95 disabled:opacity-30 disabled:grayscale
                ${activeTab === "DISCHARGE" ? "bg-blush/80 hover:bg-blush" : "bg-coastal hover:bg-coastal/80"}
              `}
          >
            {isLoading ? "Synchronizing..." :
              activeTab === "DISCHARGE" ? "Finalize Discharge" :
                activeTab === "ADMIT" ? "Confirm Admission" : "Execute Transfer"}
          </button>
        </div>
      </div>
    </div>
  );
}