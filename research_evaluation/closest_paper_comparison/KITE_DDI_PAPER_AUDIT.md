# KITE-DDI primary paper audit

**Audit status:** Complete from the full 16-page open-access publication, including Tables 1–5, figures, methods, results, limitations and the authors' public code repository. The publisher record was independently checked against IEEE Xplore. This is a paper audit, not an independent reproduction.

## Citation and primary sources

Tamir, A., and Yuan, J.-S. (2025). “KITE-DDI: A Knowledge Graph Integrated Transformer Model for Accurately Predicting Drug-Drug Interaction Events From Drug SMILES and Biomedical Knowledge Graph.” *IEEE Access*, 13, 40028–40043. Published 3 March 2025. DOI: [10.1109/ACCESS.2025.3547594](https://doi.org/10.1109/ACCESS.2025.3547594).

- Official IEEE Xplore record: https://ieeexplore.ieee.org/abstract/document/10909071
- Full open-access paper PDF (author-hosted copy, CC BY 4.0 as stated in the article): https://azwad-tamir.github.io/assets/pdf/KITE-DDI.pdf
- Authors' public code repository: https://github.com/azwad-tamir/KiteDDI

The IEEE record identifies the journal, volume, pages, publication date and DOI. The paper PDF was read directly; secondary summaries were not used to establish any reported values below.

## Dataset audit

The paper reports two DrugBank-derived event-prediction datasets:

| Paper dataset | Drugs stated in Dataset section | Drug pairs/event datapoints | Event classes | Source and task |
|---|---:|---:|---:|---|
| Dataset 1 (db1) | 572 | 37,264 | 65 | DrugBank; DDI event types describe changes in metabolism, serum concentration, therapeutic efficacy, adverse-effect severity, QTc risk, excretion, and related mechanisms. Dataset construction follows Deng et al. |
| Dataset 2 (db2) | 1,258 in prose; 1,254 in Table 1 | 325,539 | 100 | DrugBank; event construction follows Lin et al. |

The paper also uses 17,741 unlabeled small-molecule SMILES sourced from DrugBank and ChEMBL for transformer pretraining. Dataset 1's Dataset section describes event datapoints as drug pairs with event labels, while the evaluation pipeline description says a first drug is paired with a randomly selected SMILES; the code and prepared data are needed to resolve precisely how negatives/multiple labels are represented.

The labels are interaction *event types*, not the three severity labels MINOR/MODERATE/MAJOR. Examples in Table 2 include “Drug A metabolism decreases when combined with Drug B,” increased adverse-effect severity, increased/decreased serum concentration, reduced therapeutic efficacy, decreased excretion, increased metabolism, and increased QTc-prolongation risk. The table lists the most common events only; it does not enumerate every one of the 65/100 classes.

### Dataset-count caveats in the publication

The prose says db2 has 1,258 drugs, whereas Table 1 lists 1,254. Table 1's displayed split counts also do not transparently reconcile to the prose total: db1 lists 20,404 training, 5,101 five-fold CV, 10,541 U1, and 1,080 U2; db2 lists 156,713, 39,187, 110,828, and 15,679. The text does not make clear whether these are mutually exclusive partitions, per-fold counts, or counts under another convention. The result tables do not give test-set sizes. These ambiguities are retained rather than silently resolved.

## Inputs, architecture and training

KITE-DDI takes two inputs: paired drug SMILES and drug embeddings derived from DRKG (Drug Repurposing Knowledge Graph). DRKG triples are embedded with PyKEEN TransE and L2-normalized. The SMILES are canonicalized with RDKit; randomized valid SMILES orderings augment training; the pair sequence is tokenized, padded/truncated to 500 tokens, and separated with segment information.

The molecular branch uses an encoder-only transformer with six encoder layers, eight attention heads, model dimension 256 and feed-forward dimension 256, followed by a residual convolutional module repeated eight times and an MLP. The KG branch concatenates the two 400-dimensional drug embeddings (800 dimensions) and processes them using self-attention, layer normalization and flattening. The molecular and KG representations are combined by an MLP and classification head with softmax.

Training is two-stage. The transformer is pretrained by masked language modeling on 17,741 drug SMILES, masking 15% of tokens, using Adam, learning rate 1e-5, batch size 8 and 700 epochs. The application model is fine-tuned with cross-entropy and Adam at learning rate 5e-5, weight decay 1e-5, up to 100 epochs, batch size 32, with 0.1 dropout and validation-loss monitoring. The article reports a single Nvidia RTX 2070 Ti GPU and roughly five hours of training. The result section says five folds are illustrated for db1 validation loss, but the protocol for producing final metrics and aggregation across folds is not fully specified in the article.

## Evaluation protocol and definitions

- **Evaluation:** Table 5 calls one row “Evaluation.” The paper's discussion of the ablation table refers to validation, U1 and U2. The Evaluation row is therefore treated here as the paper's ordinary/validation evaluation result; the article does not explicitly call it a random holdout or fully specify its partition construction. It must not be equated with SafeScript's random pair 80/20 split.
- **U1:** inductive test pairs with one drug absent from training.
- **U2:** inductive test pairs with both drugs absent from training.
- The paper reports counts in Table 1, but the partition arithmetic and exact partition generation are not sufficiently clear to establish equivalence with SafeScript's 20%-drug holdout construction.
- Table 4 reports accuracy, F1, AUPR and AUC for U1/U2 for both datasets. It does not identify F1 averaging in the header. Table 5 explicitly reports macro and weighted F1, precision and recall, plus accuracy and MCC, for Evaluation/U1/U2. The requested preliminary metrics map to Table 5 and are confirmed below.
- Table 4 AUC is ROC-AUC. The paper also includes ROC curves in Fig. 7. No precision/recall operating-point pair is explicitly reported in Table 4; Table 5 gives macro and weighted precision/recall.

## Verified KITE-DDI results (Table 5)

Values are for the Dataset 1 ablation/result rows as supported by the exact agreement between Table 5 U1/U2 weighted F1 and Table 4 Dataset 1 U1/U2 F1. Table 5's Evaluation row is reported without an explicit dataset label; in context it belongs to the ablation evaluation and is shown as “Evaluation (Table 5; dataset label implicit).” Do not infer it is a fully specified random split.

| Split | Accuracy | Macro-F1 | Weighted-F1 | Weighted precision | Macro precision | Weighted recall | Macro recall | ROC-AUC |
|---|---:|---:|---:|---:|---:|---:|---:|
| Evaluation (Table 5) | 0.8901 | 0.6744 | 0.8883 | 0.8896 | 0.7134 | 0.8900 | 0.6562 | Not reported for this row |
| U1 (Table 5; Dataset 1 alignment) | 0.6721 | 0.5118 | 0.6628 | 0.6701 | 0.5580 | 0.6721 | 0.5331 | Table 4: 0.9729 |
| U2 (Table 5; Dataset 1 alignment) | 0.5130 | 0.0657 | 0.4698 | 0.4737 | 0.0860 | 0.5130 | 0.0614 | Table 4: 0.9649 |

Table 4 Dataset 2 has different values: U2 accuracy/F1/AUPR/ROC-AUC = 0.6696/0.6537/0.7197/0.9886; U1 = 0.7909/0.7834/0.8528/0.9948. Those Dataset 2 results are preserved separately in `comparison_metrics.csv`; they are not substituted for Table 5's macro/weighted-F1 rows.

The preliminary values supplied for this audit are verified: Evaluation macro/weighted F1 0.6744/0.8883; U1 0.5118/0.6628; U2 0.0657/0.4698. Their source is Table 5. U1/U2 weighted values also agree with the Table 4 Dataset 1 F1 entries. The Table 5 Evaluation row is not explicitly assigned to a dataset in its row label.

## Ablation findings

Table 5 progressively compares BERT_base, BERT_small, BERT_large, TRFM_conv, TRFM_conv with linear encoder, TRFM_pretrained, and KITE-DDI (with MSEDDI as external benchmark). On the Evaluation row, macro-F1 progresses from 0.4092 (BERT_base) to 0.6744 (KITE-DDI); weighted-F1 from 0.6778 to 0.8883. On U1, macro-F1 is 0.2575 for BERT_base, 0.4409 for pretrained transformer, and 0.5118 for KITE-DDI. On U2, macro-F1 is 0.0428, 0.1199 and 0.0657 respectively: the full model does not lead all macro metrics there, although KITE-DDI has the highest U2 accuracy, weighted-F1 and weighted recall in the displayed ablation rows. The KG integration and pretraining are thus not uniformly improving every class-balanced measure on the very small U2 test set.

Dataset 1 Table 4 reports KITE-DDI U1/U2 ROC-AUC of 0.9729/0.9649 and AUPR of 0.6727/0.4648. Dataset 2's ROC-AUC/AUPR are higher as stated above. Fig. 7 reports averaged train/validation/U1/U2 ROC curves and selected Dataset 2 per-class curves; it is not a per-class recall table.

## Limitations stated by the authors and audit observations

The authors identify the deep transformer/data requirement, two-stage pretraining then fine-tuning, stronger performance with structurally diverse molecules, SMILES restriction to small molecules (excluding RNA-based drugs), and the need for more examples of rare DDI events. Their sequence-length analysis says U2 accuracy falls to zero beyond 225 tokens because only two U2 samples fall in that region, underscoring the small-subset limitation.

Additional reproducibility cautions visible in the paper: db2 drug counts disagree between prose and Table 1; Table 1 partition counts are not clearly reconciled to dataset totals; “Evaluation” is not described as a random split with enough detail to reconstruct it; table test sizes and per-class recall are absent; reported dataset labels are interaction event classes rather than severity; and the reference code requires separate dataset/model files obtained through a linked Google Drive item. These issues do not negate the reported results but limit exact protocol alignment and reproduction.

## Public reproducibility assets

The authors' GitHub repository is public and marked MIT. Its README asks users to install pinned Python/PyTorch/CUDA-related dependencies and download dataset/model files from Google Drive; it provides db1/db2 train/eval scripts. Code is available, but the full data/model bundle is not directly in the repository. No matching DrugBank event dataset is present in SafeScript, and the available SafeScript DDInter exports encode a different target. A fair reproduction on the same dataset and labels was therefore not run. See `reproduction_feasibility.md`.
