import React from 'react';
import { AlertTriangle, CheckCircle, ShieldAlert, ShieldQuestion, Info, XCircle, Check } from 'lucide-react';

export default function AlertCard({ breakdown, medicineName, onCancel, onOverride, onEmergency, onConfirm, onFeedback }) {
  if (!breakdown) return null;

  const hasWarnings = breakdown.some(item => item.status !== "SAFE");
  const hasCritical = breakdown.some(item => item.status === "CRITICAL");
  const hasReview = breakdown.some(item => item.status === "REVIEW_REQUIRED");

  return (
    <div className={`my-6 flex max-h-[calc(100vh-2rem)] max-h-[calc(100dvh-2rem)] min-h-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-xl animate-fade-in ${
      hasCritical ? "border-red-200 shadow-red-100" :
      hasReview ? "border-violet-200 shadow-violet-100" :
      hasWarnings ? "border-orange-200" : "border-gray-100"
    }`}>

      {/* HEADER */}
      <div className={`p-5 flex items-center justify-between ${
        hasCritical ? "bg-red-50/80 border-b border-red-100" :
        hasReview ? "bg-violet-50/80 border-b border-violet-100" :
        hasWarnings ? "bg-orange-50/80 border-b border-orange-100" :
        "bg-emerald-50/80 border-b border-emerald-100"
      }`}>
        <div className="flex items-center gap-4">
          <div className={`p-2 rounded-full ${
            hasCritical ? "bg-red-100 text-red-600" :
            hasReview ? "bg-violet-100 text-violet-600" :
            hasWarnings ? "bg-orange-100 text-orange-600" :
            "bg-emerald-100 text-emerald-600"
          }`}>
            {hasCritical ? <ShieldAlert size={24} /> :
              hasReview ? <ShieldQuestion size={24} /> :
                hasWarnings ? <AlertTriangle size={24} /> : <CheckCircle size={24} />}
          </div>
          <div>
            <h3 className={`font-bold text-lg ${
              hasCritical ? "text-red-900" :
              hasReview ? "text-violet-900" :
              hasWarnings ? "text-orange-900" : "text-emerald-900"
            }`}>
              {hasCritical ? "CRITICAL SAFETY ALERT" :
                hasReview ? "REVIEW REQUIRED — UNVERIFIED PAIR" :
                  `Safety Analysis: ${medicineName}`}
            </h3>
            <p className={`text-sm font-medium ${hasReview ? "text-violet-700" : "text-gray-500"}`}>
              {hasCritical ? "Dangerous interaction detected. Override required." :
                hasReview ? "No verified interaction record for at least one pair. Absence of a record is not evidence of safety." :
                  hasWarnings ? "Potential interactions detected." :
                    "No verified finding for the evaluated pairs. This is not a guarantee of safety."}
            </p>
          </div>
        </div>
        {/* Advisory confidence — only for the synthetic context model (Layer D) */}
        {hasWarnings && (() => {
          const advisory = breakdown.flatMap(item =>
            item.interactions.filter(i => i.layer === "D")
          );

          if (advisory.length === 0) return null;

          const allConfidences = advisory.map(i => i.confidence).filter(c => typeof c === "number");
          if (allConfidences.length === 0) return null;
          const displayConfidence = Math.round(Math.max(...allConfidences));

          return (
            <div className="bg-white/60 px-3 py-1.5 rounded-full">
              <span className="text-xs font-bold text-gray-600">Advisory confidence: </span>
              <span className="text-xs font-bold text-orange-600">~{displayConfidence}%</span>
            </div>
          );
        })()}
      </div>

      {/* BODY */}
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-6">
        {breakdown.map((item, idx) => (
          <div key={idx} className="flex items-start gap-4">
            {/* Status Icon */}
            <div className="mt-1">
              {item.status === "SAFE" && <CheckCircle size={20} className="text-emerald-500" />}
              {item.status === "MINOR" && <Info size={20} className="text-orange-400" />}
              {item.status === "WARNING" && <AlertTriangle size={20} className="text-orange-500" />}
              {item.status === "REVIEW_REQUIRED" && <ShieldQuestion size={20} className="text-violet-500" />}
              {item.status === "CRITICAL" && <ShieldAlert size={20} className="text-red-500 animate-pulse" />}
            </div>

            {/* Content */}
            <div className="flex-1">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-gray-900 text-[15px]">{item.name}</span>
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full tracking-wide uppercase ${
                  item.status === "SAFE" ? "bg-emerald-100 text-emerald-700" :
                  item.status === "MINOR" ? "bg-orange-100 text-orange-700" :
                  item.status === "WARNING" ? "bg-orange-100 text-orange-700" :
                  item.status === "REVIEW_REQUIRED" ? "bg-violet-100 text-violet-700" :
                  "bg-red-100 text-red-700"
                }`}>
                  {item.status === "REVIEW_REQUIRED" ? "REVIEW REQUIRED" : item.status}
                </span>
              </div>

              {/* Interaction Details */}
              {item.interactions.length > 0 ? (
                <div className="space-y-3">
                  {item.interactions.map((interaction, i) => (
                    <div key={i} className={`bg-gray-50 p-3 rounded-xl border relative overflow-hidden group transition-colors ${
                      item.status === "CRITICAL" ? "border-red-100/80 hover:border-red-200" :
                      item.status === "REVIEW_REQUIRED" ? "border-violet-100/80 hover:border-violet-200" :
                      "border-gray-100/80 hover:border-orange-200"
                    }`}>
                      <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                        item.status === "CRITICAL" ? "bg-red-400" :
                        item.status === "REVIEW_REQUIRED" ? "bg-violet-400" : "bg-orange-300"
                      }`}></div>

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
                          <div className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${interaction.layer === "D"
                            ? "bg-orange-50 text-orange-600"
                            : "bg-emerald-50 text-emerald-600"
                            }`}>
                            {interaction.layer === "D" ? "Advisory confidence" : "Certainty"}: {interaction.confidence}%
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-gray-400 font-medium italic pl-1">No verified finding for this ingredient. This is not a guarantee of safety.</div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* FOOTER ACTIONS */}
      <div className="sticky bottom-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-tan/20 bg-white p-4">
        <button
          onClick={onCancel}
          className="px-5 py-2.5 text-navy/60 font-bold hover:bg-tan/20 hover:text-navy rounded-xl transition-all"
        >
          Cancel
        </button>

        {hasWarnings ? (
          <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-2 sm:gap-3">
            {/* Give Feedback - for false positives */}
            {onFeedback && (
              <button
                onClick={onFeedback}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-coastal px-3 py-2.5 text-sm font-bold text-navy shadow-lg shadow-coastal/20 transition-all hover:bg-coastal/80 active:scale-95 sm:flex-none sm:px-5 sm:text-base"
              >
                <CheckCircle size={18} /> Give Feedback
              </button>
            )}

            {onEmergency && (
              <button
                onClick={onEmergency}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blush px-3 py-2.5 text-sm font-bold text-white shadow-lg shadow-blush/20 transition-all hover:bg-blush/80 active:scale-95 sm:flex-none sm:px-5 sm:text-base"
              >
                <AlertTriangle size={18} /> Emergency Override
              </button>
            )}
            <button
              onClick={onOverride}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-3 py-2.5 text-sm font-bold text-white shadow-lg shadow-navy/20 transition-all hover:bg-black active:scale-95 sm:flex-none sm:px-5 sm:text-base"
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
