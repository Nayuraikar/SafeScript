-- Additive-only migration. Existing Feedback and ModelVersion rows are not
-- rebuilt, deleted, or rewritten. New fields have safe defaults / NULL values.
CREATE TABLE "TrainingBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "targetModel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL,
    "recordCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "datasetHash" TEXT,
    "metricsJson" TEXT,
    "error" TEXT
);

ALTER TABLE "Feedback" ADD COLUMN "originalModelVersion" TEXT;
ALTER TABLE "Feedback" ADD COLUMN "predictionMetadata" TEXT;
ALTER TABLE "Feedback" ADD COLUMN "safetyFindings" TEXT;
ALTER TABLE "Feedback" ADD COLUMN "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "Feedback" ADD COLUMN "trainingTarget" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Feedback" ADD COLUMN "idempotencyKey" TEXT;
CREATE UNIQUE INDEX "Feedback_idempotencyKey_key" ON "Feedback"("idempotencyKey");

CREATE TABLE "FeedbackReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "feedbackId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "trainingTarget" TEXT NOT NULL DEFAULT 'NONE',
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedbackReview_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FeedbackReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "Admin" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "FeedbackTrainingBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "feedbackId" TEXT NOT NULL,
    "trainingBatchId" TEXT NOT NULL,
    "targetModel" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedbackTrainingBatch_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FeedbackTrainingBatch_trainingBatchId_fkey" FOREIGN KEY ("trainingBatchId") REFERENCES "TrainingBatch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeedbackTrainingBatch_feedbackId_key" ON "FeedbackTrainingBatch"("feedbackId");
CREATE INDEX "FeedbackTrainingBatch_trainingBatchId_idx" ON "FeedbackTrainingBatch"("trainingBatchId");

ALTER TABLE "ModelVersion" ADD COLUMN "lifecycleStatus" TEXT NOT NULL DEFAULT 'LEGACY';
ALTER TABLE "ModelVersion" ADD COLUMN "targetModel" TEXT NOT NULL DEFAULT 'PATIENT_CONTEXT';
ALTER TABLE "ModelVersion" ADD COLUMN "trainingBatchId" TEXT REFERENCES "TrainingBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ModelVersion" ADD COLUMN "baselineVersion" TEXT;
ALTER TABLE "ModelVersion" ADD COLUMN "metricsJson" TEXT;
UPDATE "ModelVersion" SET "lifecycleStatus" = CASE WHEN "isActive" = 1 THEN 'ACTIVE' ELSE 'LEGACY' END;

CREATE TABLE "ModelApprovalHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelVersionId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ModelApprovalHistory_modelVersionId_fkey" FOREIGN KEY ("modelVersionId") REFERENCES "ModelVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ModelApprovalHistory_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "FeedbackReview_feedbackId_createdAt_idx" ON "FeedbackReview"("feedbackId", "createdAt");
CREATE INDEX "TrainingBatch_targetModel_status_createdAt_idx" ON "TrainingBatch"("targetModel", "status", "createdAt");
CREATE INDEX "ModelApprovalHistory_modelVersionId_createdAt_idx" ON "ModelApprovalHistory"("modelVersionId", "createdAt");
