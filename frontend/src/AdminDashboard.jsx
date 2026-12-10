import React, { useState, useEffect } from 'react';
import {
  Activity,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Database,
  BrainCircuit,
  TrendingUp,
  ShieldAlert,
  ShieldQuestion
} from 'lucide-react';
import './AdminDashboard.css';

export default function AdminDashboard({ token }) {
  const [data, setData] = useState(null);
  const [modelInfo, setModelInfo] = useState(null);
  const [training, setTraining] = useState(null);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [error, setError] = useState('');
  const authHeaders = { Authorization: `Bearer ${token}` };
  const refreshGovernance = async () => {
    const [statusRes, queueRes, versionsRes] = await Promise.all([
      fetch('http://localhost:3000/admin/training/status', { headers: authHeaders }),
      fetch('http://localhost:3000/admin/feedback/review-queue', { headers: authHeaders }),
      fetch('http://localhost:3000/model-versions', { headers: authHeaders }),
    ]);
    if (![statusRes, queueRes, versionsRes].every((response) => response.ok)) throw new Error('Admin session expired or governance data is unavailable. Sign in again.');
    setTraining(await statusRes.json());
    setReviewQueue(await queueRes.json());
    setModelInfo(await versionsRes.json());
  };

  useEffect(() => {
    fetch('http://localhost:3000/analytics/global', { headers: authHeaders })
      .then(res => res.json())
      .then(setData);

    refreshGovernance().catch((err) => setError(err.message));
  }, []);

  const handleRetrain = async () => {
    if (!confirm("Create and evaluate a candidate model from eligible approved feedback? This will not deploy it.")) return;
    const res = await fetch('http://localhost:3000/retrain', { method: 'POST', headers: authHeaders });
    const result = await res.json();
    alert(result.message);
    await refreshGovernance();
  };

  const reviewFeedback = async (item, status, trainingTarget) => {
    const note = window.prompt('Reviewer note (optional):') || '';
    const res = await fetch(`http://localhost:3000/admin/feedback/${item.id}/review`, {
      method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, trainingTarget, note }),
    });
    const result = await res.json();
    if (!res.ok) return alert(result.error || 'Review could not be saved');
    await refreshGovernance();
  };

  const modelAction = async (model, action) => {
    const note = window.prompt(`${action === 'deploy' ? 'Approval' : 'Rollback'} note (optional):`) || '';
    const res = await fetch(`http://localhost:3000/admin/models/${model.id}/${action}`, {
      method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ note }),
    });
    const result = await res.json();
    if (!res.ok) return alert(result.error || 'Model action failed');
    alert(action === 'deploy' ? 'Candidate explicitly approved and deployed.' : 'Previous model restored.');
    await refreshGovernance();
  };

  if (!data) return (
    <div className="flex flex-col items-center justify-center h-full text-navy">
      <div className="w-16 h-16 border-4 border-tan border-t-navy rounded-full animate-spin mb-4"></div>
      <p className="font-bold tracking-widest uppercase text-xs">Initializing Clinical Intelligence...</p>
    </div>
  );

  const totalEvents = Math.max(
    1,
    (data.totalPrescriptions || 0) +
      Math.max(0, (data.alertsGenerated || 0) - (data.blockedCount || 0)) +
      (data.blockedCount || 0)
  );
  const nextRetrain = (() => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + 1, 1);
    d.setUTCHours(0, 0, 0, 0);
    return d;
  })();

  return (
    <div className="max-w-7xl mx-auto p-10 lg:p-14 mb-20">
      {/* FLUID HEADER */}
      <div className="flex justify-between items-end mb-16">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-coastal/50 text-navy p-2 rounded-xl">
              <BrainCircuit size={24} />
            </div>
            <span className="text-xs font-bold text-navy/60 uppercase tracking-widest">System Overview</span>
          </div>
          <h2 className="text-5xl font-extrabold text-navy tracking-tight">Command Center</h2>
          <p className="text-lg text-navy/60 font-medium mt-4 max-w-2xl">
            Live monitoring of multi-tenant safety protocols and neural interaction models.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right mr-4">
            <div className="text-xs font-bold text-navy/60 uppercase tracking-widest">Next Scheduled Retrain</div>
            <div className="font-bold text-navy">
              {training?.nextScheduledTrainingAt ? new Date(training.nextScheduledTrainingAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' }) : nextRetrain.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
          <button
            onClick={handleRetrain}
            className="bg-navy hover:bg-black text-white px-6 py-4 rounded-2xl font-bold shadow-xl shadow-navy/20 transition-all flex items-center gap-3 hover:scale-[1.02] active:scale-[0.98]"
          >
            <RefreshCw size={20} />
            Train Candidate
          </button>
        </div>
      </div>

      {/* STATS MATRIX */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-16">
        <div className="bg-white/60 backdrop-blur-xl p-5 rounded-[2rem] shadow-sm border border-tan/30 relative overflow-hidden group hover:shadow-lg transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-tan/20 rounded-bl-[4rem] -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-navy mb-3 shadow-sm border border-tan/10">
              <Database size={20} />
            </div>
            <div className="text-2xl font-extrabold text-navy mb-1">{data.totalPrescriptions}</div>
            <div className="text-[10px] font-bold text-navy/40 uppercase tracking-wide">Total Regimens</div>
          </div>
        </div>

        <div className="bg-white/60 backdrop-blur-xl p-5 rounded-[2rem] shadow-sm border border-tan/30 relative overflow-hidden group hover:shadow-lg transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-coastal/30 rounded-bl-[4rem] -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-navy mb-3 shadow-sm border border-tan/10">
              <AlertTriangle size={20} />
            </div>
            <div className="text-2xl font-extrabold text-navy mb-1">{data.alertsGenerated}</div>
            <div className="text-[10px] font-bold text-navy/40 uppercase tracking-wide">Safety Alerts</div>
          </div>
        </div>

        <div className="bg-white/60 backdrop-blur-xl p-5 rounded-[2rem] shadow-sm border border-tan/30 relative overflow-hidden group hover:shadow-lg transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-emerald/20 rounded-bl-[4rem] -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-navy mb-3 shadow-sm border border-tan/10">
              <ShieldCheck size={20} />
            </div>
            <div className="text-2xl font-extrabold text-navy mb-1">{data.totalFeedback || 0}</div>
            <div className="text-[10px] font-bold text-navy/40 uppercase tracking-wide">Doctor Feedbacks</div>
          </div>
        </div>

        <div className="bg-white/60 backdrop-blur-xl p-5 rounded-[2rem] shadow-sm border border-tan/30 relative overflow-hidden group hover:shadow-lg transition-all">
          <div className="absolute top-0 right-0 w-20 h-20 bg-blush/30 rounded-bl-[4rem] -mr-4 -mt-4 transition-transform group-hover:scale-110"></div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-navy mb-3 shadow-sm border border-tan/10">
              <ShieldAlert size={20} />
            </div>
            <div className="text-2xl font-extrabold text-navy mb-1">{data.blockedCount}</div>
            <div className="text-[10px] font-bold text-navy/40 uppercase tracking-wide">Critical Blocks</div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-navy to-gray-800 text-white p-5 rounded-[2rem] shadow-lg shadow-navy/20 relative overflow-hidden group hover:shadow-xl transition-all col-span-1">
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-white mb-3 backdrop-blur-sm border border-white/10">
              <ShieldQuestion size={20} />
            </div>
            <div className="text-2xl font-extrabold text-white mb-1">{data.reviewRequiredCount ?? 0}</div>
            <div className="text-[10px] font-bold text-coastal uppercase tracking-wide">Unverified / Review</div>
          </div>
        </div>
      </div>

      {error && <div className="mb-8 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</div>}

      <section className="mb-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Feedback awaiting review', training?.pendingFeedback ?? '—'],
          ['Approved for context training', training?.eligibleFeedback ?? '—'],
          ['Minimum batch size', training?.minimumEligibleFeedback ?? '—'],
          ['Next monthly candidate run', training?.nextScheduledTrainingAt ? new Date(training.nextScheduledTrainingAt).toLocaleString() : 'Schedule unavailable'],
        ].map(([label, value]) => <div key={label} className="rounded-2xl bg-white p-5 border border-tan/30"><div className="text-xs uppercase tracking-wide text-navy/50">{label}</div><div className="mt-2 font-bold text-navy">{value}</div></div>)}
      </section>

      <section className="mb-10 rounded-[2rem] bg-white p-8 border border-tan/30 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div><h3 className="text-xl font-bold text-navy">Doctor feedback review</h3><p className="text-sm text-navy/60 mt-1">Only authorised review decisions can make compatible patient-context feedback eligible.</p></div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{reviewQueue.length} pending</span>
        </div>
        {!reviewQueue.length && <p className="text-sm text-navy/50">No feedback is waiting for review.</p>}
        <div className="space-y-4">
          {reviewQueue.map((item) => <article key={item.id} className="rounded-xl border border-tan/30 p-5">
            <div className="flex flex-wrap justify-between gap-3"><div><div className="font-bold text-navy">{item.drugA} + {item.drugB}</div><div className="text-xs text-navy/50">Submitted by {item.doctor?.name || 'Doctor'} · {new Date(item.createdAt).toLocaleString()}</div></div><div className="text-xs font-bold text-navy/70">{item.aiPrediction} → {item.doctorCorrection}</div></div>
            <p className="mt-3 text-sm text-navy/80">{item.reason}</p>
            {(item.predictionMetadata?.contextObservations || []).map((observation, index) => <div key={index} className="mt-2 text-xs text-navy/60">Context model observed: {observation.drugA || 'ingredient'} + {observation.drugB || 'ingredient'} · {observation.prediction || 'unknown'}</div>)}
            <div className="mt-3 text-xs text-navy/50">{item.eligibleForContextTraining ? 'Compatible with patient-context labels and features' : 'Record only: incompatible label or missing model features'}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => reviewFeedback(item, 'APPROVED', item.eligibleForContextTraining ? 'PATIENT_CONTEXT' : 'NONE')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Approve {item.eligibleForContextTraining ? 'for training' : 'record only'}</button>
              <button onClick={() => reviewFeedback(item, 'NEEDS_MORE_INFORMATION', 'NONE')} className="rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900">Request information</button>
              <button onClick={() => reviewFeedback(item, 'REJECTED', 'NONE')} className="rounded-lg bg-rose-100 px-3 py-2 text-xs font-bold text-rose-900">Reject</button>
            </div>
          </article>)}
        </div>
      </section>

      <section className="mb-10 rounded-[2rem] bg-white p-8 border border-tan/30 shadow-sm">
        <div className="mb-5"><h3 className="text-xl font-bold text-navy">Candidate approval and rollback</h3><p className="text-sm text-navy/60 mt-1">Training creates candidates only. Deployment requires an explicit admin action and a passed evaluation gate.</p></div>
        <div className="space-y-4">
          {(modelInfo?.allVersions || []).filter((version) => version.lifecycleStatus === 'CANDIDATE').map((version) => {
            let metrics = {}; try { metrics = JSON.parse(version.metricsJson || '{}'); } catch {}
            return <div key={version.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-5"><div><div className="font-bold text-navy">{version.version} · {metrics.gatePassed ? 'Evaluation gate passed' : 'Evaluation gate failed'}</div><div className="text-xs text-navy/60">{version.feedbackCount} approved feedback examples · macro F1 {metrics.macroF1 == null ? 'n/a' : metrics.macroF1.toFixed(3)} · MAJOR_RISK recall {metrics.majorRiskRecall == null ? 'n/a' : metrics.majorRiskRecall.toFixed(3)}</div><div className="text-xs text-amber-800 mt-1">Research evaluation only; not clinical validation.</div></div><button disabled={!metrics.gatePassed} onClick={() => modelAction(version, 'deploy')} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Approve and deploy</button></div>;
          })}
          {(modelInfo?.allVersions || []).filter((version) => version.lifecycleStatus === 'SUPERSEDED' || version.lifecycleStatus === 'LEGACY').map((version) => <div key={`rollback-${version.id}`} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-tan/30 p-4"><div><div className="font-semibold text-navy">{version.version} <span className="text-xs text-navy/50">{version.lifecycleStatus}</span></div><div className="text-xs text-navy/50">Patient-context model · prior version available for restoration</div></div><button onClick={() => modelAction(version, 'rollback')} className="rounded-lg border border-navy/20 px-3 py-2 text-xs font-bold text-navy">Restore this model</button></div>)}
        </div>
      </section>

      {/* DATA VISUALIZATION AREA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* SAFETY THROUGHPUT */}
        <section className="bg-white/60 backdrop-blur-xl p-8 rounded-[2.5rem] shadow-xl shadow-tan/10 border border-white/60">
          <div className="flex items-center gap-3 mb-8">
            <div className="p-2 bg-tan/20 text-navy rounded-lg">
              <Activity size={20} />
            </div>
            <h4 className="font-bold text-navy text-lg">Safety System Throughput</h4>
          </div>

          <div className="space-y-8">
            <div className="relative">
              <div className="flex justify-between text-sm font-bold text-gray-500 mb-2">
                <span>Validated Prescriptions</span>
                <span className="text-gray-900">{data.totalPrescriptions}</span>
              </div>
              <div className="h-4 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${(data.totalPrescriptions / totalEvents) * 100}%` }}></div>
              </div>
            </div>

            <div className="relative">
              <div className="flex justify-between text-sm font-bold text-gray-500 mb-2">
                <span>AI Predicted Risks</span>
                <span className="text-gray-900">{data.alertsGenerated}</span>
              </div>
              <div className="h-4 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${(data.alertsGenerated / totalEvents) * 100}%` }}></div>
              </div>
            </div>

            <div className="relative">
              <div className="flex justify-between text-sm font-bold text-gray-500 mb-2">
                <span>Critical Safety Blocks</span>
                <span className="text-gray-900">{data.blockedCount}</span>
              </div>
              <div className="h-4 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-rose-500 rounded-full" style={{ width: `${(data.blockedCount / totalEvents) * 100}%` }}></div>
              </div>
            </div>
          </div>
        </section>

        {/* AI ACCURACY TREND */}
        <section className="bg-navy text-white p-8 rounded-[2.5rem] shadow-2xl relative overflow-hidden">
          {/* Background Decor */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-coastal/20 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>

          <div className="flex items-center gap-3 mb-8 relative z-10">
            <div className="p-2 bg-white/10 text-cyan-300 rounded-lg backdrop-blur-md">
              <TrendingUp size={20} />
            </div>
            <h4 className="font-bold text-white text-lg">Neural Precision Trend</h4>
          </div>

          <div className="space-y-6 relative z-10">
            {data.accuracyTrend.map((item, idx) => (
              <div key={idx} className="flex items-center gap-4">
                <span className="w-12 text-sm font-bold text-gray-400">{item.month}</span>
                <div className="flex-1 h-3 bg-gray-800 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${idx === 2 ? 'bg-gradient-to-r from-cyan-500 to-teal-500' : 'bg-gray-700'}`} style={{ width: `${item.value}%` }}></div>
                </div>
                <span className={`text-sm font-bold ${idx === 2 ? 'text-white' : 'text-gray-500'}`}>{item.value}%</span>
              </div>
            ))}
          </div>

          <footer className="mt-10 pt-6 border-t border-white/10 relative z-10">
            <p className="text-xs font-medium text-gray-500">
              <span className="text-coastal">*</span> Values are training-time validation metrics from the ModelVersion table, not live clinical accuracy.
            </p>
          </footer>
        </section>

      </div>

      {/* AI TRAINING HISTORY (PROOF OF IMPROVEMENT) */}
      <section className="mt-12 bg-white/60 backdrop-blur-xl p-8 rounded-[2.5rem] shadow-xl shadow-tan/10 border border-white/60">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <ShieldCheck size={20} />
            </div>
            <h4 className="font-bold text-navy text-lg">AI Evolution & Versioning</h4>
          </div>
          <div className="px-4 py-1.5 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-bold uppercase tracking-wider">
            Training-Time Metrics
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-navy/40 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-tan/20">
                <th className="pb-4 px-2">Version</th>
                <th className="pb-4">Training Date</th>
                <th className="pb-4">Dataset Size</th>
                <th className="pb-4">Feedback Used</th>
                <th className="pb-4">Accuracy Score</th>
                <th className="pb-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tan/10">
              {modelInfo && modelInfo.allVersions && modelInfo.allVersions.map((v, i) => (
                <tr key={v.id} className={`group hover:bg-tan/5 transition-colors ${v.isActive ? "bg-indigo-50/20" : ""}`}>
                  <td className="py-5 px-2">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${v.isActive ? "bg-emerald-500 animate-pulse" : "bg-gray-300"}`}></div>
                      <span className="font-bold text-navy">{v.version}</span>
                    </div>
                  </td>
                  <td className="py-5">
                    <div className="text-sm font-medium text-navy/70">
                      {new Date(v.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </div>
                  </td>
                  <td className="py-5">
                    <div className="text-sm font-bold text-navy">
                      {v.trainingSize != null ? (v.trainingSize + (v.feedbackCount || 0)).toLocaleString() : 'n/a'} <span className="text-[10px] text-navy/40 font-medium ml-1">datapoints</span>
                    </div>
                  </td>
                  <td className="py-5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-indigo-600">+{v.feedbackCount || 0}</span>
                      <span className="text-[10px] text-navy/40 font-medium">Doctor Corrections</span>
                    </div>
                  </td>
                  <td className="py-5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-navy">{v.trainingSize === 0 ? 'n/a' : `${(v.accuracy * 100).toFixed(1)}%`}</span>
                      {i < modelInfo.allVersions.length - 1 && (
                        <span className={`text-[10px] font-bold ${v.accuracy > modelInfo.allVersions[i + 1].accuracy ? "text-emerald-500" : "text-gray-400"}`}>
                          {v.accuracy > modelInfo.allVersions[i + 1].accuracy ? `↑ ${(v.accuracy - modelInfo.allVersions[i + 1].accuracy).toFixed(2)}` : ""}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-5 text-right">
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md tracking-wider ${v.isActive ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20" : "bg-tan/10 text-navy/40"}`}>
                      {v.isActive ? "ACTIVE" : "ARCHIVED"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
