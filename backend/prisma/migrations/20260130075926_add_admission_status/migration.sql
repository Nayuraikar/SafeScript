-- RedefineTables
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Patient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "dateOfBirth" DATETIME NOT NULL,
    "kidneyFunction" TEXT NOT NULL DEFAULT 'NORMAL',
    "liverFunction" TEXT NOT NULL DEFAULT 'NORMAL',
    "admissionStatus" TEXT NOT NULL DEFAULT 'OUTPATIENT'
);
INSERT INTO "new_Patient" ("dateOfBirth", "id", "kidneyFunction", "liverFunction", "name") SELECT "dateOfBirth", "id", "kidneyFunction", "liverFunction", "name" FROM "Patient";
DROP TABLE "Patient";
ALTER TABLE "new_Patient" RENAME TO "Patient";
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
