import React, { useState, useEffect } from 'react';
import { Shield, AlertTriangle, CheckCircle, Clock, Eye, Filter, ArrowRight } from 'lucide-react';

export default function SecurityLogs({ token }) {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('ALL'); // ALL, ALERT, OVERRIDE

    const fetchLogs = async () => {
        try {
            const res = await fetch('http://localhost:3000/admin/logs', { headers: { Authorization: `Bearer ${token}` } });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Could not load security logs');
            setLogs(Array.isArray(data) ? data : []);
            setLoading(false);
        } catch (err) {
            console.error("Failed to fetch logs:", err);
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchLogs();
    }, [token]);

    const filteredLogs = logs.filter(log => filter === 'ALL' || log.type === filter);

    return (
        <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between mb-12">
                <div>
                    <h2 className="text-4xl font-extrabold text-navy mb-2 tracking-tight">Security & Audit Logs</h2>
                    <p className="text-navy/50 font-medium">Monitoring clinical overrides and safety system status in real-time.</p>
                </div>

                <div className="flex bg-tan/20 p-1.5 rounded-2xl gap-1">
                    {['ALL', 'ALERT', 'OVERRIDE'].map(f => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${filter === f ? 'bg-navy text-white shadow-lg' : 'text-navy/60 hover:bg-white/60 hover:text-navy'}`}
                        >
                            {f === 'ALL' ? 'Everything' : f === 'ALERT' ? 'Safety Alerts' : 'Clinical Overrides'}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-4">
                {loading ? (
                    <div className="py-20 text-center text-navy/30 font-bold animate-pulse">Loading Audit Trails...</div>
                ) : filteredLogs.length === 0 ? (
                    <div className="py-20 text-center text-navy/30 font-bold">No logs record found for this filter.</div>
                ) : (
                    filteredLogs.map((log, idx) => (
                        <div key={idx} className="bg-white/60 backdrop-blur-xl p-6 rounded-[2rem] border border-tan/30 shadow-sm hover:shadow-md transition-all group">
                            <div className="flex items-center gap-6">
                                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${log.type === 'OVERRIDE' ? 'bg-orange-50 text-orange-600' :
                                        log.status === 'BLOCK' ? 'bg-rose-50 text-rose-600' : 'bg-tan/20 text-navy'
                                    }`}>
                                    {log.type === 'OVERRIDE' ? <Clock size={24} /> : log.status === 'BLOCK' ? <Shield size={24} /> : <AlertTriangle size={24} />}
                                </div>

                                <div className="flex-1">
                                    <div className="flex items-center gap-3 mb-1">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${log.type === 'OVERRIDE' ? 'bg-orange-100 text-orange-700' : 'bg-navy/10 text-navy/70'
                                            }`}>
                                            {log.type === 'OVERRIDE' ? 'CLINICAL OVERRIDE' : 'SAFETY PROTOCOL'}
                                        </span>
                                        <span className="text-xs font-bold text-navy/30">
                                            {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                        </span>
                                    </div>
                                    <h4 className="font-bold text-navy text-lg leading-tight mb-1">{log.description || 'System Safety Check'}</h4>
                                    <p className="text-navy/50 text-sm font-medium">Logged from Doctor Portal • Instance ID: {log.id.slice(0, 8)}</p>
                                </div>

                                <div className="text-right">
                                    <div className={`text-xs font-extrabold mb-2 ${log.status === 'BLOCK' ? 'text-rose-500' : 'text-orange-500'
                                        }`}>
                                        {log.status === 'BLOCK' ? 'PROTOCOL BLOCK' : log.status === 'WARNING' ? 'WARNING ISSUED' : 'OVERRIDDEN'}
                                    </div>
                                    <button className="flex items-center gap-2 text-navy/40 hover:text-navy transition-colors font-bold text-xs uppercase tracking-widest">
                                        Metadata <ArrowRight size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
