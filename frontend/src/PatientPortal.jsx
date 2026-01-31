import React from 'react';
import {
  Activity,
  Calendar,
  Building2,
  Clock,
  Pill,
  Heart,
  Plus
} from 'lucide-react';
import ScheduleAppointmentModal from './components/ScheduleAppointmentModal';

export default function PatientPortal({ patient, onRefresh }) {
  const [showScheduleModal, setShowScheduleModal] = React.useState(false);
  const activeMeds = patient.prescriptions?.filter(p => p.status === "ACTIVE") || [];
  const pastMeds = patient.prescriptions?.filter(p => p.status !== "ACTIVE") || [];

  return (
    <div className="max-w-5xl mx-auto p-10 lg:p-14 mb-20">

      {/* FLUID HEADER */}
      <div className="flex justify-between items-end mb-16">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-coastal/50 text-navy p-2 rounded-xl">
              <Heart size={24} />
            </div>
            <span className="text-xs font-bold text-navy/60 uppercase tracking-widest">My Personal Health</span>
          </div>
          <h2 className="text-5xl font-extrabold text-navy tracking-tight">Health Record</h2>

          <div className="flex gap-6 text-sm text-navy/60 font-medium mt-6">
            <span className="flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm border border-tan/30">
              <Calendar size={14} className="text-tan" />
              DOB: {new Date(patient.dateOfBirth).toLocaleDateString()}
            </span>
            <span className="flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm border border-tan/30">
              <Activity size={14} className="text-navy" />
              Kidney: {patient.kidneyFunction}
            </span>
            <span className="flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-sm border border-tan/30">
              <Activity size={14} className="text-navy" />
              Liver: {patient.liverFunction}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-12">

        {/* LEFT COLUMN: TIMELINE */}
        <div className="col-span-12 lg:col-span-7">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xs font-bold text-navy/40 uppercase tracking-widest pl-1">Current Regimen</h3>
            <span className="text-xs font-bold text-navy bg-coastal/40 px-3 py-1 rounded-full">{activeMeds.length} Active</span>
          </div>

          <div className="relative border-l-2 border-tan/40 ml-3 space-y-12 pb-12">

            {activeMeds.map(p => (
              <div key={p.id} className="pl-8 relative group">
                {/* Timeline Dot */}
                <div className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-white border-4 border-coastal shadow-sm z-10 transition-transform group-hover:scale-125"></div>

                <div className="bg-white/60 backdrop-blur-xl p-6 rounded-[2rem] shadow-sm border border-tan/30 transition-all hover:shadow-lg hover:bg-white hover:-translate-y-1">
                  <div className="flex justify-between items-baseline mb-2">
                    <h4 className="text-xl font-bold text-navy">{p.medicine.name}</h4>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-500 bg-gray-100 px-3 py-1 rounded-full flex items-center gap-1">
                        <Building2 size={12} />
                        {p.doctor.hospital.split(' ')[0]}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4">
                    {p.dosage && (
                      <span className="text-xs font-bold text-cyan-600 bg-cyan-50 px-2 py-1 rounded-full flex items-center gap-1">
                        <Pill size={12} /> {p.dosage}
                      </span>
                    )}
                    {p.frequency && (
                      <span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-1 rounded-full flex items-center gap-1">
                        <Clock size={12} /> {p.frequency}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 pt-4 border-t border-gray-100 mt-4">
                    <div className="w-8 h-8 rounded-full bg-cyan-100 flex items-center justify-center text-cyan-600 font-bold text-xs">
                      DR
                    </div>
                    <div className="text-xs text-gray-500">
                      Prescribed by <span className="font-bold text-gray-900">{p.doctor.name}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {activeMeds.length === 0 && (
              <div className="pl-8 text-sm text-navy/40 italic bg-white/40 p-6 rounded-2xl border border-dashed border-tan/50">
                No active medications currently prescribed.
              </div>
            )}
          </div>

          {/* Past Meds */}
          {pastMeds.length > 0 && (
            <div className="mt-8">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest pl-1 mb-8 opacity-60">History</h3>
              <div className="relative border-l-2 border-gray-100/50 ml-3 space-y-8">
                {pastMeds.map(p => (
                  <div key={p.id} className="pl-8 relative opacity-60 hover:opacity-100 transition-opacity">
                    <div className="absolute -left-[5px] top-2 w-2 h-2 rounded-full bg-gray-200"></div>
                    <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl">
                      <div>
                        <div className="font-bold text-gray-600 line-through decoration-gray-300">{p.medicine.name}</div>
                        <div className="text-xs text-gray-400 mt-1">Stopped {new Date(p.endDate || p.startDate).toLocaleDateString()}</div>
                      </div>
                      <span className="text-[10px] font-bold bg-gray-200 text-gray-500 px-2 py-1 rounded-full uppercase">{p.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: ALERTS / SUMMARY */}
        <div className="col-span-12 lg:col-span-5 relative">
          <div className="sticky top-8 space-y-6">

            {/* STATUS CARD */}
            <div className="bg-gradient-to-br from-navy to-gray-800 p-8 rounded-[2.5rem] shadow-xl shadow-navy/20 text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-8 -mt-8 blur-2xl"></div>

              <h3 className="text-2xl font-bold mb-2 relative z-10">Health Status</h3>
              <div className="flex items-center gap-2 mb-8 relative z-10">
                <div className="w-2 h-2 bg-coastal rounded-full animate-pulse"></div>
                <span className="text-coastal font-medium text-sm">Monitoring Active</span>
              </div>

              <div className="space-y-4 relative z-10">
                <div className="flex items-center justify-between bg-white/10 p-4 rounded-2xl backdrop-blur-md">
                  <span className="text-sm font-medium text-cyan-50">Next Appointment</span>
                  <span className="text-sm font-bold">
                    {patient.nextAppointment ? new Date(patient.nextAppointment).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : "Not Scheduled"}
                  </span>
                </div>
                <div className="flex items-center justify-between bg-white/10 p-4 rounded-2xl backdrop-blur-md">
                  <span className="text-sm font-medium text-tan">Primary Facility</span>
                  <span className="text-sm font-bold">{patient.currentLocation || "General Care"}</span>
                </div>
                <div className="flex items-center justify-between bg-white/10 p-4 rounded-2xl backdrop-blur-md">
                  <span className="text-sm font-medium text-tan">Active Alerts</span>
                  <span className={`text-sm font-bold px-2 py-0.5 rounded-full ${patient.notifications?.length > 0 ? 'bg-rose-500 text-white animate-pulse' : 'bg-white text-navy'}`}>
                    {patient.notifications?.length || 0}
                  </span>
                </div>
              </div>
            </div>

            {/* HELP CARD */}
            <div className="bg-white/60 backdrop-blur-xl p-8 rounded-[2rem] shadow-lg border border-white/50">
              <h4 className="font-bold text-navy mb-2">My Care Team</h4>
              <div className="space-y-4 mb-6">
                {(patient.careTeam?.length > 0 ? patient.careTeam : patient.prescriptions?.reduce((acc, p) => {
                  if (p.doctor && !acc.find(d => d.id === p.doctor.id)) acc.push(p.doctor);
                  return acc;
                }, []).map(d => ({ doctor: d })) || []).slice(0, 3).map((member, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-coastal flex items-center justify-center text-[10px] font-bold text-navy">
                      {(member.doctor.name || 'D').split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-navy">{member.doctor.name}</div>
                      <div className="text-[10px] text-navy/40">{member.doctor.specialty || 'Physician'}</div>
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={() => setShowScheduleModal(true)}
                className="w-full py-4 rounded-xl bg-navy text-white font-bold transition-all flex items-center justify-center gap-2 group hover:bg-black hover:scale-[1.02] active:scale-[0.98]"
              >
                Schedule New Visit <Plus size={16} className="group-hover:rotate-90 transition-transform" />
              </button>
            </div>

          </div>
        </div>
      </div>
      {showScheduleModal && (
        <ScheduleAppointmentModal
          patient={patient}
          onClose={() => setShowScheduleModal(false)}
          onScheduled={onRefresh}
        />
      )}
    </div>
  );
}