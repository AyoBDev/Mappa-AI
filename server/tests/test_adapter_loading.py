"""Model loading: transformers classes are resolved on the main thread, failures are reported honestly.

Uses fake `transformers` and `torch` modules, never the real model.
"""

from __future__ import annotations

import dataclasses
import sys
import threading
import types
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.vision.grounding_dino import GroundingDinoAdapter
from app.vision.owlvit import OwlVitAdapter

LOAD_WAIT_SECONDS = 5
CLASS_NAMES_BY_ADAPTER = {
    GroundingDinoAdapter: ["AutoProcessor", "AutoModelForZeroShotObjectDetection"],
    OwlVitAdapter: ["OwlViTProcessor", "OwlViTForObjectDetection"],
}


class FakeModel:
    def to(self, device: str) -> "FakeModel":
        return self

    def eval(self) -> None:
        return None


class FakeLoadable:
    """Stands in for a transformers class: from_pretrained returns a model-like object."""

    @classmethod
    def from_pretrained(cls, model_id: str) -> FakeModel:
        return FakeModel()


class FailingLoadable:
    @classmethod
    def from_pretrained(cls, model_id: str) -> FakeModel:
        raise OSError("weights not found in the local cache")


def build_fake_transformers(
    lookups: list[tuple[str, str]], broken: dict[str, type] | None = None
) -> types.ModuleType:
    """A module that, like the real lazy one, resolves each class on attribute access.

    Every lookup is recorded with the name of the thread that made it.
    """
    broken = broken or {}
    module = types.ModuleType("transformers")
    module.__version__ = "fake"

    def resolve(name: str):
        lookups.append((name, threading.current_thread().name))
        if name in broken:
            return broken[name]
        if name == "MissingClass":
            raise ImportError(f"cannot import name '{name}' from 'transformers'")
        return FakeLoadable

    module.__getattr__ = resolve  # type: ignore[attr-defined]
    return module


def build_fake_torch() -> types.ModuleType:
    module = types.ModuleType("torch")
    module.backends = types.SimpleNamespace(mps=types.SimpleNamespace(is_available=lambda: True))
    return module


@pytest.fixture
def lookups(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, str]]:
    recorded: list[tuple[str, str]] = []
    monkeypatch.setitem(sys.modules, "transformers", build_fake_transformers(recorded))
    monkeypatch.setitem(sys.modules, "torch", build_fake_torch())
    return recorded


@pytest.mark.parametrize("adapter_class", list(CLASS_NAMES_BY_ADAPTER))
def test_start_resolves_transformers_classes_on_the_calling_thread(
    adapter_class, lookups: list[tuple[str, str]], settings: Settings
) -> None:
    adapter = adapter_class(settings)

    adapter.start()
    adapter.wait_for_load(LOAD_WAIT_SECONDS)

    resolved_names = {name for name, _thread in lookups}
    assert set(CLASS_NAMES_BY_ADAPTER[adapter_class]) <= resolved_names
    threads_that_resolved = {thread for _name, thread in lookups}
    assert threads_that_resolved == {threading.current_thread().name}
    assert adapter.status == "ready"


def test_a_failed_class_import_reports_error_with_the_reason(
    monkeypatch: pytest.MonkeyPatch, settings: Settings
) -> None:
    lookups: list[tuple[str, str]] = []
    fake = build_fake_transformers(lookups)
    del fake.__getattr__
    monkeypatch.setitem(sys.modules, "transformers", fake)
    monkeypatch.setitem(sys.modules, "torch", build_fake_torch())
    adapter = GroundingDinoAdapter(settings)

    adapter.start()
    adapter.wait_for_load(LOAD_WAIT_SECONDS)

    assert adapter.status == "error"
    assert adapter.load_error is not None
    assert "AutoProcessor" in adapter.load_error or "ImportError" in adapter.load_error


def test_a_loader_exception_sets_status_error_with_the_reason(
    monkeypatch: pytest.MonkeyPatch, settings: Settings
) -> None:
    lookups: list[tuple[str, str]] = []
    fake = build_fake_transformers(lookups, broken={"AutoModelForZeroShotObjectDetection": FailingLoadable})
    monkeypatch.setitem(sys.modules, "transformers", fake)
    monkeypatch.setitem(sys.modules, "torch", build_fake_torch())
    adapter = GroundingDinoAdapter(settings)

    adapter.start()
    adapter.wait_for_load(LOAD_WAIT_SECONDS)

    assert adapter.status == "error"
    assert adapter.load_error == "OSError: weights not found in the local cache"


def test_health_reports_error_never_ready_when_loading_failed(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    lookups: list[tuple[str, str]] = []
    fake = build_fake_transformers(lookups, broken={"AutoModelForZeroShotObjectDetection": FailingLoadable})
    monkeypatch.setitem(sys.modules, "transformers", fake)
    monkeypatch.setitem(sys.modules, "torch", build_fake_torch())
    settings = dataclasses.replace(Settings(), data_dir=tmp_path / "data", seed_on_startup=False)
    adapter = GroundingDinoAdapter(settings)

    with TestClient(create_app(settings, vision_adapter=adapter)) as client:
        adapter.wait_for_load(LOAD_WAIT_SECONDS)
        vision = client.get("/api/health").json()["vision"]

    assert vision["status"] == "error"
    assert vision["reason"] == "OSError: weights not found in the local cache"
