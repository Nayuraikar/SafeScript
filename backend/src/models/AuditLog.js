const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema({
    timestamp: {
        type: Date,
        default: Date.now
    },
    doctorId: {
        type: String,
        required: true,
        index: true
    },
    patientId: {
        type: String,
        required: true,
        index: true
    },
    medicineId: String,

    // High-Level Result
    status: String,       // "SAFE", "WARNING", "ALLERGY_BLOCK"

    // Full JSON Dump (The "Digital Twin" of the session)
    payload: {
        input: Object,      // What they sent (dosage, freq, etc.)
        analysis: Object,   // The full 3-layer check result
        forced: Boolean
    },

    // Metadata for easier querying
    metadata: {
        clientIp: String,
        userAgent: String
    }
});

// Create Time-To-Live (TTL) index if needed (e.g., keep logs for 7 years)
// AuditLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 220752000 });

module.exports = mongoose.model('AuditLog', AuditLogSchema);
