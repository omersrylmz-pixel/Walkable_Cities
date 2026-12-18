"""YOLO / DETR / segmentasyon adaptörlerinin sözleşme testleri.

Gerçek ONNX ağırlığı olmadan, `LoadedModel` yerine sahte bir çalıştırıcı
kullanılarak ön/son işleme ve NMS davranışı doğrulanır.
"""

from __future__ import annotations

from types import SimpleNamespace

import numpy as np
import pytest

from app.core.config import Settings
from app.services.detector import OnnxDetector
from app.services.segmenter import (
    OnnxCrosswalkSegmenter,
    OnnxSegmenter,
    Segmentation,
    merge_crosswalk_mask,
)


class _FakeSession:
    def __init__(self, output_names: tuple[str, ...]) -> None:
        self._outputs = [SimpleNamespace(name=name) for name in output_names]

    def get_outputs(self) -> list[SimpleNamespace]:
        return self._outputs


class _FakeModel:
    def __init__(self, outputs: list[np.ndarray], output_names: tuple[str, ...]) -> None:
        self._outputs = outputs
        self.session = _FakeSession(output_names)
        self.last_input: np.ndarray | None = None

    def run(self, tensor: np.ndarray) -> list[np.ndarray]:
        self.last_input = tensor
        return self._outputs


def _settings(**overrides) -> Settings:
    values = {
        "model_dir": "./does-not-exist",
        "warmup_on_startup": False,
        "detector_input_size": 640,
        "segmenter_input_size": 512,
        "detector_confidence_threshold": 0.25,
        "detector_iou_threshold": 0.45,
        "max_detections": 50,
    }
    values.update(overrides)
    return Settings(**values)


def _rgb(width: int = 320, height: int = 240) -> np.ndarray:
    return np.full((height, width, 3), 128, dtype=np.uint8)


def test_yolo_adapter_maps_boxes_back_from_letterbox_and_applies_nms() -> None:
    raw = np.zeros((1, 6, 3), dtype=np.float32)

    # Sınıf 0: kaynak merkez (160, 120), 100x80 kutu -> letterbox (320, 320, 200, 160)
    raw[0, :4, 0] = [320, 320, 200, 160]
    raw[0, 4, 0] = 0.90
    # Aynı kutunun kaydırılmış kopyası -> NMS ile bastırılmalı
    raw[0, :4, 1] = [325, 322, 200, 160]
    raw[0, 4, 1] = 0.80
    # Sınıf 1: daha küçük, IoU eşiğinin altında kalan kutu
    raw[0, :4, 2] = [320, 320, 100, 80]
    raw[0, 4, 2] = 0.10
    raw[0, 5, 2] = 0.70

    model = _FakeModel([raw], ("output0",))
    detector = OnnxDetector(model, _settings(), ["car", "bench"])

    detections = detector.detect(_rgb())

    assert model.last_input is not None
    assert model.last_input.shape == (1, 3, 640, 640)
    assert model.last_input.dtype == np.float32
    assert 0.0 <= float(model.last_input.min()) <= 1.0

    assert len(detections) == 2
    car, bench = detections

    assert car.label == "car"
    assert car.class_id == 0
    assert car.confidence == pytest.approx(0.9, abs=1e-6)
    assert car.x1 == pytest.approx(110.0)
    assert car.y1 == pytest.approx(80.0)
    assert car.x2 == pytest.approx(210.0)
    assert car.y2 == pytest.approx(160.0)

    assert bench.label == "bench"
    assert bench.class_id == 1
    assert bench.confidence == pytest.approx(0.7, abs=1e-6)


def test_nms_keeps_overlapping_boxes_of_different_classes() -> None:
    raw = np.zeros((1, 6, 2), dtype=np.float32)
    # Aynı konumda masa (sınıf 0) ve sandalye (sınıf 1): ikisi de kalmalı.
    raw[0, :4, 0] = [320, 320, 200, 160]
    raw[0, 4, 0] = 0.91
    raw[0, :4, 1] = [320, 320, 200, 160]
    raw[0, 5, 1] = 0.88

    detector = OnnxDetector(
        _FakeModel([raw], ("output0",)),
        _settings(),
        ["table", "chair"],
    )

    detections = detector.detect(_rgb())

    assert len(detections) == 2
    assert {detection.label for detection in detections} == {"table", "chair"}


def test_yolo_adapter_accepts_transposed_output() -> None:
    raw = np.zeros((1, 3, 6), dtype=np.float32)
    raw[0, 0, :4] = [320, 320, 200, 160]
    raw[0, 0, 4] = 0.88
    raw[0, 1, :4] = [100, 100, 40, 20]
    raw[0, 1, 5] = 0.66

    detector = OnnxDetector(
        _FakeModel([raw], ("output0",)),
        _settings(),
        ["car", "bench"],
    )

    detections = detector.detect(_rgb())

    assert len(detections) == 2
    assert {detection.label for detection in detections} == {"car", "bench"}


def test_detr_adapter_reads_named_outputs_and_normalized_boxes() -> None:
    boxes = np.array([[[0.5, 0.5, 0.25, 0.25], [0.2, 0.2, 0.1, 0.1]]], dtype=np.float32)
    scores = np.array([[0.9, 0.3]], dtype=np.float32)
    labels = np.array([[0, 1]], dtype=np.int64)

    detector = OnnxDetector(
        _FakeModel([boxes, scores, labels], ("boxes", "scores", "labels")),
        _settings(detector_output_format="detr"),
        ["car", "bench"],
    )

    detections = detector.detect(_rgb())

    assert len(detections) == 2
    car, bench = detections

    assert car.label == "car"
    assert car.x1 == pytest.approx(120.0)
    assert car.y1 == pytest.approx(90.0)
    assert car.x2 == pytest.approx(200.0)
    assert car.y2 == pytest.approx(150.0)
    assert bench.label == "bench"


def test_segmenter_converts_logits_to_walkable_ratios_and_mask() -> None:
    logits = np.zeros((1, 5, 2, 2), dtype=np.float32)
    logits[0, 1, 0, 0] = 10.0  # sidewalk
    logits[0, 2, 0, 1] = 10.0  # crosswalk
    logits[0, 0, 1, 0] = 10.0  # background
    logits[0, 4, 1, 1] = 10.0  # obstacle

    segmenter = OnnxSegmenter(
        _FakeModel([logits], ("logits",)),
        _settings(segmenter_input_size=512),
    )

    result = segmenter.segment(_rgb())

    assert result.walkable.shape == (240, 320)
    assert result.sidewalk_ratio == pytest.approx(0.25)
    assert result.crosswalk_ratio == pytest.approx(0.25)
    assert result.obstacle_ratio == pytest.approx(0.25)
    assert result.walkable_area_ratio == pytest.approx(0.5)
    assert bool(result.walkable[10, 10]) is True
    assert bool(result.walkable[10, 300]) is True
    assert bool(result.walkable[230, 10]) is False
    assert bool(result.walkable[230, 300]) is False


def test_segmenter_accepts_class_index_output() -> None:
    class_map = np.array([[[1, 2], [0, 1]]], dtype=np.int32)

    segmenter = OnnxSegmenter(
        _FakeModel([class_map], ("classes",)),
        _settings(segmenter_input_size=512),
    )

    result = segmenter.segment(_rgb(width=32, height=32))

    assert result.walkable.shape == (32, 32)
    assert result.sidewalk_ratio == pytest.approx(0.5)
    assert result.crosswalk_ratio == pytest.approx(0.25)
    assert result.walkable_area_ratio == pytest.approx(0.75)


def test_crosswalk_decoder_builds_mask_from_protomask_coefficients() -> None:
    # Tek sınıf, 2 protomask: [1, 4+1+2, A] tespit + [1, 2, h, w] protomask
    pred = np.zeros((1, 7, 2), dtype=np.float32)
    pred[0, 4, 0] = 0.90  # tutulacak aday (eşiğin üzerinde)
    pred[0, 4, 1] = 0.10  # eşiğin altında -> maskeye katılmamalı
    pred[0, 5, 0] = 1.0  # 1. protomask katsayısı
    pred[0, 5, 1] = 1.0
    protos = np.zeros((1, 2, 4, 4), dtype=np.float32)
    protos[0, 0, :, :] = 12.0  # güçlü pozitif logit (sigmoide ~1)

    mask = OnnxCrosswalkSegmenter.decode_masks(
        pred, protos, size=8, confidence=0.25, mask_threshold=0.5
    )

    assert mask.shape == (8, 8)
    assert mask.dtype == bool
    assert bool(mask.all()) is True

    # Hiçbir aday eşiği geçmezse boş maske döner.
    empty = OnnxCrosswalkSegmenter.decode_masks(
        pred, protos, size=8, confidence=0.95, mask_threshold=0.5
    )
    assert empty.shape == (8, 8)
    assert bool(empty.any()) is False


def test_crosswalk_decoder_thresholds_low_sigmoid_masks() -> None:
    pred = np.zeros((1, 7, 1), dtype=np.float32)
    pred[0, 4, 0] = 0.9
    pred[0, 5, 0] = 1.0
    protos = np.zeros((1, 2, 4, 4), dtype=np.float32)
    protos[0, 0, :, :] = -12.0  # sigmoid ~0 -> maske yok

    mask = OnnxCrosswalkSegmenter.decode_masks(
        pred, protos, size=8, confidence=0.25, mask_threshold=0.5
    )

    assert bool(mask.any()) is False


def test_crosswalk_segmenter_crops_letterbox_padding() -> None:
    # 8x4 görsel, 4x4 kare giriş: ölçek 0.5, pad_y = 1, geçerli satırlar [1:3]
    pred = np.zeros((1, 6, 1), dtype=np.float32)
    pred[0, 4, 0] = 0.9
    pred[0, 5, 0] = 1.0
    protos = np.full((1, 1, 4, 4), -12.0, dtype=np.float32)
    protos[0, 0, 1:3, :] = 12.0

    model = _FakeModel([pred, protos], ("output0", "output1"))
    segmenter = OnnxCrosswalkSegmenter(
        model,
        _settings(crosswalk_input_size=4, crosswalk_confidence_threshold=0.25),
    )

    mask = segmenter.segment_mask(np.full((4, 8, 3), 128, dtype=np.uint8))

    assert model.last_input is not None
    assert model.last_input.shape == (1, 3, 4, 4)
    assert mask.shape == (4, 8)
    assert bool(mask.all()) is True


def test_merge_crosswalk_mask_reassigns_sidewalk_pixels() -> None:
    sidewalk = np.zeros((4, 4), dtype=bool)
    sidewalk[2:, :] = True  # alt yarı kaldırım
    road = np.zeros((4, 4), dtype=bool)
    road[2:, :] = True
    base = Segmentation(
        walkable=sidewalk,
        sidewalk_ratio=0.5,
        crosswalk_ratio=0.0,
        obstacle_ratio=0.0,
        sidewalk=sidewalk,
        crosswalk=np.zeros((4, 4), dtype=bool),
        road=road,
    )
    crosswalk = np.zeros((4, 4), dtype=bool)
    crosswalk[:, :2] = True  # sol yarı yaya geçidi (segmenter bunu kaldırım/yol sanmış)

    merged = merge_crosswalk_mask(base, crosswalk)

    assert merged.crosswalk_ratio == pytest.approx(0.5)
    assert merged.sidewalk_ratio == pytest.approx(0.25)  # sağ alt çeyrek
    assert merged.walkable_area_ratio == pytest.approx(0.75)
    assert bool(merged.sidewalk[3, 0]) is False  # geçit kaldırımdan çıkarıldı
    assert bool(merged.road[3, 0]) is False  # yol maskesinden de çıkarıldı
    assert bool(merged.walkable[3, 0]) is True


def test_registry_reports_onnx_backend_when_only_detector_is_loaded() -> None:
    from app.services.onnx_models import LoadedModel, ModelRegistry, ModelState

    registry = ModelRegistry(_settings())
    state = ModelState(
        role="detector",
        name="detector",
        version="abc123",
        path="detector.onnx",
        input_size=640,
        loaded=True,
    )
    registry.detector = LoadedModel(state=state, session=None)

    assert registry.backend == "onnx"
    assert registry.segmentation_backend == "heuristic"
    assert registry.model_version == "detector@abc123"
    assert registry.ready is True


def test_registry_stays_heuristic_without_any_model() -> None:
    from app.services.onnx_models import ModelRegistry

    registry = ModelRegistry(_settings())

    assert registry.backend == "heuristic"
    assert registry.model_version == "heuristic-baseline-v1"
