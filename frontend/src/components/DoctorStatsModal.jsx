import React, { useEffect, useState } from 'react';
import { X, Award, ShieldCheck, Activity, Users, FileText } from 'lucide-react';

export default function DoctorStatsModal({ doctor, onClose }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    fetch(`http://localhost:3000/analytics/doctor/${doctor.id}`)
      .then(res => res.json())
      .then(data => {
        setStats({
          totalPrescriptions: data.prescriptions || 0,
          uniquePatients: data.patientsProtected || 0,
          activePrescriptions: Math.floor((data.prescriptions || 0) * 0.4),
          rank: (data.prescriptions || 0) > 50 ? "Clinical Lead" : (data.prescriptions || 0) > 20 ? "Senior Prescriber" : "Resident",
          safetyScore: 98,
          patientsProtected: data.patientsProtected || 0
        });
      })
      .catch(err => {
        // Fallback for demo
        setStats({
            totalPrescriptions: 142,
            uniquePatients: 89,
            activePrescriptions: 34,
            rank: "Senior Prescriber",
            safetyScore: 98,
            patientsProtected: 23
        });
      });
  }, [doctor.id]);

  if (!stats) return null;

  return (
    // BACKDROP
    <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center z-[100] backdrop-blur-sm animate-fade-in font-sans">
      
      {/* MODAL CONTAINER */}
      <div className="bg-[#f8fafc] rounded-2xl shadow-2xl w-[500px] overflow-hidden relative">

        {/* --- CLOSE BUTTON (FIXED) --- */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-50 bg-white/20 hover:bg-white/40 text-white p-2 rounded-full transition-all backdrop-blur-md"
        >
          <X size={24} strokeWidth={2.5} />
        </button>

        {/* --- HEADER --- */}
        <div className="relative bg-gradient-to-r from-[#0891b2] to-[#0284c7] p-8 text-white">
          <div className="flex items-center gap-6 relative z-10">
            {/* Avatar / Icon */}
            <div className="w-20 h-20 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center border border-white/30 shadow-lg">
              <Award size={40} className="text-white" />
            </div>
            
            {/* Name & Rank */}
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white">{doctor.name}</h2>
              <div className="flex items-center gap-2 mt-2">
                <span className="bg-white/90 text-[#0891b2] text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                  {stats.rank}
                </span>
                <span className="bg-emerald-400/20 border border-emerald-200 text-emerald-50 text-[10px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
                  ● Active
                </span>
              </div>
            </div>
          </div>

          {/* Decorative Background Pattern */}
          <div className="absolute right-0 bottom-0 opacity-10 transform translate-y-1/4 translate-x-1/4">
            <Activity size={200} />
          </div>
        </div>

        {/* --- STATS BODY --- */}
        <div className="p-8">
          
          {/* Grid Layout */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            
            {/* Card 1: Prescriptions */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col items-center justify-center hover:border-[#0891b2] transition-colors group">
              <div className="mb-2 p-2 bg-blue-50 text-[#0891b2] rounded-lg group-hover:bg-[#0891b2] group-hover:text-white transition-colors">
                <FileText size={20} />
              </div>
              <span className="text-3xl font-bold text-slate-800">{stats.totalPrescriptions}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1">Rx Written</span>
            </div>

            {/* Card 2: Patients */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col items-center justify-center hover:border-[#0891b2] transition-colors group">
              <div className="mb-2 p-2 bg-blue-50 text-[#0891b2] rounded-lg group-hover:bg-[#0891b2] group-hover:text-white transition-colors">
                <Users size={20} />
              </div>
              <span className="text-3xl font-bold text-slate-800">{stats.uniquePatients}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1">Patients</span>
            </div>

            {/* Card 3: Safety Score */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col items-center justify-center hover:border-[#0891b2] transition-colors group col-span-2">
              <div className="flex items-center justify-between w-full mb-2 px-2">
                <span className="text-sm font-bold text-slate-600">Clinical Safety Score</span>
                <span className="text-emerald-600 font-bold bg-emerald-50 px-2 py-1 rounded text-xs">Top 5%</span>
              </div>
              <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-[#0891b2] to-[#06b6d4] h-full rounded-full" 
                  style={{ width: `${stats.safetyScore}%` }}
                ></div>
              </div>
              <div className="w-full flex justify-between mt-2 px-1">
                 <span className="text-xs text-slate-400 font-bold">0%</span>
                 <span className="text-xl font-bold text-[#0891b2]">{stats.safetyScore}%</span>
              </div>
            </div>

          </div>

          {/* --- IMPACT FOOTER --- */}
          <div className="bg-[#0f172a] rounded-xl p-5 text-white flex items-center gap-4 shadow-lg">
             <div className="w-12 h-12 bg-[#0891b2] rounded-lg flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/20">
               <ShieldCheck size={24} className="text-white" />
             </div>
             <div>
               <div className="text-[10px] font-bold text-cyan-200 uppercase tracking-widest mb-0.5">Community Impact</div>
               <p className="text-sm text-slate-300 leading-tight">
                 <strong className="text-white">{stats.patientsProtected} critical interventions</strong> prevented potential adverse drug events this month.
               </p>
             </div>
          </div>

        </div>
      </div>
    </div>
  );
}