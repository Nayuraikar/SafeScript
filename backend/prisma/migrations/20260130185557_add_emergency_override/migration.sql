-- CreateTable
CREATE TABLE "EmergencyOverride" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prescriptionId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "supervisorId" TEXT,
    "justification" TEXT NOT NULL,
    "patientCondition" TEXT NOT NULL,
    "alternativesConsidered" TEXT,
    "approvalStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedAt" DATETIME,
    "reviewNotes" TEXT,
    "isEmergency" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EmergencyOverride_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EmergencyOverride_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EmergencyOverride_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Doctor" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyOverride_prescriptionId_key" ON "EmergencyOverride"("prescriptionId");
