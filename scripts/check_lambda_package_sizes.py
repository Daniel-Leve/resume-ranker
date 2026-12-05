#!/usr/bin/env python3
"""Check SAM Lambda artifacts before deployment without reading secret contents."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import yaml


LIMIT_BYTES = 262_144_000  # Lambda ZIP plus layers uncompressed quota (250 MiB)
WARNING_BYTES = 200 * 1024 * 1024
FUNCTIONS = (
    "ApplicationApiHandler",
    "PostConfirmationWorker",
    "IndexingWorker",
    "ScreeningWorker",
)
UNEXPECTED_PARTS = {
    "frontend", "node_modules", ".git", ".venv", "tests", "docs", "output",
    "__pycache__", ".pytest_cache",
}
SENSITIVE_NAMES = {".env", "credentials", "samconfig.toml"}


def bytes_in(path: Path) -> int:
    return sum(item.stat().st_size for item in path.rglob("*") if item.is_file())


def findings(path: Path) -> tuple[list[str], list[str]]:
    # Only a top-level development directory is evidence that project files were
    # copied into the deployment package.  Third-party wheels commonly contain
    # their own ``tests`` or ``docs`` folders, which are not project test code.
    unexpected: set[str] = set()
    sensitive: set[str] = set()
    for item in path.iterdir():
        if item.name in UNEXPECTED_PARTS:
            unexpected.add(item.name)
    for item in path.rglob("*"):
        if item.name in SENSITIVE_NAMES or item.name.startswith(".env."):
            sensitive.add(item.relative_to(path).as_posix())
    return sorted(unexpected), sorted(sensitive)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-dir", type=Path, default=Path(".aws-sam/build"))
    parser.add_argument(
        "--template", type=Path, default=Path(".aws-sam/build/template.yaml"),
        help="Built SAM template used to discover any Lambda layers.",
    )
    args = parser.parse_args()

    failed = False
    print(f"Lambda uncompressed package limit: {LIMIT_BYTES:,} bytes (250.00 MiB)")
    print(f"Warning threshold: {WARNING_BYTES:,} bytes (200.00 MiB)\n")
    for function in FUNCTIONS:
        path = args.build_dir / function
        if not path.is_dir():
            print(f"FAIL  {function}: artifact missing at {path}")
            failed = True
            continue
        size = bytes_in(path)
        status = "FAIL" if size >= LIMIT_BYTES else "WARN" if size >= WARNING_BYTES else "PASS"
        unexpected, sensitive = findings(path)
        print(f"{status:<5} {function:<24} {size:>12,} bytes  ({size / 1024 / 1024:6.2f} MiB)")
        if unexpected:
            print("      unexpected development paths: " + ", ".join(unexpected))
            failed = True
        if sensitive:
            print("      sensitive/config file names present (contents not read): " + ", ".join(sensitive))
            failed = True
        failed |= status == "FAIL"

    # Layers count toward the same uncompressed 250 MiB Lambda quota.  There
    # are no layers in the current template, but discover and report them so a
    # later change cannot bypass this pre-deployment check.
    if args.template.is_file():
        class _Loader(yaml.SafeLoader):
            pass

        _Loader.add_multi_constructor(
            "!", lambda loader, suffix, node: loader.construct_scalar(node)
            if isinstance(node, yaml.ScalarNode)
            else loader.construct_sequence(node)
            if isinstance(node, yaml.SequenceNode)
            else loader.construct_mapping(node),
        )
        resources = yaml.load(args.template.read_text(encoding="utf-8"), Loader=_Loader).get("Resources", {})
        layers = [name for name, value in resources.items() if value.get("Type") == "AWS::Serverless::LayerVersion"]
        if not layers:
            print("\nNo Lambda layers declared in the built template.")
        else:
            print("\nDeclared Lambda layers (their content is included in the Lambda quota):")
            for layer in layers:
                print(f"  {layer} (inspect its built ContentUri before deployment)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
