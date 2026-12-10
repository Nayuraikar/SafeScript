# Experiment B status: baselines

**Status: fixed-budget research-candidate comparison executed.** Majority-class dummy, stratified dummy, scaled logistic regression, 100-tree random forest and 300-tree LightGBM candidates use identical pairs/features under each split. Learned scaling is fit on training rows only. This initial comparison did not use nested CV or a broad tuning search; do not treat it as the final tuned benchmark. Results are in `experiment_b_baseline_comparison.csv`. The deployed booster is omitted because it saw all available labeled pairs during training.
