#!/usr/bin/env python3
"""Read-only provenance inventory for SafeScript research evaluation."""
import argparse
import csv
import hashlib
import importlib.metadata
import json
import platform
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(__file__).resolve().parent
DDI = ROOT / "ai_service/ddi_model/ddi-20261208-ed1d56da32967755"


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", action="store_true", help="write read-only provenance inventory")
    args = parser.parse_args()
    if not args.inventory:
        parser.error("only --inventory is currently available; model benchmarks require source pairs and split files")

    bundle = json.loads((DDI / "manifest.json").read_text())
    paths = [*sorted(DDI.iterdir()), *sorted((ROOT / "Dataset").glob("ddinter_downloads_code_*.csv")), ROOT / "ai_service/ai_brain.pkl",
             ROOT / "ai_service/medical_training_data.csv",
             ROOT / "ai_service/feedback_data.csv",
             ROOT / "backend/src/data/ddi_lookup.json"]
    files = []
    for path in paths:
        if path.is_file():
            files.append({"path": path.relative_to(ROOT).as_posix(), "bytes": path.stat().st_size, "sha256": sha256(path)})

    output = {
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "read_only": True,
        "python": platform.python_version(),
        "platform": platform.platform(),
        "packages": {name: importlib.metadata.version(name) for name in
                     ("numpy", "pandas", "scikit-learn", "lightgbm", "joblib", "scipy", "matplotlib")
                     if _has_package(name)},
        "missing_packages": [name for name in ("matplotlib",) if not _has_package(name)],
        "ddi_manifest_claims": {key: bundle.get(key) for key in
                                 ("model_version", "data_hash", "n_pairs", "n_drugs", "versions")},
        "files": files,
        "excluded_sensitive_paths": ["backend/prisma/dev.db", "backend/prisma/prisma/dev.db"],
        "note": "Raw DDInter source export hashes and bundle artifact hashes are included; active model historical split membership remains unavailable.",
    }
    target = OUT / "manifests/artifact_inventory.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(output, indent=2, sort_keys=True) + "\n")
    with (OUT / "manifests/file_checksums.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=("path", "bytes", "sha256"))
        writer.writeheader()
        writer.writerows(files)
    print(f"Wrote read-only inventory for {len(files)} files to {target.relative_to(ROOT)}")


def _has_package(name):
    try:
        importlib.metadata.version(name)
        return True
    except importlib.metadata.PackageNotFoundError:
        return False


if __name__ == "__main__":
    main()
