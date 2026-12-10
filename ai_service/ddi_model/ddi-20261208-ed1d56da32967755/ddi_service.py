"""Drop-in inference module for SafeScript's FastAPI service. Verifies artifact hashes; unseen drug -> UNKNOWN (backend must FAIL CLOSED).
NOTE: the model only grades severity of an interaction; it has no 'no-interaction' class. Do not use it to alert on pairs DDInter does not list."""
import os, json, hashlib
import numpy as np, lightgbm as lgb, joblib
from ddi_features import sym_pair_features
HERE = os.path.dirname(os.path.abspath(__file__))
def _sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""): h.update(ch)
    return h.hexdigest()
class DDIModel:
    def __init__(self, art_dir=HERE):
        man = json.load(open(os.path.join(art_dir, "manifest.json")))
        for fn, h in man["sha256"].items():
            if _sha(os.path.join(art_dir, fn)) != h: raise RuntimeError(f"artifact hash mismatch: {fn}")
        self.booster = lgb.Booster(model_file=os.path.join(art_dir, "ddi_lgbm.txt"))
        self.iso = joblib.load(os.path.join(art_dir, "calib.joblib"))
        z = np.load(os.path.join(art_dir, "drug_features.npz"))
        self.D = z["D"]; self.FP = np.unpackbits(z["FPpacked"], axis=1)[:, :1024]; self.idx = {k: i for i, k in enumerate(z["keys"].tolist())}
        th = json.load(open(os.path.join(art_dir, "thresholds.json"))); self.thr, self.classes = th["major_threshold"], th["classes"]
        self.version = man["model_version"]
    def predict(self, name_a, name_b):
        ka, kb = name_a.strip().lower(), name_b.strip().lower()
        if ka not in self.idx or kb not in self.idx:
            return {"prediction": "UNKNOWN", "reason": "drug not in model vocabulary", "model_version": self.version}
        a, b = self.idx[ka], self.idx[kb]
        X = sym_pair_features(self.D[[a]], self.D[[b]], self.FP[[a]], self.FP[[b]])
        p = self.booster.predict(X, num_iteration=self.booster.best_iteration or None)[0]
        q = np.array([self.iso[k].predict([p[k]])[0] for k in range(3)]) + 1e-6; p = q / q.sum()
        pred = 2 if p[2] >= self.thr else int(np.argmax(p[:2]))
        return {"prediction": self.classes[pred].upper(), "probabilities": dict(zip(self.classes, map(float, p))),
                "major_flag_at_recall_floor": bool(p[2] >= self.thr), "model_version": self.version}
