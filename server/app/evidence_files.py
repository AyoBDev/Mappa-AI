"""Evidence JPEG files on disk. Paths from the database are never trusted blindly."""

from __future__ import annotations

from pathlib import Path


def safe_evidence_path(evidence_dir: Path, storage_path: str) -> Path | None:
    """The file for a stored path, or None if it would leave the evidence folder."""
    root = evidence_dir.resolve()
    candidate = (root / storage_path).resolve()
    if candidate != root and root in candidate.parents:
        return candidate
    return None


def delete_evidence_file(evidence_dir: Path, storage_path: str) -> None:
    path = safe_evidence_path(evidence_dir, storage_path)
    if path is not None and path.is_file():
        path.unlink()
