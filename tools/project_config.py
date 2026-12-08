"""Small configuration helpers for offline tools; no service dependencies."""
from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _read_env_file(path: Path) -> dict[str, str]:
    values = {}
    if path.is_file():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip()
    return values


def read_env(path: Path = ROOT / ".env") -> dict[str, str]:
    """Read simple KEY=VALUE entries; actual environment variables always win."""
    return {**_read_env_file(path), **os.environ}


def read_m7_llm_env(agent: str) -> dict[str, str]:
    """Use the private M7 gateway profile when no agent-specific connection is configured."""
    root_values = _read_env_file(ROOT / ".env")
    values = {**root_values, **os.environ}
    prefix = f"{agent}_LLM_"
    base, key, model = (prefix + field for field in ("BASE_URL", "API_KEY", "MODEL"))
    # Even when cleared by the process, an explicit root connection disables the shared one.
    if any(root_values.get(name) or os.environ.get(name) for name in (base, key)):
        return values

    profile = _read_env_file(ROOT / "tools" / "translate" / ".env")
    selected_model = values.get(model)
    if agent == "TRANSLATE" and not selected_model and model not in os.environ:
        selected_model = profile.get("LLM_MODEL")
    if profile.get("LLM_BASE_URL") and profile.get("LLM_API_KEY") and selected_model:
        values.update({base: profile["LLM_BASE_URL"], key: profile["LLM_API_KEY"], model: selected_model})
    return values


def load_paths(path: Path = ROOT / "config" / "paths.yaml") -> dict[str, str]:
    """Read the JSON-compatible YAML subset without an extra runtime dependency."""
    values = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(values, dict) or any(
        not isinstance(value, str) or not value.strip() for value in values.values()
    ):
        raise ValueError("Path configuration must map names to non-empty strings")
    return values


def data_path(name: str) -> Path:
    """Resolve configured paths against the repository, never the working directory."""
    return (ROOT / load_paths()[name]).resolve()
