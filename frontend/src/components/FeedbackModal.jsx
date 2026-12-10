import React, { useState } from 'react';
import { createPortal } from 'react-dom';

export default function FeedbackModal({ alert, onClose, onSubmit }) {
  const isSafeOverride = alert?.isSafeOverride;
  const isUnverified = alert?.isUnverified;

  const [reason, setReason] = useState(
    isUnverified
      ? "Pair has no verified interaction record; overriding after clinical review."
      : isSafeOverride
        ? "AI flagged as risky but interactions are actually safe/acceptable for this patient"
        : ""
  );
  const [correction, setCorrection] = useState(""); // require an explicit choice

  const handleSubmit = () => {
    onSubmit({
      aiPrediction: alert.severity,
      doctorCorrection: correction,
      reason: reason
    });
  };

  const title = isUnverified
    ? "Clinician Override — Unverified Pair"
    : isSafeOverride
      ? "Report False Positive"
      : "Teach the AI";

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-navy/20 p-3 backdrop-blur-sm animate-fade-in sm:p-4" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <div role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title" className="flex w-full max-w-lg min-h-0 max-h-[calc(100vh-1.5rem)] max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/50 bg-white shadow-xl sm:max-h-[calc(100vh-2rem)] sm:max-h-[calc(100dvh-2rem)]">
        <div className="shrink-0 px-5 pt-6 sm:px-8 sm:pt-8">
        <h2 className="text-2xl font-bold text-navy mb-2 tracking-tight">
          <span id="feedback-modal-title">{title}</span>
        </h2>

        <p className="text-navy/60 mb-8 text-sm leading-relaxed">
          {isUnverified ? (
            <>
              <strong className="text-navy">{alert.medicine}</strong> has at least one pair with no verified
              interaction record. This is not a false positive; it is an unverified case. Document your clinical
              reasoning and the actual risk you assessed.
            </>
          ) : isSafeOverride ? (
            <>
              You're reporting that <strong className="text-navy">{alert.medicine}</strong> is actually safe despite the AI warning.
              This specific patient case will be used to improve future predictions.
            </>
          ) : (
            <>
              You are overriding a safety finding for <strong className="text-navy">{alert.medicine}</strong>.
              Please explain why, so the system can learn from this patient context.
            </>
          )}
        </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 sm:px-8">
        {/* Correction Selection */}
        <div className="mb-4">
          <label className="block text-sm font-bold text-gray-700 mb-2">What is the ACTUAL risk?</label>
          <div className="flex gap-2">
            {['SAFE', 'MINOR', 'MODERATE', 'MAJOR'].map((level) => (
              <button
                key={level}
                onClick={() => setCorrection(level)}
                className={`flex-1 py-2 text-xs font-bold rounded border ${correction === level
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-navy/60 border-tan/30 hover:bg-sand/20'
                  }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        {/* Reason Text Area */}
        <div className="mb-6">
          <label className="block text-sm font-bold text-gray-700 mb-2">Clinical Reasoning</label>
          <textarea
            className="w-full border border-tan/30 rounded-lg p-3 text-sm focus:ring-2 focus:ring-coastal outline-none text-navy placeholder-navy/40"
            rows="3"
            placeholder="e.g., Patient has normal liver function, benefits outweigh risks..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          ></textarea>
        </div>

        </div>

        {/* Buttons */}
        <div className="sticky bottom-0 z-10 flex shrink-0 flex-wrap justify-end gap-3 border-t border-tan/20 bg-white px-5 py-4 sm:px-8">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!reason || !correction}
            className="px-4 py-2 bg-navy text-white rounded-lg font-bold hover:bg-navy/90 disabled:opacity-50"
          >
            Submit Feedback
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
