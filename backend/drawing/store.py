from __future__ import annotations

import json
import logging
from pathlib import Path

from backend.config import DRAWINGS_DIR

logger = logging.getLogger(__name__)


def _file_for(symbol: str) -> Path:
    safe_name = symbol.replace("/", "_").replace("\\", "_")
    return DRAWINGS_DIR / f"{safe_name}.json"


def load_drawings(symbol: str) -> list[dict]:
    path = _file_for(symbol)
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        logger.exception("Failed to load drawings for %s", symbol)
        return []


def save_drawings(symbol: str, drawings: list[dict]) -> None:
    path = _file_for(symbol)
    path.write_text(
        json.dumps(drawings, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def delete_drawing(symbol: str, drawing_id: str) -> bool:
    drawings = load_drawings(symbol)
    original_len = len(drawings)
    drawings = [d for d in drawings if d.get("id") != drawing_id]
    if len(drawings) == original_len:
        return False
    save_drawings(symbol, drawings)
    return True


def list_symbols_with_drawings() -> list[str]:
    results = []
    for path in DRAWINGS_DIR.glob("*.json"):
        results.append(path.stem.replace("_", "/"))
    return results
