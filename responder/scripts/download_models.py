#!/usr/bin/env python3
"""Cross-platform AI model installer for RAKSHAK Responder.

Checks whether required local AI models exist under ``responder/model/`` and
downloads any missing or incomplete models into their respective subfolders.
Supports ``huggingface_hub`` when installed, with a pure-stdlib HTTPS fallback
so models can be fetched before Python packages are installed.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Optional

DEFAULT_BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_MODEL_DIR = DEFAULT_BASE_DIR / "model"
HF_HUB_BASE = "https://huggingface.co"


@dataclass(frozen=True)
class ModelSpec:
    """Declarative specification for a local model directory."""

    name: str
    repo_id: str
    subdir: str
    required_files: tuple[str, ...]
    description: str


MODEL_REGISTRY: tuple[ModelSpec, ...] = (
    ModelSpec(
        name="laya-multilingual",
        repo_id="convaiinnovations/laya-multilingual",
        subdir="laya-multilingual",
        required_files=(
            "config.json",
            "model.safetensors",
            "rl_agent_config.json",
            "encoder/config.json",
            "tokenizer/tokenizer.json",
            "tokenizer/tokenizer_config.json",
        ),
        description="Laya Multilingual emergency priority & division routing model",
    ),
    ModelSpec(
        name="cactus-mirage",
        repo_id="Cactus-Compute/mirage",
        subdir="cactus-mirage",
        required_files=(
            "config.json",
            "mirage.cact",
            "mirage.safetensors",
            "assets/overview.png",
        ),
        description="Cactus Mirage local vision & OCR hazard analysis model",
    ),
)


def _safe_target_path(root: Path, rel_path: str) -> Path:
    """Resolve a POSIX-style relative path safely inside ``root``."""
    parts = [p for p in rel_path.replace("\\", "/").split("/") if p and p != "."]
    if not parts or any(p == ".." for p in parts):
        raise ValueError(f"Unsafe relative path in model file list: {rel_path!r}")
    resolved_root = root.resolve()
    candidate = (resolved_root / Path(*parts)).resolve()
    try:
        candidate.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError(f"Path escapes model directory: {rel_path!r}") from exc
    return candidate


def get_missing_files(spec: ModelSpec, model_dir: Path = DEFAULT_MODEL_DIR) -> list[str]:
    """Return relative paths of required files that are missing or empty."""
    target_dir = model_dir / spec.subdir
    if not target_dir.is_dir():
        return list(spec.required_files)

    missing: list[str] = []
    for rel_path in spec.required_files:
        file_path = _safe_target_path(target_dir, rel_path)
        if not file_path.is_file() or file_path.stat().st_size <= 0:
            missing.append(rel_path)
    return missing


def is_model_present(spec: ModelSpec, model_dir: Path = DEFAULT_MODEL_DIR) -> bool:
    """Return True when every required file for ``spec`` exists and is non-empty."""
    return len(get_missing_files(spec, model_dir)) == 0


def _fetch_hf_repo_files(repo_id: str, hub_base: str = HF_HUB_BASE, timeout: float = 20.0) -> list[str]:
    """Fetch the list of files in a Hugging Face repo via its REST API."""
    api_url = f"{hub_base.rstrip('/')}/api/models/{repo_id}"
    req = urllib.request.Request(api_url, headers={"User-Agent": "rakshak-responder-installer/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    siblings = payload.get("siblings") or []
    files = [str(item["rfilename"]) for item in siblings if isinstance(item, dict) and item.get("rfilename")]
    return files


def _download_file_stdlib(url: str, dest_path: Path, timeout: float = 120.0) -> None:
    """Download a single URL atomically via a temporary ``.part`` file."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest_path.with_name(f"{dest_path.name}.part")
    req = urllib.request.Request(url, headers={"User-Agent": "rakshak-responder-installer/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp, tmp_path.open("wb") as out:
            shutil.copyfileobj(resp, out, length=1024 * 1024)
        if not tmp_path.is_file() or tmp_path.stat().st_size <= 0:
            raise IOError(f"Downloaded empty file from {url}")
        os.replace(tmp_path, dest_path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


def _download_with_hf_hub(spec: ModelSpec, target_dir: Path) -> bool:
    """Attempt download using ``huggingface_hub.snapshot_download`` if available."""
    try:
        from huggingface_hub import snapshot_download  # type: ignore
    except ImportError:
        return False

    target_dir.mkdir(parents=True, exist_ok=True)
    snapshot_download(repo_id=spec.repo_id, local_dir=str(target_dir))
    return True


def _download_with_stdlib(
    spec: ModelSpec,
    target_dir: Path,
    hub_base: str = HF_HUB_BASE,
    force: bool = False,
    quiet: bool = False,
) -> None:
    """Download model files directly over HTTPS using Python's standard library."""
    target_dir.mkdir(parents=True, exist_ok=True)

    try:
        repo_files = _fetch_hf_repo_files(spec.repo_id, hub_base=hub_base)
    except Exception:
        repo_files = []

    # Always include every required file even if the API tree omits or fails.
    seen: set[str] = set()
    ordered_files: list[str] = []
    for rel_path in [*spec.required_files, *repo_files]:
        norm = rel_path.replace("\\", "/").lstrip("/")
        if norm and norm not in seen:
            seen.add(norm)
            ordered_files.append(norm)

    base = hub_base.rstrip("/")
    for rel_path in ordered_files:
        dest_path = _safe_target_path(target_dir, rel_path)
        if not force and dest_path.is_file() and dest_path.stat().st_size > 0:
            continue
        encoded_rel = "/".join(urllib.parse.quote(part, safe="") for part in rel_path.split("/"))
        url = f"{base}/{spec.repo_id}/resolve/main/{encoded_rel}"
        if not quiet:
            print(f"  -> Downloading {spec.name}/{rel_path} ...")
        _download_file_stdlib(url, dest_path)


def download_model(
    spec: ModelSpec,
    model_dir: Path = DEFAULT_MODEL_DIR,
    force: bool = False,
    hub_base: str = HF_HUB_BASE,
    prefer_hf_hub: bool = True,
    quiet: bool = False,
) -> str:
    """Ensure ``spec`` is downloaded under ``model_dir / spec.subdir``.

    Returns ``"skipped"`` when already present (and ``force`` is False), or
    ``"downloaded"`` after fetching missing files.
    """
    target_dir = model_dir / spec.subdir
    missing = get_missing_files(spec, model_dir)
    if not force and not missing:
        if not quiet:
            print(f"[OK] {spec.name} already present at {target_dir}")
        return "skipped"

    if not quiet:
        if missing and target_dir.exists() and not force:
            print(f"[INFO] {spec.name} incomplete (missing: {', '.join(missing)}). Downloading...")
        else:
            print(f"[INFO] Downloading {spec.name} ({spec.repo_id}) -> {target_dir}")

    used_hub = False
    if prefer_hf_hub and hub_base == HF_HUB_BASE:
        used_hub = _download_with_hf_hub(spec, target_dir)

    if not used_hub:
        _download_with_stdlib(spec, target_dir, hub_base=hub_base, force=force, quiet=quiet)

    remaining = get_missing_files(spec, model_dir)
    if remaining:
        raise RuntimeError(
            f"Model {spec.name!r} is still missing required files after download: {remaining}"
        )

    if not quiet:
        print(f"[OK] {spec.name} ready at {target_dir}")
    return "downloaded"


def ensure_models(
    model_dir: Path = DEFAULT_MODEL_DIR,
    selected_names: Optional[Iterable[str]] = None,
    force: bool = False,
    hub_base: str = HF_HUB_BASE,
    prefer_hf_hub: bool = True,
    quiet: bool = False,
) -> dict[str, str]:
    """Ensure all (or selected) models exist under ``model_dir``."""
    specs = _select_specs(selected_names)
    model_dir.mkdir(parents=True, exist_ok=True)
    outcomes: dict[str, str] = {}
    for spec in specs:
        outcomes[spec.name] = download_model(
            spec,
            model_dir=model_dir,
            force=force,
            hub_base=hub_base,
            prefer_hf_hub=prefer_hf_hub,
            quiet=quiet,
        )
    return outcomes


def inspect_models(
    model_dir: Path = DEFAULT_MODEL_DIR,
    selected_names: Optional[Iterable[str]] = None,
) -> list[dict[str, object]]:
    """Return readiness metadata for each configured model without modifying disk."""
    specs = _select_specs(selected_names)
    report: list[dict[str, object]] = []
    for spec in specs:
        missing = get_missing_files(spec, model_dir)
        report.append(
            {
                "name": spec.name,
                "repo_id": spec.repo_id,
                "path": str(model_dir / spec.subdir),
                "ready": len(missing) == 0,
                "missing_files": missing,
            }
        )
    return report


def _select_specs(selected_names: Optional[Iterable[str]]) -> list[ModelSpec]:
    if not selected_names:
        return list(MODEL_REGISTRY)
    wanted = {name.strip() for name in selected_names if name.strip()}
    by_name = {spec.name: spec for spec in MODEL_REGISTRY}
    unknown = sorted(wanted - set(by_name))
    if unknown:
        raise ValueError(f"Unknown model name(s): {', '.join(unknown)}")
    return [spec for spec in MODEL_REGISTRY if spec.name in wanted]


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Check and download RAKSHAK local AI models.")
    parser.add_argument(
        "--model-dir",
        type=Path,
        default=DEFAULT_MODEL_DIR,
        help="Target directory containing model subfolders (default: responder/model).",
    )
    parser.add_argument(
        "--model",
        action="append",
        dest="models",
        help="Specific model name to check/download (can be repeated).",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Check model availability without downloading; exits non-zero if any are missing.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download models even if already present.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print machine-readable JSON status output.",
    )
    args = parser.parse_args(argv)

    try:
        if args.check:
            report = inspect_models(model_dir=args.model_dir, selected_names=args.models)
            all_ready = all(bool(item["ready"]) for item in report)
            if args.json:
                print(json.dumps({"ok": all_ready, "models": report}, indent=2))
            else:
                for item in report:
                    status = "READY" if item["ready"] else f"MISSING ({len(item['missing_files'])} files)"
                    print(f"[{status}] {item['name']} -> {item['path']}")
            return 0 if all_ready else 1

        outcomes = ensure_models(
            model_dir=args.model_dir,
            selected_names=args.models,
            force=args.force,
            quiet=args.json,
        )
        if args.json:
            print(json.dumps({"ok": True, "outcomes": outcomes}, indent=2))
        return 0
    except (ValueError, RuntimeError, urllib.error.URLError, OSError) as exc:
        if args.json:
            print(json.dumps({"ok": False, "error": str(exc)}, indent=2))
        else:
            print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
