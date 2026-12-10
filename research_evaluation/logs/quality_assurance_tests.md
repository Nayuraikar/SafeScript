# Quality assurance test record

Executed 2026-12-11 from project virtual environments:

- `cd ai_service && ./venv/bin/python -m unittest discover -s tests -v` — 16 passed, 0 failed. Full captured output: `ddi_unit_tests.log`.
- `cd backend && npm test` — 25 passed, 0 failed.
- `cd backend && npm run test:integration` — 14 passed, 0 failed. The integration harness copies the source SQLite database to a temporary directory, directs model artifacts to a temporary directory, and removes those temporary files after the run.

The Python tests emitted scikit-learn pickle version compatibility warnings because the current environment differs from the model manifest version. These warnings did not fail tests. No frontend build was run because no frontend file was modified.
