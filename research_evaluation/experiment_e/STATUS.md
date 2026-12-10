# Experiment E status: feedback governance

**Partial software verification completed.** `npm test` passed 25 backend unit tests and `npm run test:integration` passed 14 integration tests. The integration test copies the pre-existing SQLite database to a temporary directory and redirects AI artifacts to temporary storage; it cleans the temporary directory after the run. No production database, model or deployment was changed.

Executed coverage includes pending submission, unauthenticated rejection, doctor/admin review authorization, review recording, compatible feedback eligibility, minimum-count blocking, isolated candidate creation, explicit admin deployment, deployment history, and rollback. Unit tests also verify that a DDI MINOR label is not mapped to the context target. Synthetic feedback fixtures in the integration test are software test data only.

The requested matrix is not complete. Explicit request-level coverage is still needed for patient-role denial, duplicate idempotency, rejected/pending/ineligible exclusion combinations, DDI/context cross-target isolation, failed evaluation blocking, and unauthorized deploy/rollback. The unstructured legacy feedback CSV was not used, and no real feedback or training candidate was created.
