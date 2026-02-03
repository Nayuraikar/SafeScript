import React from 'react';
import { AlertTriangle, CheckCircle, ShieldAlert, Info, XCircle, Check } from 'lucide-react';

export default function AlertCard({ breakdown, medicineName, onCancel, onOverride, onEmergency, onConfirm, onFeedback }) {
  if (!breakdown) return null;

  const hasWarnings = breakdown.some(item => item.status !== "SAFE");
  const hasCritical = breakdown.some(item => item.status === "CRITICAL");

  return (
    <div className={`bg-white rounded-2xl shadow-xl overflow-hidden border animate-fade-in my-6 ${hasCritical ? "border-red-200 shadow-red-100" : "border-gray-100"}`}>

      {/* HEADER */}
      <div className={`p-5 flex items-center justify-between ${hasCritical ? "bg-red-50/80 border-b border-red-100" :
        hasWarnings ? "bg-orange-50/80 border-b border-orange-100" :
          "bg-emerald-50/80 border-b border-emerald-100"
        }`}>
        <div className="flex items-center gap-4">
          <div className={`p-2 rounded-full ${hasCritical ? "bg-red-100 text-red-600" :
            hasWarnings ? "bg-orange-100 text-orange-600" :
              "bg-emerald-100 text-emerald-600"
            }`}>
            {hasCritical || hasWarnings ? <AlertTriangle size={24} /> : <CheckCircle size={24} />}
          </div>
          <div>
            <h3 className={`font-bold text-lg ${hasCritical ? "text-red-900" :
              hasWarnings ? "text-orange-900" :
                "text-emerald-900"
              }`}>
              {hasCritical ? "CRITICAL SAFETY ALERT" : hasWarnings ? `Safety Analysis: ${medicineName}` : `Safety Analysis: ${medicineName}`}
            </h3>
            <p className="text-sm text-gray-500 font-medium">
              {hasCritical ? "Dangerous interaction detected. Override required." :
                hasWarnings ? "Potential interactions detected." : "No known interactions found."}
            </p>
          </div>
        </div>
        {/* AI Confidence - show only if AI was involved */}
        {hasWarnings && (() => {
          const aiInteractions = breakdown.flatMap(item =>
            item.interactions.filter(i => i.source === "AI Service" || i.source === "AI Prediction")
          );

          if (aiInteractions.length === 0) return null;

          const allConfidences = aiInteractions.map(i => i.confidence).filter(c => c !== undefined);
          const displayConfidence = allConfidences.length > 0
            ? Math.round(Math.max(...allConfidences))
            : 85; // Better default if AI but missing score

          return (
            <div className="bg-white/60 px-3 py-1.5 rounded-full">
              <span className="text-xs font-bold text-gray-600">AI Confidence: </span>
              <span className="text-xs font-bold text-orange-600">~{displayConfidence}%</span>
            </div>
          );
        })()}
      </div>

      {/* BODY */}
      <div className="p-6 space-y-6">
        {breakdown.map((item, idx) => (
          <div key={idx} className="flex items-start gap-4">
            {/* Status Icon */}
            <div className="mt-1">
              {item.status === "SAFE" && <CheckCircle size={20} className="text-emerald-500" />}
              {item.status === "MINOR" && <Info size={20} className="text-orange-400" />}
              {item.status === "WARNING" && <AlertTriangle size={20} className="text-orange-500" />}
              {item.status === "CRITICAL" && <ShieldAlert size={20} className="text-red-500 animate-pulse" />}
            </div>

            {/* Content */}
            <div className="flex-1">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-gray-900 text-[15px]">{item.name}</span>
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full tracking-wide uppercase ${item.status === "SAFE" ? "bg-emerald-100 text-emerald-700" :
                  item.status === "MINOR" ? "bg-orange-100 text-orange-700" :
                    item.status === "WARNING" ? "bg-orange-100 text-orange-700" :
                      "bg-red-100 text-red-700"
                  }`}>
                  {item.status}
                </span>
              </div>

              {/* Interaction Details */}
              {item.interactions.length > 0 ? (
                <div className="space-y-3">
                  {item.interactions.map((interaction, i) => (
                    <div key={i} className={`bg-gray-50 p-3 rounded-xl border relative overflow-hidden group transition-colors ${item.status === "CRITICAL" ? "border-red-100/80 hover:border-red-200" : "border-gray-100/80 hover:border-orange-200"}`}>
                      <div className={`absolute left-0 top-0 bottom-0 w-1 ${item.status === "CRITICAL" ? "bg-red-400" : "bg-orange-300"}`}></div>

                      <div className="flex items-baseline gap-2 mb-1">
                        {interaction.conflict === item.name ? (
                          <p className="font-bold text-xs text-orange-800 uppercase tracking-wider">
                            ⚠️ Cumulative Dosage Risk
                          </p>
                        ) : (
                          <p className="font-bold text-sm text-gray-700">
                            Interacts with: <span className="text-rose-600 border-b border-rose-200">{interaction.conflict}</span>
                          </p>
                        )}
                      </div>

                      <p className="text-sm text-gray-600 leading-relaxed pl-0.5">{interaction.reason}</p>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="text-[10px] text-gray-400 font-bold uppercase flex items-center gap-1">
                          <Info size={10} /> Source: {interaction.source}
                        </div>
                        {interaction.confidence !== undefined && (
                          <div className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${(interaction.source === "AI Service" || interaction.source === "AI Prediction")
                            ? "bg-orange-50 text-orange-600"
                            : "bg-emerald-50 text-emerald-600"
                            }`}>
                            {(interaction.source === "AI Service" || interaction.source === "AI Prediction") ? "AI Confidence" : "Certainty"}: {interaction.confidence}%
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-gray-400 font-medium italic pl-1">No interactions detected in current regimen.</div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* FOOTER ACTIONS */}
      <div className="p-4 bg-white/50 border-t border-tan/20 flex justify-between items-center gap-3">
        <button
          onClick={onCancel}
          className="px-5 py-2.5 text-navy/60 font-bold hover:bg-tan/20 hover:text-navy rounded-xl transition-all"
        >
          Cancel
        </button>

        {hasWarnings ? (
          <div className="flex gap-3">
            {/* Give Feedback - for false positives */}
            {onFeedback && (
              <button
                onClick={onFeedback}
                className="px-5 py-2.5 bg-coastal text-navy font-bold rounded-xl hover:bg-coastal/80 shadow-lg shadow-coastal/20 transition-all transform active:scale-95 flex items-center gap-2"
              >
                <CheckCircle size={18} /> Give Feedback
              </button>
            )}

            {onEmergency && (
              <button
                onClick={onEmergency}
                className="px-5 py-2.5 bg-blush text-white font-bold rounded-xl hover:bg-blush/80 shadow-lg shadow-blush/20 transition-all transform active:scale-95 flex items-center gap-2"
              >
                <AlertTriangle size={18} /> Emergency Override
              </button>
            )}
            <button
              onClick={onOverride}
              className="px-5 py-2.5 bg-navy text-white font-bold rounded-xl hover:bg-black shadow-lg shadow-navy/20 transition-all transform active:scale-95 flex items-center gap-2"
            >
              Prescribe Anyway <span className="text-white/40">→</span>
            </button>
          </div>
        ) : (
          <button
            onClick={onConfirm}
            className="px-6 py-2.5 bg-coastal text-navy font-bold rounded-xl hover:bg-coastal/80 shadow-lg shadow-coastal/20 transition-all transform active:scale-95 flex items-center gap-2"
          >
            <Check size={18} /> Prescribe Now
          </button>
        )}
      </div>
    </div>
  );
}