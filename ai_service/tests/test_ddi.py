"""Model-integrity and DDI service tests.

Run with:
    cd ai_service && ./venv/bin/python -m unittest discover -s tests -v
"""

import hashlib
import json
import os
import sys
import unittest
import warnings

try:
    from sklearn.exceptions import InconsistentVersionWarning

    warnings.filterwarnings("ignore", category=InconsistentVersionWarning)
except Exception:
    pass

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(HERE, "ddi_model", "ddi-20261208-ed1d56da32967755")

sys.path.insert(0, HERE)
sys.path.insert(0, MODEL_DIR)


class ManifestIntegrityTests(unittest.TestCase):
    def test_every_manifest_artifact_matches_sha256(self):
        manifest_path = os.path.join(MODEL_DIR, "manifest.json")
        with open(manifest_path, "r", encoding="utf-8") as fh:
            manifest = json.load(fh)

        self.assertEqual(manifest["n_drugs"], 1412)
        self.assertEqual(manifest["n_pairs"], 90350)
        self.assertFalse(manifest["smoke"])

        for name, expected in manifest["sha256"].items():
            path = os.path.join(MODEL_DIR, name)
            with open(path, "rb") as fh:
                actual = hashlib.sha256(fh.read()).hexdigest()
            self.assertEqual(actual, expected, f"hash mismatch for {name}")


class DDIModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from ddi_service import DDIModel

        cls.model = DDIModel(MODEL_DIR)

    def test_version_and_vocabulary(self):
        self.assertEqual(self.model.version, "ddi-20261208-ed1d56da32967755")
        self.assertEqual(len(self.model.idx), 1412)
        self.assertEqual(self.model.classes, ["Minor", "Moderate", "Major"])
        self.assertAlmostEqual(self.model.thr, 0.15)

    def test_feature_dimensions_match_exported_booster(self):
        import numpy as np

        features = np.load(os.path.join(MODEL_DIR, "drug_features.npz"))
        self.assertEqual(features["D"].shape, (1412, 82))
        self.assertEqual(features["FPpacked"].shape, (1412, 128))
        self.assertEqual(self.model.booster.num_feature(), 246)
        self.assertEqual(features["D"].shape[1] * 3, self.model.booster.num_feature())

    def test_known_major_pair(self):
        result = self.model.predict("warfarin", "ibuprofen")
        self.assertEqual(result["prediction"], "MAJOR")
        self.assertEqual(result["model_version"], self.model.version)
        self.assertIn("probabilities", result)
        self.assertTrue(result["major_flag_at_recall_floor"])

    def test_unknown_drug_is_never_safe(self):
        result = self.model.predict("guaifenesin", "warfarin")
        self.assertEqual(result["prediction"], "UNKNOWN")
        self.assertNotIn("probabilities", result)

    def test_model_has_no_safe_class(self):
        self.assertNotIn("Safe", self.model.classes)
        self.assertNotIn("None", self.model.classes)


class ServiceEndpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import main as service

        cls.service = service

    def test_health_reports_bundle(self):
        health = self.service.ddi_health()
        self.assertEqual(health["status"], "ok")
        self.assertEqual(health["n_drugs"], 1412)
        self.assertIn("never", health["note"])

    def test_alias_aspirin_is_normalised(self):
        result = self.service._ddi_predict_one("Aspirin", "Warfarin")
        self.assertEqual(result["prediction"], "MAJOR")

    def test_alias_paracetamol_is_normalised(self):
        result = self.service._ddi_predict_one("Paracetamol", "Warfarin")
        self.assertIn(result["prediction"], {"MINOR", "MODERATE", "MAJOR"})

    def test_uncovered_drug_returns_unknown(self):
        result = self.service._ddi_predict_one("Guaifenesin", "Warfarin")
        self.assertEqual(result["prediction"], "UNKNOWN")
        self.assertEqual(result["advisory"], False)

    def test_batch_preserves_order(self):
        class Pair:
            def __init__(self, a, b):
                self.drug_a = a
                self.drug_b = b

        class Batch:
            pairs = [Pair("warfarin", "ibuprofen"), Pair("guaifenesin", "warfarin")]

        response = self.service.ddi_batch(Batch())
        self.assertTrue(response["available"])
        self.assertEqual(response["results"][0]["prediction"], "MAJOR")
        self.assertEqual(response["results"][1]["prediction"], "UNKNOWN")

    def test_context_endpoint_contract(self):
        class Payload:
            age = 68
            kidney = "LOW"
            liver = "NORMAL"
            admitted = "Outpatient"
            drugA_class = "Statin"
            pathwayA = "CYP3A4"
            doseA = "MEDIUM"
            drugB_class = "Anticoagulant"
            pathwayB = "Liver"
            doseB = "MEDIUM"

        result = self.service.predict_risk(Payload())
        self.assertIn("prediction", result)
        self.assertIn("advisory", result)
        self.assertTrue(result["advisory"])

    def test_authorised_context_reload_uses_separate_candidate_and_pointer(self):
        import shutil
        import tempfile
        from unittest.mock import patch
        from fastapi import HTTPException

        service = self.service
        original = (service.HERE, service.active_pointer, service.context_model, service.context_model_path, service.context_model_version)
        with tempfile.TemporaryDirectory(prefix="safescript-model-reload-") as root:
            candidate_dir = os.path.join(root, "candidate_batches")
            os.makedirs(candidate_dir)
            candidate = os.path.join(candidate_dir, "fixture.pkl")
            shutil.copyfile(os.path.join(HERE, "ai_brain.pkl"), candidate)
            try:
                service.HERE = root
                service.active_pointer = os.path.join(root, "active_context_model.json")
                with patch.dict(os.environ, {"SAFESCRIPT_MODEL_ADMIN_TOKEN": "test-secret"}):
                    with self.assertRaises(HTTPException) as denied:
                        service.reload_context_model(service.ContextReloadRequest(model_path="candidate_batches/fixture.pkl", model_version="fixture"), admin_token="bad")
                    self.assertEqual(denied.exception.status_code, 403)
                    result = service.reload_context_model(service.ContextReloadRequest(model_path="candidate_batches/fixture.pkl", model_version="fixture"), admin_token="test-secret")
                self.assertEqual(result["status"], "RELOADED")
                with open(service.active_pointer, "r", encoding="utf-8") as fh:
                    self.assertEqual(json.load(fh), {"modelPath": "candidate_batches/fixture.pkl", "modelVersion": "fixture"})
                self.assertEqual(service.context_model_version, "fixture")
            finally:
                service.HERE, service.active_pointer, service.context_model, service.context_model_path, service.context_model_version = original

    def test_order_invariance_matches_exported_self_test(self):
        for drug_a, drug_b in [
            ("warfarin", "ibuprofen"),
            ("warfarin", "aspirin"),
            ("metformin", "acetaminophen"),
            ("amoxicillin", "omeprazole"),
            ("atorvastatin", "amlodipine"),
        ]:
            with self.subTest(pair=(drug_a, drug_b)):
                forward = self.service._ddi_predict_one(drug_a, drug_b)
                reverse = self.service._ddi_predict_one(drug_b, drug_a)
                self.assertIn(forward["prediction"], {"MINOR", "MODERATE", "MAJOR"})
                self.assertEqual(forward["prediction"], reverse["prediction"])
                for label, probability in forward["probabilities"].items():
                    self.assertAlmostEqual(probability, reverse["probabilities"][label], places=7)

    def test_model_failure_returns_unknown_and_unavailable_health(self):
        original_model = self.service.ddi_model
        original_error = self.service.ddi_load_error
        try:
            self.service.ddi_model = None
            self.service.ddi_load_error = "test model failure"
            self.assertEqual(self.service._ddi_predict_one("warfarin", "ibuprofen")["prediction"], "UNKNOWN")
            with self.assertRaises(Exception) as raised:
                self.service.ddi_health()
            self.assertEqual(getattr(raised.exception, "status_code", None), 503)
        finally:
            self.service.ddi_model = original_model
            self.service.ddi_load_error = original_error

    def test_inference_exception_returns_unknown(self):
        original_model = self.service.ddi_model

        class BrokenModel:
            version = "test-broken"

            @staticmethod
            def predict(_drug_a, _drug_b):
                raise RuntimeError("internal diagnostic")

        try:
            self.service.ddi_model = BrokenModel()
            result = self.service._ddi_predict_one("warfarin", "ibuprofen")
            self.assertEqual(result["prediction"], "UNKNOWN")
            self.assertEqual(result["reason"], "DDI inference failed; clinician review required")
            self.assertNotIn("internal diagnostic", result["reason"])
        finally:
            self.service.ddi_model = original_model


if __name__ == "__main__":
    unittest.main()
