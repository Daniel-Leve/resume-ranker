#!/usr/bin/env python3
"""Create minimal, reproducible SAM CodeUri staging directories.

The application source remains in its normal repository locations.  This script
copies only the runtime modules a Lambda imports into ``.lambda-src`` and writes
the matching runtime dependency manifest for SAM's Python builder.  The staging
directory is generated and deliberately ignored by Git.

Run this before ``sam build`` (or use ``scripts/build-lambdas.ps1``).
"""

from __future__ import annotations

import shutil
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / ".lambda-src"

# Direct requirements only.  pip resolves their runtime transitive dependencies;
# test tools and libraries for other Lambda functions are intentionally absent.
FUNCTIONS: dict[str, dict[str, object]] = {
    "application-api": {
        "packages": ("api", "phase2", "phase4"),
        "requirements": (
            "boto3==1.43.98",
            "certifi==2026.7.22",
            "pymongo==4.18.1",
            "python-dotenv==1.2.3",
            "groq>=0.11.0",
            "rapidfuzz>=3.0.0",
        ),
    },
    "post-confirmation": {
        "packages": ("api",),
        "requirements": (
            "certifi==2026.7.22",
            "pymongo==4.18.1",
        ),
    },
    "indexing-worker": {
        "packages": ("api", "phase2"),
        "requirements": (
            "boto3==1.43.98",
            "certifi==2026.7.22",
            "pymongo==4.18.1",
            "python-dotenv==1.2.3",
            "voyageai==0.5.0",
        ),
    },
    "screening-worker": {
        # Phase 4 is executed by this existing SQS worker after ranking and when
        # a recruiter resumes an already-ranked run.  Keep its runtime modules
        # and direct dependencies with the worker; do not fall back to copying
        # the repository root into every Lambda artifact.
        "packages": ("api", "phase2", "phase3", "phase4"),
        "requirements": (
            "boto3==1.43.98",
            "certifi==2026.7.22",
            "pymongo==4.18.1",
            "python-dotenv==1.2.3",
            "voyageai==0.5.0",
            "groq>=0.11.0",
            "rapidfuzz>=3.0.0",
        ),
    },
}


def _ignore(_: str, names: list[str]) -> set[str]:
    """Exclude non-runtime code and generated files from every staging copy."""
    return {
        name
        for name in names
        if name in {"tests", "__pycache__", ".pytest_cache"}
        or name.endswith((".pyc", ".pyo"))
    }


def main() -> None:
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)
    OUTPUT.mkdir()

    for name, spec in FUNCTIONS.items():
        destination = OUTPUT / name
        destination.mkdir()
        for package in spec["packages"]:  # type: ignore[index]
            shutil.copytree(ROOT / str(package), destination / str(package), ignore=_ignore)
        requirements = "\n".join(spec["requirements"]) + "\n"  # type: ignore[index]
        (destination / "requirements.txt").write_text(requirements, encoding="utf-8")
        print(f"Prepared {destination.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
