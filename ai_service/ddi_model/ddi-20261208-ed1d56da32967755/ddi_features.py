
import numpy as np
N_DESC, N_SVD, N_ATC = 10, 64, 8
USE_SIM = False   # Tanimoto similarity: ablation showed no contribution, so it is off (flip to re-test)
def feature_groups():
    blk = ["desc"] * N_DESC + ["fp"] * N_SVD + ["atc"] * N_ATC
    return np.array(blk * 3 + (["sim"] if USE_SIM else []))
def tanimoto_rows(fa, fb):
    fa = fa.astype(np.float32); fb = fb.astype(np.float32)
    inter = (fa * fb).sum(1); union = fa.sum(1) + fb.sum(1) - inter
    return inter / np.maximum(union, 1.0)
def sym_pair_features(Da, Db, fpa=None, fpb=None):
    parts = [Da + Db, np.abs(Da - Db), Da * Db]
    if USE_SIM: parts.append(tanimoto_rows(fpa, fpb)[:, None])
    return np.hstack(parts).astype(np.float32)
