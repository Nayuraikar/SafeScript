# Experiment C status: layered engine ablation

**Status: source-level invariants verified; case-level ablation pending.** Existing backend unit tests exercise unknown handling, duplicate ingredient resolution, evidence provenance, model unavailability, and MAJOR precedence (25 backend unit tests pass). They are software tests, not a labeled case-level accuracy dataset. No variant performance CSV is synthesized.

The engine accepts injected dependencies and can support offline variants. A future fixed case set must separate known interaction, known non-interaction, unknown drug, unverified pair and ambiguous identity strata. V7 must be a separate pure test harness and must never toggle production safeguards.
