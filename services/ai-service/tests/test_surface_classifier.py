"""DINOv2 yüzey sınıflandırıcı yedek kanalının birim ve hat testleri."""

from __future__ import annotations

import numpy as np
import pytest

from app.core.config import Settings
from app.services.analyzer import Analyzer
from app.services.onnx_models import ModelRegistry
from app.services.surface_classifier import IMAGENET_MEAN, IMAGENET_STD, OnnxSurfaceClassifier

from .conftest import encode_png, make_scene


class _FakeClassifierModel:
    def __init__(self, logits: tuple[float, float]) -> None:
        self.logits = logits
        self.calls = 0
        self.last_input: np.ndarray | None = None

    def run(self, tensor: np.ndarray) -> list[np.ndarray]:
        self.calls += 1
        self.last_input = tensor
        return [np.array([self.logits], dtype=np.float32)]


def _settings(**overrides) -> Settings:
    values = {
        "model_dir": "./does-not-exist",
        "warmup_on_startup": False,
        "surface_classifier_enabled": True,
    }
    values.update(overrides)
    return Settings(**values)


def test_center_crop_returns_centered_70_percent_window() -> None:
    rgb = np.zeros((100, 200, 3), dtype=np.uint8)
    classifier = OnnxSurfaceClassifier(_FakeClassifierModel((0.0, 0.0)), _settings())

    crop = classifier.center_crop(rgb)

    assert (crop.x1, crop.y1, crop.x2, crop.y2) == (30, 15, 170, 85)


def test_preprocess_produces_normalized_nchw_tensor() -> None:
    rgb = np.zeros((120, 160, 3), dtype=np.uint8)
    classifier = OnnxSurfaceClassifier(_FakeClassifierModel((0.0, 0.0)), _settings())

    tensor = classifier.preprocess(rgb)

    assert tensor.shape == (1, 3, 224, 224)
    assert tensor.dtype == np.float32
    expected = (0.0 - IMAGENET_MEAN[0]) / IMAGENET_STD[0]
    assert tensor[0, 0, 0, 0] == pytest.approx(expected, abs=1e-4)


def test_problem_probability_uses_class_zero_softmax() -> None:
    model = _FakeClassifierModel((3.0, -1.0))
    classifier = OnnxSurfaceClassifier(model, _settings())
    rgb = np.full((64, 64, 3), 128, dtype=np.uint8)

    probability = classifier.problem_probability(rgb)

    assert probability == pytest.approx(1 / (1 + np.exp(-4.0)), abs=1e-5)
    assert model.calls == 1
    assert model.last_input is not None
    assert model.last_input.shape == (1, 3, 224, 224)


def test_problem_probability_handles_equal_logits_and_short_logits() -> None:
    rgb = np.full((32, 32, 3), 128, dtype=np.uint8)
    equal = OnnxSurfaceClassifier(_FakeClassifierModel((0.0, 0.0)), _settings())
    assert equal.problem_probability(rgb) == pytest.approx(0.5)

    class _ShortModel:
        def run(self, tensor: np.ndarray) -> list[np.ndarray]:
            return [np.array([2.0], dtype=np.float32)]

    short = OnnxSurfaceClassifier(_ShortModel(), _settings())
    assert short.problem_probability(rgb) == 0.0


def _analyzer(probability_logits: tuple[float, float]) -> tuple[Analyzer, _FakeClassifierModel, ModelRegistry]:
    settings = _settings(surface_classifier_threshold=0.96)
    registry = ModelRegistry(settings)
    fake = _FakeClassifierModel(probability_logits)
    registry.surface_classifier = fake  # type: ignore[assignment]
    return Analyzer(registry, settings), fake, registry


def test_analyzer_uses_surface_fallback_when_detector_finds_nothing() -> None:
    analyzer, fake, _ = _analyzer((3.0, -1.0))
    clean_scene = make_scene(width=320, height=240, block=None)

    result = analyzer.analyze(encode_png(clean_scene))

    assert fake.calls == 1
    assert len(result.detections) == 1
    detection = result.detections[0]
    assert detection.label == "surface_defect"
    assert detection.class_id == 3
    assert detection.confidence == pytest.approx(1 / (1 + np.exp(-4.0)), abs=1e-3)
    # 320x240 merkez %70 kırpma: x=48, y=36, genişlik=224, yükseklik=168
    assert detection.box.x == pytest.approx(48.0)
    assert detection.box.y == pytest.approx(36.0)
    assert detection.box.width == pytest.approx(224.0)
    assert detection.box.height == pytest.approx(168.0)
    assert result.latency.surface_classifier_ms >= 0
    assert result.decision.outcome == "manual_review"
    assert result.metrics.detection_count == 1


def test_surface_fallback_guard_never_auto_accepts() -> None:
    from app.services.analyzer import _guard_surface_fallback_decision
    from app.services.scoring import Decision

    accepted = Decision(outcome="auto_accept", status="auto_approved", reason="Skor 0.90 >= 0.85")
    guarded = _guard_surface_fallback_decision(accepted, 0.90)

    assert guarded.outcome == "manual_review"
    assert guarded.status == "pending_review"
    assert "yüzey sınıflandırıcı yedeğinden" in guarded.reason

    rejected = Decision(outcome="auto_reject", status="auto_rejected", reason="x")
    assert _guard_surface_fallback_decision(rejected, 0.2) is rejected

    low = Decision(outcome="manual_review", status="pending_review", reason="x")
    assert _guard_surface_fallback_decision(low, 0.7) is low


def test_analyzer_ignores_surface_fallback_below_threshold() -> None:
    analyzer, fake, _ = _analyzer((0.0, 0.0))
    clean_scene = make_scene(width=320, height=240, block=None)

    result = analyzer.analyze(encode_png(clean_scene))

    assert fake.calls == 1
    assert result.detections == []
    assert result.decision.outcome == "auto_reject"


def test_analyzer_skips_surface_fallback_when_detector_has_detections() -> None:
    analyzer, fake, _ = _analyzer((3.0, -1.0))
    blocked_scene = make_scene(block=(100, 140, 180, 220))

    result = analyzer.analyze(encode_png(blocked_scene))

    assert fake.calls == 0
    assert result.detections
    assert all(detection.label != "surface_defect" for detection in result.detections)
    assert result.latency.surface_classifier_ms == 0.0


def test_registry_loads_surface_classifier_state_when_enabled() -> None:
    registry = ModelRegistry(_settings())

    registry.load()

    states = {state.role: state for state in registry.states}
    assert "surface_classifier" in states
    assert states["surface_classifier"].loaded is False
    assert states["surface_classifier"].input_size == 224
    assert states["surface_classifier"].error


def test_registry_omits_surface_classifier_when_disabled() -> None:
    registry = ModelRegistry(_settings(surface_classifier_enabled=False))

    registry.load()

    assert all(state.role != "surface_classifier" for state in registry.states)
    assert registry.surface_classifier is None
