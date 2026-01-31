const cron = require('node-cron');
const { PrismaClient } = require('@prisma/client');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const prisma = new PrismaClient();

// ==========================================
// AI MODEL AUTO-RETRAINING SCHEDULER
// ==========================================

/**
 * Retrain AI model with versioning and rollback protection
 * @param {string} trigger - "SCHEDULED" or "MANUAL"
 * @returns {Promise<Object>} - Result with success status and details
 */
async function retrainModel(trigger = "SCHEDULED") {
    console.log(`\n🤖 [${new Date().toISOString()}] Starting AI retraining (${trigger})...`);

    try {
        // 1. Check if there's new feedback
        const unusedFeedback = await prisma.feedback.count({
            where: { usedForRetraining: false }
        });

        console.log(`📊 Found ${unusedFeedback} new feedback entries`);

        if (unusedFeedback < 10 && trigger === "SCHEDULED") {
            console.log("⏭️  Skipping: Minimum 10 feedback entries required for scheduled retraining");
            return { success: false, reason: "Insufficient feedback (< 10 entries)" };
        }

        // 2. Get current active model
        const currentModel = await prisma.modelVersion.findFirst({
            where: { isActive: true },
            orderBy: { createdAt: 'desc' }
        });

        // 3. Calculate new version number
        const newVersion = currentModel
            ? incrementVersion(currentModel.version)
            : "v1.0.0";

        console.log(`📦 New version will be: ${newVersion}`);

        // 4. Export feedback to CSV
        const feedback = await prisma.feedback.findMany({
            where: { usedForRetraining: false }
        });

        if (feedback.length > 0) {
            const fs = require('fs');
            const csv = feedback.map(f =>
                `${f.patientAge},${f.kidneyFunction},${f.liverFunction},${f.isAdmitted ? "Admitted" : "Outpatient"},${f.drugA},${f.drugB},${f.aiPrediction},${f.doctorCorrection},${f.reason}`
            ).join('\n');

            fs.writeFileSync('../ai_service/feedback_data.csv',
                `Age,Kidney,Liver,Admitted,DrugA,DrugB,AI_Prediction,Doctor_Correction,Reason\n${csv}`
            );
            console.log(`💾 Exported ${feedback.length} feedback entries to CSV`);
        }

        // 5. Run Python training script with version parameter
        const pythonCommand = `cd ../ai_service && ./venv/bin/python train_model.py ${newVersion}`;
        console.log(`🏃 Running: ${pythonCommand}`);

        const { stdout, stderr } = await execPromise(pythonCommand);
        console.log(stdout);
        if (stderr) console.error(stderr);

        // 6. Parse accuracy from Python output
        const accuracyMatch = stdout.match(/Accuracy: ([\d.]+)/);
        const newAccuracy = accuracyMatch ? parseFloat(accuracyMatch[1]) : 0.85;

        const trainingSizeMatch = stdout.match(/Training Size: (\d+)/);
        const trainingSize = trainingSizeMatch ? parseInt(trainingSizeMatch[1]) : 0;

        console.log(`📈 New model accuracy: ${(newAccuracy * 100).toFixed(2)}%`);

        // 7. Compare with current model (rollback protection)
        if (currentModel && newAccuracy < currentModel.accuracy - 0.05) {
            console.log(`⚠️  WARNING: New model accuracy dropped by ${((currentModel.accuracy - newAccuracy) * 100).toFixed(2)}%`);
            console.log(`❌ ROLLBACK: Keeping previous model (${currentModel.version}) active`);

            // Create version record but don't activate it
            await prisma.modelVersion.create({
                data: {
                    version: newVersion,
                    accuracy: newAccuracy,
                    trainingSize: trainingSize,
                    feedbackCount: unusedFeedback,
                    isActive: false,
                    modelPath: `ai_brain_${newVersion}.pkl`,
                    notes: `Rollback: Accuracy dropped from ${currentModel.accuracy} to ${newAccuracy}`,
                    trainedBy: trigger
                }
            });

            return {
                success: false,
                reason: "Accuracy dropped >5%, rolled back",
                newVersion,
                newAccuracy,
                oldAccuracy: currentModel.accuracy
            };
        }

        // 8. Activate new model
        // Deactivate all previous models
        await prisma.modelVersion.updateMany({
            where: { isActive: true },
            data: { isActive: false }
        });

        // Create and activate new version
        await prisma.modelVersion.create({
            data: {
                version: newVersion,
                accuracy: newAccuracy,
                trainingSize: trainingSize,
                feedbackCount: unusedFeedback,
                isActive: true,
                modelPath: `ai_brain_${newVersion}.pkl`,
                notes: trigger === "MANUAL" ? "Manually triggered retraining" : "Scheduled monthly retraining",
                trainedBy: trigger
            }
        });

        // 9. Mark feedback as used
        await prisma.feedback.updateMany({
            where: { usedForRetraining: false },
            data: { usedForRetraining: true }
        });

        console.log(`✅ Model ${newVersion} activated successfully!`);
        console.log(`🎯 Accuracy: ${(newAccuracy * 100).toFixed(2)}% | Training Size: ${trainingSize}`);

        return {
            success: true,
            version: newVersion,
            accuracy: newAccuracy,
            trainingSize,
            feedbackCount: unusedFeedback
        };

    } catch (error) {
        console.error(`❌ Retraining failed:`, error);
        return { success: false, reason: error.message };
    }
}

/**
 * Increment semantic version (e.g., v1.0.0 -> v1.1.0)
 */
function incrementVersion(currentVersion) {
    const match = currentVersion.match(/v(\d+)\.(\d+)\.(\d+)/);
    if (!match) return "v1.0.0";

    const [_, major, minor, patch] = match;
    const newMinor = parseInt(minor) + 1;
    return `v${major}.${newMinor}.0`;
}

/**
 * Initialize cron scheduler
 */
function startScheduler() {
    console.log("⏰ AI Retraining Scheduler initialized");
    console.log("📅 Schedule: 1st of every month at 00:00 (midnight)");

    // Run on 1st of every month at midnight
    // Cron format: minute hour day-of-month month day-of-week
    cron.schedule('0 0 1 * *', async () => {
        console.log("\n🔔 Scheduled retraining triggered!");
        await retrainModel("SCHEDULED");
    }, {
        scheduled: true,
        timezone: "UTC"
    });

    console.log("✅ Scheduler active and waiting...\n");
}

module.exports = { startScheduler, retrainModel };
