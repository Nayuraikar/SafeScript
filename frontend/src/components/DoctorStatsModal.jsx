import React, { useEffect, useState } from 'react';
import { X, Award, Activity, Users, FileText, ClipboardList } from 'lucide-react';

export default function DoctorStatsModal({ doctor, onClose }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`http://localhost:3000/analytics/doctor/${doctor.id}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Analytics request failed (${res.status})`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setStats({
          totalPrescriptions: data.totalPrescriptions || 0,
          uniquePatients: data.uniquePatients || 0,
          activePrescriptions: data.activePrescriptions || 0,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [doctor.id]);

  if (!stats) {
    return (
      <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center z-[100] backdrop-blur-sm font-sans">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center">
          {error ? (
            <>
              <h3 className="text-lg font-bold text-slate-800 mb-2">Stats unavailable</h3>
              <p className="text-sm text-slate-500 mb-4">{error}</p>
              <button onClick={onClose} className="px-4 py-2 bg-slate-800 text-white rounded-lg font-bold">
                Close
              </button>
            </>
          ) : (
            <p className="text-slate-500 font-bold animate-pulse">Loading prescription counts...</p>
          )}
        </div>
      </div>
    );
  }

  return (
    // BACKDROP
    <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center z-[100] backdrop-blur-sm animate-fade-in font-sans">

      {/* MODAL CONTAINER */}
      <div className="bg-[#f8fafc] rounded-2xl shadow-2xl w-[500px] overflow-hidden relative">

        {/* --- CLOSE BUTTON --- */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-50 bg-white/20 hover:bg-white/40 text-white p-2 rounded-full transition-all backdrop-blur-md"
        >
          <X size={24} strokeWidth={2.5} />
        </button>

        {/* --- HEADER --- */}
        <div className="relative bg-gradient-to-r from-[#0891b2] to-[#0284c7] p-8 text-white">
          <div className="flex items-center gap-6 relative z-10">
            <div className="w-20 h-20 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center border border-white/30 shadow-lg">
              <Award size={40} className="text-white" />
            </div>

            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white">{doctor.name}</h2>
              <div className="flex items-center gap-2 mt-2">
                <span className="bg-white/90 text-[#0891b2] text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                  {doctor.specialty || 'Clinician'}
                </span>
                <span className="bg-emerald-400/20 border border-emerald-200 text-emerald-50 text-[10px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
                  ● Active
                </span>
              </div>
              {doctor.hospital && (
                <p className="text-xs text-white/80 mt-2">{doctor.hospital}</p>
              )}
            </div>
          </div>

          <div className="absolute right-0 bottom-0 opacity-10 transform translate-y-1/4 translate-x-1/4">
            <Activity size={200} />
          </div>
        </div>

        {/* --- STATS BODY --- */}
        <div className="p-8">
          <div className="grid grid-cols-3 gap-4 mb-6">

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col items-center justify-center hover:border-[#0891b2] transition-colors group">
              <div className="mb-2 p-2 bg-blue-50 text-[#0891b2] rounded-lg group-hover:bg-[#0891b2] group-hover:text-white transition-colors">
                <FileText size={20} />
              </div>
              <span className="text-3xl font-bold text-slate-800">{stats.totalPrescriptions}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1 text-center">Rx Written</span>
            </div>

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col items-center justify-center hover:border-[#0891b2] transition-colors group">
              <div className="mb-2 p-2 bg-blue-50 text-[#0891b2] rounded-lg group-hover:bg-[#0891b2] group-hover:text-white transition-colors">
                <Users size={20} />
              </div>
              <span className="text-3xl font-bold text-slate-800">{stats.uniquePatients}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1 text-center">Patients</span>
            </div>

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col items-center justify-center hover:border-[#0891b2] transition-colors group">
              <div className="mb-2 p-2 bg-blue-50 text-[#0891b2] rounded-lg group-hover:bg-[#0891b2] group-hover:text-white transition-colors">
                <ClipboardList size={20} />
              </div>
              <span className="text-3xl font-bold text-slate-800">{stats.activePrescriptions}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1 text-center">Active Regimens</span>
            </div>

          </div>

          {/* --- TRUTHFUL FOOTER --- */}
          <div className="bg-[#0f172a] rounded-xl p-5 text-white flex items-center gap-4 shadow-lg">
            <div className="w-12 h-12 bg-[#0891b2] rounded-lg flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/20">
              <Activity size={24} className="text-white" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-cyan-200 uppercase tracking-widest mb-0.5">Data source</div>
              <p className="text-sm text-slate-300 leading-tight">
                Live counts from the local prescription table. No clinical safety score, population impact,
                or lives-saved metric is calculated.
              </p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
