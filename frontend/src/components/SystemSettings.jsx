import React, { useState, useEffect } from 'react';
import { Settings, Save, ShieldAlert, Cpu, RefreshCw, Sliders } from 'lucide-react';

export default function SystemSettings({ token }) {
    const [settings, setSettings] = useState({
        aiThreshold: 0.7,
        safetyMode: 'STRICT',
        maintenanceMode: false
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const fetchSettings = async () => {
        try {
            const res = await fetch('http://localhost:3000/admin/settings', { headers: { Authorization: `Bearer ${token}` } });
            const data = await res.json();
            setSettings(data);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch settings:", err);
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchSettings();
    }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            await fetch('http://localhost:3000/admin/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(settings)
            });
            setTimeout(() => setSaving(false), 800);
        } catch (err) {
            console.error("Failed to save settings:", err);
            setSaving(false);
        }
    };

    if (loading) return <div className="py-20 text-center text-navy/30 font-bold animate-pulse">Loading Core Configuration...</div>;

    return (
        <div className="max-w-4xl">
            <div className="flex items-center justify-between mb-12">
                <div>
                    <h2 className="text-4xl font-extrabold text-navy mb-2 tracking-tight">System Control Panel</h2>
                    <p className="text-navy/50 font-medium">Manage global safety thresholds and neural network parameters.</p>
                </div>
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="bg-navy hover:bg-black text-white px-8 py-4 rounded-2xl font-bold shadow-xl shadow-navy/20 transition-all flex items-center gap-3 active:scale-95 disabled:opacity-50"
                >
                    {saving ? <RefreshCw className="animate-spin" size={20} /> : <Save size={20} />}
                    {saving ? 'Saving...' : 'Save Configuration'}
                </button>
            </div>

            <div className="space-y-8">
                {/* AI THRESHOLD */}
                <section className="bg-white/60 backdrop-blur-xl p-8 rounded-[2.5rem] border border-tan/30 shadow-sm relative overflow-hidden group">
                    <div className="flex items-start justify-between mb-10">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center">
                                <Cpu size={24} />
                            </div>
                            <div>
                                <h4 className="font-bold text-navy text-xl">Neural Confidence Threshold</h4>
                                <p className="text-navy/40 text-sm font-medium">Minimum AI confidence required to trigger a safety warning.</p>
                            </div>
                        </div>
                        <div className="text-3xl font-black text-navy">{(settings.aiThreshold * 100).toFixed(0)}%</div>
                    </div>

                    <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={settings.aiThreshold}
                        onChange={(e) => setSettings({ ...settings, aiThreshold: parseFloat(e.target.value) })}
                        className="w-full h-3 bg-tan/20 rounded-full appearance-none cursor-pointer accent-navy"
                    />
                    <div className="flex justify-between mt-4 text-[10px] font-bold text-navy/30 uppercase tracking-[0.2em]">
                        <span>More Advisory (Fast)</span>
                        <span>Balanced</span>
                        <span>Maximum Safety (Strict)</span>
                    </div>
                </section>

                {/* SAFETY MODE */}
                <section className="bg-white/60 backdrop-blur-xl p-8 rounded-[2.5rem] border border-tan/30 shadow-sm">
                    <div className="flex items-center gap-4 mb-8">
                        <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center">
                            <ShieldAlert size={24} />
                        </div>
                        <div>
                            <h4 className="font-bold text-navy text-xl">Protocol Enforcement Mode</h4>
                            <p className="text-navy/40 text-sm font-medium">Decides if AI findings should hard-block prescriptions.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        {['STRICT', 'ADVISORY'].map(mode => (
                            <button
                                key={mode}
                                onClick={() => setSettings({ ...settings, safetyMode: mode })}
                                className={`p-6 rounded-[1.5rem] border-2 transition-all flex flex-col gap-2 ${settings.safetyMode === mode
                                        ? 'border-navy bg-navy text-white shadow-xl shadow-navy/20'
                                        : 'border-tan/20 bg-white/40 text-navy hover:border-tan/60'
                                    }`}
                            >
                                <span className="font-black text-lg uppercase tracking-tight">{mode}</span>
                                <span className={`text-xs font-medium ${settings.safetyMode === mode ? 'text-white/60' : 'text-navy/40'}`}>
                                    {mode === 'STRICT' ? 'Hard block on critical interactions' : 'Warning only, require doc feedback'}
                                </span>
                            </button>
                        ))}
                    </div>
                </section>

                {/* MAINTENANCE MODE */}
                <div className="flex items-center justify-between p-8 bg-white/40 rounded-[2.5rem] border border-tan/20">
                    <div className="flex items-center gap-4">
                        <Sliders size={20} className="text-navy/40" />
                        <div>
                            <div className="font-bold text-navy">System Maintenance Mode</div>
                            <div className="text-xs text-navy/40 font-medium">Pause new registrations and non-emergency checks.</div>
                        </div>
                    </div>
                    <button
                        onClick={() => setSettings({ ...settings, maintenanceMode: !settings.maintenanceMode })}
                        className={`w-14 h-8 rounded-full relative transition-all p-1 ${settings.maintenanceMode ? 'bg-navy' : 'bg-tan/40'}`}
                    >
                        <div className={`w-6 h-6 bg-white rounded-full transition-transform ${settings.maintenanceMode ? 'translate-x-6' : 'translate-x-0'} shadow-sm`}></div>
                    </button>
                </div>
            </div>
        </div>
    );
}
