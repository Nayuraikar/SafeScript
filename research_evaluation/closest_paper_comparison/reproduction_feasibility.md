# KITE-DDI reproduction feasibility

## Availability

- **Publication:** open access under CC BY 4.0, independently inspected as the primary source. IEEE Xplore record and full paper links are in `KITE_DDI_PAPER_AUDIT.md`.
- **Code:** public author repository at https://github.com/azwad-tamir/KiteDDI; repository declares MIT license and includes db1/db2 evaluation and training scripts.
- **Data and saved model assets:** repository README links to an external Google Drive bundle rather than storing all input data/models in Git. The paper describes DrugBank DDI event datasets, DRKG triples, and unlabeled DrugBank/ChEMBL SMILES.
- **Technical requirements:** README pins NumPy, pandas, PyTorch 2.2.2 CUDA 12.1, RDKit and scikit-learn. The paper reports training on an Nvidia RTX 2070 Ti for approximately five hours. Full training is not a lightweight local reproduction.

## Decision

**A fair reproduction compatible with SafeScript's existing experiment is not feasible from the current workspace.** SafeScript contains DDInter-derived positive pairs labeled MINOR/MODERATE/MAJOR. KITE-DDI's benchmarks are DrugBank-derived event-type datasets with 65/100 classes. The raw pairs, event labels, split files, and drug identity namespace do not align. Mapping severity to event labels would invent semantics and is prohibited. Treating absent DDInter pairs as negatives would also invent labels.

The public code and separate bundle make a stand-alone KITE-DDI reproduction potentially feasible if the external files are accessible and compatible hardware/software are provisioned. That would reproduce the paper's task, not create a common SafeScript benchmark. No data bundle was downloaded and no SafeScript production model, database, feature pipeline, or active artifact was modified. A future common-benchmark study would first need legally accessible raw DrugBank data and harmonized identities/labels, or a separately approved experiment on shared event-labeled data.

## Minimum requirements for a future reproduction

1. Obtain and record license/terms for the exact DrugBank-derived benchmark and the linked prepared data/model bundle.
2. Pin the repository commit, Python/CUDA environment, package versions, data hashes and pretrained checkpoints.
3. Resolve the paper's 1,258 versus 1,254 db2 drug count and the split-count reconciliation from source code/data.
4. Reconstruct the exact Evaluation, U1 and U2 row membership, including per-class support, and retain predictions.
5. Run the authors' baseline code under a documented budget; separately report any deviations from published protocol.
6. Keep all outputs isolated in research evaluation; never load or overwrite SafeScript production models.
