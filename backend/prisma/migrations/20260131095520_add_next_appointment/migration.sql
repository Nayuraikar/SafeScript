-- AlterTable
ALTER TABLE "Drug" ADD COLUMN "maxDailyDosage" TEXT;

-- AlterTable
ALTER TABLE "Patient" ADD COLUMN "nextAppointment" DATETIME;

-- RedefineTables
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Feedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doctorId" TEXT NOT NULL,
    "drugA" TEXT NOT NULL,
    "drugB" TEXT NOT NULL,
    "aiPrediction" TEXT NOT NULL,
    "doctorCorrection" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "patientAge" INTEGER NOT NULL DEFAULT 0,
    "kidneyFunction" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "liverFunction" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "isAdmitted" BOOLEAN NOT NULL DEFAULT false,
    "usedForRetraining" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Feedback_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Feedback" ("aiPrediction", "createdAt", "doctorCorrection", "doctorId", "drugA", "drugB", "id", "reason", "usedForRetraining") SELECT "aiPrediction", "createdAt", "doctorCorrection", "doctorId", "drugA", "drugB", "id", "reason", "usedForRetraining" FROM "Feedback";
DROP TABLE "Feedback";
ALTER TABLE "new_Feedback" RENAME TO "Feedback";
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
