import React, { useState } from 'react';
import { X, Calendar, Clock, User, CheckCircle2 } from 'lucide-react';

export default function ScheduleAppointmentModal({ patient, onClose, onScheduled }) {
    const [selectedDoctorId, setSelectedDoctorId] = useState('');
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);

    // Derive care team from prescriptions if careTeam relation is empty
    const careTeam = (patient.careTeam?.length > 0 ? patient.careTeam.map(ct => ct.doctor) : patient.prescriptions?.reduce((acc, p) => {
        if (!acc.find(d => d.id === p.doctor.id)) acc.push(p.doctor);
        return acc;
    }, []) || []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedDoctorId || !date || !time) return;

        setIsSubmitting(true);
        try {
            const res = await fetch('http://localhost:3000/appointments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patientId: patient.id,
                    doctorId: selectedDoctorId,
                    date,
                    time
                })
            });

            if (res.ok) {
                setIsSuccess(true);
                setTimeout(() => {
                    onScheduled();
                    onClose();
                }, 1500);
            }
        } catch (error) {
            console.error("Failed to schedule appointment:", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-navy/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-300">
            <div className="bg-white rounded-[2.5rem] shadow-2xl max-w-md w-full overflow-hidden border border-tan/20 relative">

                {isSuccess ? (
                    <div className="p-12 text-center animate-in zoom-in-95 duration-500">
                        <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
                            <CheckCircle2 size={40} />
                        </div>
                        <h3 className="text-2xl font-bold text-navy mb-2">Confirmed!</h3>
                        <p className="text-navy/60">Your appointment has been scheduled and your doctor has been notified.</p>
                    </div>
                ) : (
                    <>
                        <div className="p-8 border-b border-tan/10 bg-sand/20 flex items-center justify-between">
                            <div>
                                <h2 className="text-2xl font-bold text-navy">Schedule Visit</h2>
                                <p className="text-xs font-bold text-navy/40 uppercase tracking-widest mt-1">Care Coordination</p>
                            </div>
                            <button onClick={onClose} className="p-2 hover:bg-white rounded-full transition-colors text-navy/40">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-8 space-y-6">
                            {/* Doctor Selection */}
                            <div>
                                <label className="block text-[10px] font-bold text-navy/40 uppercase tracking-widest mb-3 ml-1">Select Physician</label>
                                <div className="grid gap-3">
                                    {careTeam.map(doctor => (
                                        <button
                                            key={doctor.id}
                                            type="button"
                                            onClick={() => setSelectedDoctorId(doctor.id)}
                                            className={`flex items-center gap-4 p-4 rounded-2xl border transition-all text-left ${selectedDoctorId === doctor.id
                                                    ? 'bg-navy text-white border-navy shadow-lg shadow-navy/20 scale-[1.02]'
                                                    : 'bg-white border-tan/30 text-navy hover:border-navy/30'
                                                }`}
                                        >
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${selectedDoctorId === doctor.id ? 'bg-white/20' : 'bg-coastal/30'}`}>
                                                {doctor.name.split(' ').map(n => n[0]).join('')}
                                            </div>
                                            <div>
                                                <div className="font-bold text-sm">{doctor.name}</div>
                                                <div className={`text-[10px] ${selectedDoctorId === doctor.id ? 'text-white/60' : 'text-navy/40'}`}>
                                                    {doctor.specialty}
                                                </div>
                                            </div>
                                        </button>
                                    ))}
                                    {careTeam.length === 0 && (
                                        <div className="text-center py-4 text-navy/40 text-sm italic">No active care team members found.</div>
                                    )}
                                </div>
                            </div>

                            {/* Date & Time */}
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[10px] font-bold text-navy/40 uppercase tracking-widest mb-3 ml-1">Date</label>
                                    <div className="relative">
                                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-navy/40" size={16} />
                                        <input
                                            type="date"
                                            required
                                            min={new Date().toISOString().split('T')[0]}
                                            className="w-full pl-11 pr-4 py-4 bg-gray-50 border-none rounded-2xl text-sm font-bold text-navy outline-none focus:ring-2 focus:ring-navy/5 transition-all"
                                            value={date}
                                            onChange={(e) => setDate(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-navy/40 uppercase tracking-widest mb-3 ml-1">Time</label>
                                    <div className="relative">
                                        <Clock className="absolute left-4 top-1/2 -translate-y-1/2 text-navy/40" size={16} />
                                        <input
                                            type="time"
                                            required
                                            className="w-full pl-11 pr-4 py-4 bg-gray-50 border-none rounded-2xl text-sm font-bold text-navy outline-none focus:ring-2 focus:ring-navy/5 transition-all"
                                            value={time}
                                            onChange={(e) => setTime(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isSubmitting || !selectedDoctorId || !date || !time}
                                className="w-full py-5 bg-navy hover:bg-black text-white font-bold rounded-[1.5rem] shadow-xl shadow-navy/20 transition-all disabled:opacity-20 flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98] mt-4"
                            >
                                {isSubmitting ? (
                                    <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                                ) : (
                                    <>Schedule Appointment</>
                                )}
                            </button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}
