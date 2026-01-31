/*
  Warnings:

  - Added the required column `password` to the `Doctor` table without a default value. This is not possible if the table is not empty.
  - Added the required column `email` to the `Patient` table without a default value. This is not possible if the table is not empty.
  - Added the required column `password` to the `Patient` table without a default value. This is not possible if the table is not empty.

*/
-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'HOSPITAL_ADMIN'
);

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
    "usedForRetraining" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Feedback_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Feedback" ("aiPrediction", "createdAt", "doctorCorrection", "doctorId", "drugA", "drugB", "id", "reason", "usedForRetraining") SELECT "aiPrediction", "createdAt", "doctorCorrection", "doctorId", "drugA", "drugB", "id", "reason", "usedForRetraining" FROM "Feedback";
DROP TABLE "Feedback";
ALTER TABLE "new_Feedback" RENAME TO "Feedback";
CREATE TABLE "new_Doctor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "hospital" TEXT NOT NULL
);
INSERT INTO "new_Doctor" ("email", "hospital", "id", "name", "specialty") SELECT "email", "hospital", "id", "name", "specialty" FROM "Doctor";
DROP TABLE "Doctor";
ALTER TABLE "new_Doctor" RENAME TO "Doctor";
CREATE UNIQUE INDEX "Doctor_email_key" ON "Doctor"("email");
CREATE TABLE "new_Patient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dateOfBirth" DATETIME NOT NULL,
    "kidneyFunction" TEXT NOT NULL,
    "liverFunction" TEXT NOT NULL,
    "admissionStatus" TEXT NOT NULL,
    "currentLocation" TEXT NOT NULL
);
INSERT INTO "new_Patient" ("admissionStatus", "currentLocation", "dateOfBirth", "id", "kidneyFunction", "liverFunction", "name") SELECT "admissionStatus", "currentLocation", "dateOfBirth", "id", "kidneyFunction", "liverFunction", "name" FROM "Patient";
DROP TABLE "Patient";
ALTER TABLE "new_Patient" RENAME TO "Patient";
CREATE UNIQUE INDEX "Patient_email_key" ON "Patient"("email");
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");
