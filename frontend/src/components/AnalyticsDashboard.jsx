import React, { useEffect, useState } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import { ShieldCheck, AlertTriangle, Activity, Lock } from 'lucide-react';

const AnalyticsDashboard = ({ token }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch('http://localhost:3000/analytics/stats', { headers: { Authorization: `Bearer ${token}` } })
            .then(res => res.json())
            .then(d => {
                setData(d);
                setLoading(false);
            })
            .catch(err => console.error("Failed to fetch analytics:", err));
    }, [token]);

    if (loading) return (
        <div className="flex items-center justify-center h-full text-navy/50 animate-pulse font-bold">
            Loading Mission Control Data...
        </div>
    );

    return (
        <div className="p-8 bg-sand min-h-screen space-y-8 animate-fade-in">
            {/* Header */}
            <div className="flex justify-between items-end border-b border-navy/10 pb-6">
                <div>
                    <h1 className="text-3xl font-bold text-navy flex items-center gap-3">
                        <Activity className="text-coastal" /> Safety Analytics Center
                    </h1>
                    <p className="text-navy/60 mt-1 font-medium">Real-time telemetry from the SafeScript Audit Network</p>
                </div>
                <div className="text-right">
                    <div className="text-4xl font-black text-navy">{parseInt(data.totalLogs).toLocaleString()}</div>
                    <div className="text-xs font-bold text-navy/40 uppercase tracking-wider">Total Scanned Events</div>
                </div>
            </div>

            {/* KPI Cards (Refined - Clinical Aesthetic) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card
                    title="Traffic Volume"
                    value={data.totalLogs}
                    icon={<Activity size={24} />}
                    color="bg-white border-l-4 border-navy"
                    textColor="text-navy"
                />
                <Card
                    title="Safety Block Rate"
                    value={`${data.blockRate}%`}
                    icon={<Lock size={24} />}
                    color="bg-white border-l-4 border-rose-500"
                    textColor="text-rose-600"
                    subtext="Interventions"
                />
                <Card
                    title="Active Alerts"
                    value={data.statusDistribution.find(d => d.name === "Warning")?.value || 0}
                    icon={<AlertTriangle size={24} />}
                    color="bg-white border-l-4 border-amber-400"
                    textColor="text-amber-600"
                    subtext="Requires Review"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-96">

                {/* Chart 1: Safety Distribution */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-navy/5 flex flex-col">
                    <h3 className="text-lg font-bold text-navy mb-4">Request Outcome Distribution</h3>
                    <div className="flex-1">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data.statusDistribution}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={80}
                                    outerRadius={100}
                                    paddingAngle={5}
                                    dataKey="value"
                                >
                                    {/* Softened Palette */}
                                    <Cell key="safe" fill="#10b981" stroke="none" />     {/* Emerald (Safe) */}
                                    <Cell key="warning" fill="#fbbf24" stroke="none" />  {/* Amber (Warning - Softer) */}
                                    <Cell key="block" fill="#f43f5e" stroke="none" />   {/* Rose (Block - Softer than pure red) */}
                                </Pie>
                                <Tooltip />
                                <Legend verticalAlign="bottom" height={36} iconType="circle" />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Chart 2: Top Risky Drugs */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-navy/5 flex flex-col">
                    <h3 className="text-lg font-bold text-navy mb-4">Top 5 Prevention Targets</h3>
                    <div className="flex-1">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.topRiskyDrugs} layout="vertical" margin={{ left: 10, right: 30 }}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7Eb" />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" width={110} tick={{ fill: '#1e3a8a', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                                <Tooltip cursor={{ fill: '#f3f4f6' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                {/* Gradient Bar */}
                                <defs>
                                    <linearGradient id="barGradient" x1="0" y1="0" x2="1" y2="0">
                                        <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.8} />
                                        <stop offset="100%" stopColor="#f43f5e" stopOpacity={1} />
                                    </linearGradient>
                                </defs>
                                <Bar dataKey="count" fill="url(#barGradient)" radius={[0, 4, 4, 0]} barSize={24} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Chart 3: Traffic Over Time */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-navy/5 h-80">
                <h3 className="text-lg font-bold text-navy mb-4">Metric Volume by Hour (UTC)</h3>
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.riskByHour}>
                        <defs>
                            <linearGradient id="colorInteractions" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.1} />
                                <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                        <XAxis dataKey="hour" tick={{ fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                        <Area type="monotone" dataKey="interactions" stroke="#0ea5e9" strokeWidth={3} fillOpacity={1} fill="url(#colorInteractions)" activeDot={{ r: 6, strokeWidth: 0 }} />
                    </AreaChart>
                </ResponsiveContainer>
            </div>

        </div>
    );
};

const Card = ({ title, value, icon, color, textColor, subtext }) => (
    <div className={`${color} p-6 rounded-2xl shadow-sm transition-all hover:shadow-md`}>
        <div className="flex justify-between items-start">
            <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{title}</p>
                <h2 className={`text-4xl font-black mt-2 ${textColor}`}>{value}</h2>
                {subtext && <p className="text-[10px] font-semibold text-gray-400 mt-1">{subtext}</p>}
            </div>
            <div className={`p-3 rounded-xl bg-gray-50 ${textColor}`}>
                {icon}
            </div>
        </div>
    </div>
);

export default AnalyticsDashboard;
