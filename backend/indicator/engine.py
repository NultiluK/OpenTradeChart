from __future__ import annotations

import importlib
import importlib.util
import inspect
import logging
import sys
from pathlib import Path
from typing import Any

from backend.config import INDICATORS_DIR

logger = logging.getLogger(__name__)


class Indicator:
    """Base class for user-defined indicators."""

    name: str = ""
    short_name: str = ""
    params: list = []
    figures: list[dict] = []
    is_overlay: bool = False

    def calc(self, kline_data: list[dict], params: list) -> dict[int, dict]:
        """
        Calculate indicator values.

        Args:
            kline_data: list of dicts with keys: timestamp, open, high, low, close, volume
            params: calculation parameters

        Returns:
            Dict mapping timestamp -> dict of figure_key -> value
        """
        raise NotImplementedError


class IndicatorEngine:
    def __init__(self) -> None:
        self._indicators: dict[str, type[Indicator]] = {}
        self._load_builtin()

    def _load_builtin(self) -> None:
        builtin_dir = Path(__file__).parent / "builtin"
        self._load_from_dir(builtin_dir)

    def reload_custom(self) -> None:
        self._load_from_dir(INDICATORS_DIR)

    def _load_from_dir(self, directory: Path) -> None:
        if not directory.exists():
            return
        for path in directory.glob("*.py"):
            if path.name.startswith("_"):
                continue
            try:
                self._load_module(path)
            except Exception:
                logger.exception("Failed to load indicator from %s", path)

    def _load_module(self, path: Path) -> None:
        module_name = f"indicator__{path.stem}"
        spec = importlib.util.spec_from_file_location(module_name, str(path))
        if spec is None or spec.loader is None:
            return
        module = importlib.util.module_from_spec(spec)
        sys.modules[module_name] = module
        spec.loader.exec_module(module)

        for _name, obj in inspect.getmembers(module, inspect.isclass):
            if issubclass(obj, Indicator) and obj is not Indicator:
                if obj.name:
                    self._indicators[obj.name] = obj
                    logger.info("Loaded indicator: %s", obj.name)

    def list_indicators(self) -> list[dict]:
        self.reload_custom()
        result = []
        for cls in self._indicators.values():
            result.append(
                {
                    "name": cls.name,
                    "short_name": cls.short_name,
                    "params": cls.params,
                    "figures": cls.figures,
                    "is_overlay": cls.is_overlay,
                }
            )
        return result

    def calc(
        self, indicator_name: str, kline_data: list[dict], params: list | None = None
    ) -> dict[int, dict]:
        self.reload_custom()
        cls = self._indicators.get(indicator_name)
        if cls is None:
            raise ValueError(f"Indicator '{indicator_name}' not found")
        instance = cls()
        use_params = params if params else cls.params
        return instance.calc(kline_data, use_params)
