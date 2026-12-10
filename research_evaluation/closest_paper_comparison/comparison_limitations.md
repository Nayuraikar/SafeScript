# Comparison limitations

1. **Not a common benchmark.** KITE-DDI uses DrugBank event datasets with 65/100 event classes; SafeScript uses DDInter interaction records with three severity labels. No defensible label mapping exists.
2. **Split labels are not sufficient proof of equivalence.** KITE-DDI U1/U2 have compatible high-level definitions (one or both drugs unseen), but its partition recipe and displayed counts are incompletely described. SafeScript uses explicit 20% drug holdouts and reports exact identity overlap.
3. **Random/evaluation does not mean the same thing.** KITE-DDI Table 5 says “Evaluation” and elsewhere describes validation; it does not establish a random pair holdout. SafeScript's is an explicit random pair 80/20 split. Marked as non-equivalent.
4. **Class metrics depend on label mix.** Macro-F1, weighted-F1 and accuracy cannot be ranked across the different label distributions and taxonomies.
5. **Different features and learning systems.** KITE-DDI combines SMILES sequence modeling with DRKG TransE embeddings. SafeScript uses hand-engineered/descriptive drug-pair features and LightGBM.
6. **Not all KITE-DDI protocol details are reconstructible from the paper.** Dataset 2 drug count differs in prose/Table 1; split counts do not transparently sum to source totals; test sizes and full per-class recall are not reported.
7. **SafeScript numbers are research candidate results.** The 0.6826/0.6133/0.5184 macro-F1 values are for newly trained LightGBM candidates, not the deployed model. The deployed artifact was trained on the same source pairs and is excluded from new scoring to prevent leakage.
8. **SafeScript probabilities are uncalibrated candidate outputs.** The evaluation uses argmax classification, not the deployed threshold/calibration policy.
9. **Uncertainty is not directly comparable.** SafeScript intervals are pair-bootstrap intervals and do not model drug clustering. KITE-DDI does not report confidence intervals in the cited tables.
10. **No clinical evidence.** Neither these benchmark results nor source-level implementation checks establish clinical effectiveness, patient benefit, or reduced medication harm.
11. **No direct reproduction.** Public KITE-DDI code exists, but its DrugBank dataset/model bundle is linked separately and the available SafeScript DDInter data do not align with its event labels. No cross-dataset remapping or invented labels were used.
