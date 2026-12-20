"""Overlap, skor füzyonu, kalibrasyon ve karar bandı testleri."""

from __future__ import annotations

import numpy as np
import pytest

from app.services.detector import Detection
from app.services.scoring import (
    box_overlap_ratios,
    compute_overlap,
    decide,
    fuse_score,
    promote_crosswalk_violations,
    temperature_scale,
)


def _detection(x1: float, y1: float, x2: float, y2: float, confidence: float = 0.8) -> Detection:
    return Detection(
        label="vehicle_on_walkway",
        class_id=0,
        confidence=confidence,
        x1=x1,
        y1=y1,
        x2=x2,
        y2=y2,
    )


def test_overlap_is_exact_for_half_covered_box() -> None:
    walkable = np.zeros((100, 100), dtype=bool)
    walkable[50:, :] = True

    metrics = compute_overlap([_detection(0, 0, 100, 100)], walkable)

    assert metrics.overlap_ratio == pytest.approx(0.5)
    assert metrics.obstruction_ratio == pytest.approx(1.0)
    assert metrics.per_detection == [0.5]


def test_overlap_ignores_boxes_outside_walkable_area() -> None:
    walkable = np.zeros((100, 100), dtype=bool)
    walkable[50:, :] = True

    metrics = compute_overlap([_detection(10, 10, 40, 40)], walkable)

    assert metrics.overlap_ratio == 0.0
    assert metrics.obstruction_ratio == 0.0


def test_overlap_returns_zero_without_detections() -> None:
    walkable = np.ones((10, 10), dtype=bool)

    metrics = compute_overlap([], walkable)

    assert metrics.overlap_ratio == 0.0
    assert metrics.obstruction_ratio == 0.0
    assert metrics.per_detection == []


def test_overlap_averages_by_box_area() -> None:
    walkable = np.zeros((100, 100), dtype=bool)
    walkable[50:, :] = True

    # Büyük kutu tamamen yürünebilir (100x50), küçük kutu tamamen dışarıda (10x10).
    metrics = compute_overlap(
        [_detection(0, 50, 100, 100), _detection(0, 0, 10, 10)],
        walkable,
    )

    expected = 5000 / 5100
    assert metrics.overlap_ratio == pytest.approx(expected, abs=1e-4)


def test_fused_score_uses_all_factors_and_clips() -> None:
    detections = [_detection(0, 0, 10, 10, confidence=1.0)]

    score = fuse_score(
        detections,
        overlap_ratio=1.0,
        obstruction_ratio=1.0,
        severities=[5],
    )

    assert score == pytest.approx(1.0)


def test_fused_score_is_zero_without_detections() -> None:
    assert fuse_score([], overlap_ratio=1.0, obstruction_ratio=1.0) == 0.0


def test_violation_detector_profile_ignores_zero_placement() -> None:
    # İhlale özel dedektörde yüksek güven, kaldırım maskesi bulunamasa da
    # (overlap=0) manuel inceleme bandına ulaşmalı; auto_reject'e düşmemeli.
    detections = [_detection(0, 0, 10, 10, confidence=0.9)]

    score = fuse_score(
        detections,
        overlap_ratio=0.0,
        obstruction_ratio=0.0,
        severities=[4],
        profile="violation_detector",
    )

    # 0.70*0.9 + 0.20*(4/5) + 0.10*0 = 0.63 + 0.16 = 0.79
    assert score == pytest.approx(0.79, abs=1e-3)
    assert score >= 0.60


def test_violation_detector_profile_still_penalizes_low_confidence() -> None:
    detections = [_detection(0, 0, 10, 10, confidence=0.4)]

    score = fuse_score(
        detections,
        overlap_ratio=0.0,
        obstruction_ratio=0.0,
        severities=[4],
        profile="violation_detector",
    )

    # 0.70*0.4 + 0.16 = 0.44 -> manuel inceleme altında
    assert score == pytest.approx(0.44, abs=1e-3)
    assert score < 0.60


def test_fuse_score_rejects_unknown_profile() -> None:
    with pytest.raises(ValueError):
        fuse_score(
            [_detection(0, 0, 10, 10)],
            overlap_ratio=0.5,
            obstruction_ratio=0.5,
            profile="yok",
        )


def test_temperature_one_is_identity() -> None:
    for score in (0.05, 0.25, 0.5, 0.75, 0.95):
        assert temperature_scale(score, 1.0) == pytest.approx(score, abs=1e-4)


def test_temperature_above_one_softens_towards_half() -> None:
    softened = temperature_scale(0.9, 2.0)

    assert 0.5 < softened < 0.9


def test_temperature_below_one_sharpens() -> None:
    sharpened = temperature_scale(0.7, 0.5)

    assert sharpened > 0.7


def test_temperature_must_be_positive() -> None:
    with pytest.raises(ValueError):
        temperature_scale(0.5, 0.0)


@pytest.mark.parametrize(
    ("score", "expected"),
    [
        (0.95, "auto_accept"),
        (0.85, "auto_accept"),
        (0.8499, "manual_review"),
        (0.60, "manual_review"),
        (0.5999, "auto_reject"),
        (0.0, "auto_reject"),
    ],
)
def test_decision_bands(score: float, expected: str) -> None:
    decision = decide(
        score,
        auto_accept=0.85,
        manual_review=0.60,
        detection_count=1,
    )

    assert decision.outcome == expected


def test_decision_rejects_when_nothing_detected() -> None:
    decision = decide(
        0.99,
        auto_accept=0.85,
        manual_review=0.60,
        detection_count=0,
    )

    assert decision.outcome == "auto_reject"
    assert decision.status == "auto_rejected"
    assert "yüzey bozulması" in decision.reason


def test_high_score_without_walkway_evidence_downgrades_to_manual_review() -> None:
    # Sokakta park etmiş normal araç: yüksek tespit güveni ama kaldırım
    # örtüşmesi yok. Otomatik onay yerine insan onayına düşmeli.
    decision = decide(
        0.93,
        auto_accept=0.85,
        manual_review=0.60,
        detection_count=1,
        overlap_ratio=0.0,
        min_overlap_for_auto_accept=0.15,
    )

    assert decision.outcome == "manual_review"
    assert decision.status == "pending_review"
    assert "kaldırım örtüşmesi" in decision.reason


def test_high_score_with_walkway_evidence_is_auto_accepted() -> None:
    decision = decide(
        0.93,
        auto_accept=0.85,
        manual_review=0.60,
        detection_count=1,
        overlap_ratio=0.32,
        min_overlap_for_auto_accept=0.15,
    )

    assert decision.outcome == "auto_accept"
    assert decision.status == "auto_approved"


def test_box_overlap_ratios_measure_each_box_against_mask() -> None:
    boxes = [_detection(0, 0, 10, 10), _detection(10, 0, 20, 10)]
    mask = np.zeros((10, 20), dtype=bool)
    mask[:, :10] = True  # yalnızca sol yarı

    assert box_overlap_ratios(boxes, mask) == [1.0, 0.0]


def test_crosswalk_evidence_promotes_vehicle_violation() -> None:
    detection = _detection(0, 0, 10, 10)

    promoted = promote_crosswalk_violations(
        [detection],
        crosswalk_ratios=[0.62],
        sidewalk_ratios=[0.10],
        threshold=0.30,
    )

    assert promoted[0].label == "vehicle_on_crosswalk"


def test_sidewalk_evidence_keeps_walkway_violation() -> None:
    detection = _detection(0, 0, 10, 10)

    promoted = promote_crosswalk_violations(
        [detection],
        crosswalk_ratios=[0.20],
        sidewalk_ratios=[0.80],
        threshold=0.30,
    )

    assert promoted[0].label == "vehicle_on_walkway"


def test_crosswalk_promotion_keeps_model_class_id_and_box() -> None:
    # Sınıf kimliği modelin gerçek çıktısını (vehicle=0) korumalı;
    # yalnızca ihlal etiketi yaya geçidine yükseltilmeli.
    detection = _detection(1, 2, 11, 22, confidence=0.77)

    promoted = promote_crosswalk_violations(
        [detection],
        crosswalk_ratios=[0.30],  # eşiğe tam eşit: yükseltilmeli
        sidewalk_ratios=[0.10],
        threshold=0.30,
    )

    assert promoted[0].label == "vehicle_on_crosswalk"
    assert promoted[0].class_id == 0
    assert promoted[0].confidence == pytest.approx(0.77)
    assert promoted[0].xyxy == detection.xyxy


def test_crosswalk_promotion_requires_more_crosswalk_than_sidewalk() -> None:
    detection = _detection(0, 0, 10, 10)

    promoted = promote_crosswalk_violations(
        [detection],
        crosswalk_ratios=[0.45],
        sidewalk_ratios=[0.45],  # eşit: kaldırım kanıtı daha güçlü değil
        threshold=0.30,
    )

    assert promoted[0].label == "vehicle_on_walkway"


def test_surface_defect_uses_ground_support_instead_of_obstruction() -> None:
    # Bozuk kaldırım: tespit güveni yüksek, kutu kaldırım/yol üzerinde.
    # Kapsama (engelleme) düşük olsa bile skor otomatik kabul bandına ulaşmalı.
    defect = Detection(
        label="surface_defect",
        class_id=3,
        confidence=0.90,
        x1=0,
        y1=0,
        x2=20,
        y2=20,
    )

    score = fuse_score(
        [defect],
        overlap_ratio=0.0,
        obstruction_ratio=0.0,
        severities=[3],
        profile="violation_detector",
        surface_support_ratio=1.0,
    )

    # 0.65*0.90 + 0.20*1.0 + 0.15*(3/5) = 0.585 + 0.20 + 0.09 = 0.875
    assert score == pytest.approx(0.875, abs=1e-3)
    assert score >= 0.85


def test_surface_defect_score_penalized_without_ground_support() -> None:
    defect = Detection(
        label="surface_defect",
        class_id=3,
        confidence=0.90,
        x1=0,
        y1=0,
        x2=20,
        y2=20,
    )

    score = fuse_score(
        [defect],
        overlap_ratio=0.0,
        obstruction_ratio=0.0,
        severities=[3],
        profile="violation_detector",
        surface_support_ratio=0.0,
    )

    # 0.585 + 0 + 0.09 = 0.675 -> manuel inceleme bandı, otomatik kabul değil
    assert score == pytest.approx(0.675, abs=1e-3)
    assert 0.60 <= score < 0.85


def test_surface_defect_profile_not_used_when_vehicle_also_detected() -> None:
    defect = Detection(
        label="surface_defect", class_id=3, confidence=0.9, x1=0, y1=0, x2=20, y2=20
    )
    vehicle = Detection(
        label="vehicle_on_walkway", class_id=0, confidence=0.9, x1=0, y1=0, x2=20, y2=20
    )

    score = fuse_score(
        [defect, vehicle],
        overlap_ratio=0.0,
        obstruction_ratio=0.0,
        severities=[3, 4],
        profile="violation_detector",
        surface_support_ratio=1.0,
    )

    # İhlal profili: 0.70*0.9 + 0.10*0 + 0.20*(4/5) = 0.79
    assert score == pytest.approx(0.79, abs=1e-3)


def test_surface_defect_high_score_with_ground_evidence_is_auto_accepted() -> None:
    decision = decide(
        0.90,
        auto_accept=0.85,
        manual_review=0.60,
        detection_count=1,
        overlap_ratio=0.0,  # kaldırım maskesi bozulmayı kaçırmış olabilir
        min_overlap_for_auto_accept=0.15,
        evidence_ratio=0.72,  # ama zemin (kaldırım/yol) örtüşmesi güçlü
        evidence_label="yüzey (kaldırım/yol) örtüşmesi",
    )

    assert decision.outcome == "auto_accept"


def test_surface_defect_high_score_without_ground_evidence_stays_manual() -> None:
    decision = decide(
        0.90,
        auto_accept=0.85,
        manual_review=0.60,
        detection_count=1,
        overlap_ratio=0.0,
        min_overlap_for_auto_accept=0.15,
        evidence_ratio=0.04,
        evidence_label="yüzey (kaldırım/yol) örtüşmesi",
    )

    assert decision.outcome == "manual_review"
    assert "yüzey (kaldırım/yol) örtüşmesi" in decision.reason


def test_crosswalk_promotion_ignores_non_vehicle_classes() -> None:
    furniture = Detection(
        label="street_furniture",
        class_id=1,
        confidence=0.8,
        x1=0,
        y1=0,
        x2=10,
        y2=10,
    )

    promoted = promote_crosswalk_violations(
        [furniture],
        crosswalk_ratios=[0.95],
        sidewalk_ratios=[0.0],
        threshold=0.30,
    )

    assert promoted[0].label == "street_furniture"
    assert promoted[0].class_id == 1
