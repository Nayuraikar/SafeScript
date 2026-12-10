# Literature comparison

This is a scoped literature map, not a PRISMA systematic review. Bibliographic facts with reliable source records are represented in the CSV/BibTeX. Papers with unresolved volume/page/author fields are explicitly flagged and excluded from the verified BibTeX subset where DOI/title cannot be safely rendered. Before submission, recheck all citation fields against publisher/Crossref records and inspect full methods/results for any quantitative statement.

## A. Direct quantitative comparison

None. The cited work uses different datasets, endpoint labels (event types, reported DDI associations, or clinical review outcomes), feature sources, and evaluation splits. SafeScript's bundle reports severity classes and cannot be quantitatively ranked against these studies without matched data and protocols.

## B. Methodological comparison

Recent DDI papers commonly explore molecular graphs, SMILES, knowledge graphs, multimodal fusion and cold-start splits (DDIMDL; SumGNN; MUFFIN; MFFGNN; EmerGNN; DGNN-DDI; KITE-DDI). These methods target representation learning and interaction/event prediction. SafeScript instead uses a tabular symmetric pair representation and LightGBM to assign severity among already listed DDInter interactions. The tasks are not equivalent. KITE-DDI is an IEEE Access example; other papers are not labeled IEEE Access.

## C. Architectural comparison

Clinical decision-support reviews emphasize that standalone model performance does not establish clinician or patient benefit. SafeScript's deterministic evidence floor, explicit unknown/unverified states, and admin-governed candidate lifecycle are architectural properties. The current project has not measured whether these reduce harmful misses, reviewer burden, or false reassurance in prospective clinical use. The systematic review of clinician+ML performance also counsels against inferring improved human performance from model scores alone.

## Verified source records and limits

- R4 and R5: PubMed records; R6: original JAMA Network Open PDF; R7: full PMC article; R8: Springer/BMC publisher article; R10: PLOS original article; R14: PubMed record; R15: PubMed result; R16: full IEEE Access article PDF.
- R1-R3 and R11-R13, R18 were located through publisher or bibliographic records. Full article details/results were not all independently extracted in this pass. CSV flags these limitations rather than filling in uncertain metric values.
- R17 has an incomplete DOI in the search result and is not a verified citation; it should not be cited until confirmed.

No paper is presented as direct evidence that SafeScript outperforms another system.
