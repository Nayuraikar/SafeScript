-- CreateTable
CREATE TABLE "ModelVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "version" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accuracy" REAL NOT NULL,
    "trainingSize" INTEGER NOT NULL,
    "feedbackCount" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "modelPath" TEXT NOT NULL,
    "notes" TEXT,
    "trainedBy" TEXT NOT NULL DEFAULT 'SYSTEM'
);

-- CreateIndex
CREATE UNIQUE INDEX "ModelVersion_version_key" ON "ModelVersion"("version");
