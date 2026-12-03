"""Expose the project's real Markdown documentation (read-only)."""

from __future__ import annotations

from pathlib import Path

from app.core import config

_DOCS = {
    "readme": ("README", config.PROJECT_DIR / "README.md"),
    "architecture": ("Architecture", config.PROJECT_DIR / "docs" / "architecture.md"),
    "decisions": ("Design decisions", config.PROJECT_DIR / "docs" / "decisions.md"),
}


class UnknownDoc(Exception):
    pass


def list_docs() -> list[dict]:
    return [
        {"key": key, "title": title, "path": str(path), "exists": path.exists()}
        for key, (title, path) in _DOCS.items()
    ]


def get_doc(key: str) -> dict:
    if key not in _DOCS:
        raise UnknownDoc(f"Unknown documentation key '{key}'.")
    title, path = _DOCS[key]
    content = path.read_text(encoding="utf-8") if path.exists() else ""
    return {
        "key": key,
        "title": title,
        "path": str(path),
        "exists": path.exists(),
        "content": content,
    }
