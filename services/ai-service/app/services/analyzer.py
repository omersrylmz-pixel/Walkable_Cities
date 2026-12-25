"""Uçtan uca analiz orkestrasyonu.

Akış: görsel çözme -> nesne tespiti -> segmentasyon -> overlap -> skor
füzyonu/kalibrasyon -> karar. ONNX modelleri yüklü değilse (geliştirme/CI)
deterministik yedek hat kullanılır; bu durum yanıtta `backend: "heuristic"`
olarak açıkça bildirilir.
"""

from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone

from app.core.config import Settings
from app.schemas.analysis import (
    AnalyzeResponse,
    BoundingBox,
    DecisionOut,
    DetectionOut,
    ImageInfo,
    LatencyOut,
    MaskRle,
    MetricsOut,
    ModelVersion,
    ScoreOut,
    SegmentationOut,
    Thresholds,
)
from app.services.classes import rule_for
from app.services.detector import Detection, OnnxDetector
from app.services.heuristic import heuristic_detect, heuristic_segment
from app.services.imaging import decode_image, rle_encode
from app.services.onnx_models import ModelRegistry
from app.services.scoring import (
    Decision,
    box_overlap_ratios,
    compute_overlap,
    decide,
    fuse_score,
    promote_crosswalk_violations,
    temperature_scale,
)
from app.services.segmenter import (
    OnnxCrosswalkDetector,
    OnnxSegmenter,
    merge_crosswalk_mask,
)
from app.services.surface_classifier import OnnxSurfaceClassifier

#: İstenen request id üst sınırı (başlıktan gelen değerler için).
MAX_REQUEST_ID_LENGTH = 64


class Analyzer:
    """Tek bir görseli analiz eder; durum tutmaz (thread-safe)."""

    def __init__(self, registry: ModelRegistry, settings: Settings) -> None:
        self.registry = registry
        self.settings = settings

        self._detector = (
            OnnxDetector(registry.detector, settings, registry.class_names)
            if registry.detector
            else None
        )
        self._segmenter = (
            OnnxSegmenter(registry.segmenter, settings) if registry.segmenter else None
        )
        self._crosswalk = (
            OnnxCrosswalkDetector(registry.crosswalk, settings)
            if registry.crosswalk
            else None
        )
        self._surface_classifier = (
            OnnxSurfaceClassifier(registry.surface_classifier, settings)
            if registry.surface_classifier
            else None
        )

    def analyze(
        self,
        data: bytes,
        *,
        declared_mime: str | None = None,
        include_mask: bool = False,
        request_id: str | None = None,
    ) -> AnalyzeResponse:
        total_start = time.perf_counter()

        preprocess_start = time.perf_counter()
        image = decode_image(
            data,
            max_bytes=self.settings.max_upload_bytes,
            max_dimension=self.settings.max_image_dimension,
            target_max_dimension=self.settings.analysis_max_dimension,
            declared_mime=declared_mime,
        )
        preprocess_ms = _elapsed_ms(preprocess_start)

        if self._detector is not None:
            detector_start = time.perf_counter()
            detections = self._detector.detect(image.rgb)
            detector_ms = _elapsed_ms(detector_start)
        else:
            detector_start = time.perf_counter()
            detections = heuristic_detect(image.rgb)
            detector_ms = _elapsed_ms(detector_start)

        # Yüzey bozulması yedek kanalı: dedektör hiçbir engel bulamadığında
        # görselin merkez kırpmasını ikili sınıflandırıcıya sorar. Yalnızca
        # yüksek güvenli (>= surface_classifier_threshold) yüzey sorunları
        # `surface_defect` bölgesi olarak hatta girer; aksi halde tespit yok.
        surface_classifier_ms = 0.0
        surface_fallback_used = False
        if self._surface_classifier is not None and not detections:
            classifier_start = time.perf_counter()
            crop = self._surface_classifier.center_crop(image.rgb)
            probability = self._surface_classifier.problem_probability(image.rgb, crop)
            surface_classifier_ms = _elapsed_ms(classifier_start)
            if probability >= self.settings.surface_classifier_threshold:
                surface_fallback_used = True
                detections = [
                    Detection(
                        label="surface_defect",
                        class_id=_class_id_for(self.registry.class_names, "surface_defect"),
                        confidence=probability,
                        x1=float(crop.x1),
                        y1=float(crop.y1),
                        x2=float(crop.x2),
                        y2=float(crop.y2),
                    )
                ]

        if self._segmenter is not None:
            segmenter_start = time.perf_counter()
            segmentation = self._segmenter.segment(image.rgb)
            segmenter_ms = _elapsed_ms(segmenter_start)
        else:
            segmenter_start = time.perf_counter()
            segmentation = heuristic_segment(image.rgb)
            segmenter_ms = _elapsed_ms(segmenter_start)

        # Ayrı yaya geçidi dedektörü (varsa) Cityscapes'ın ölü crosswalk kanalının
        # yerine geçit maskesini üretir; kaldırım/yürünebilir alan buna göre
        # yeniden birleştirilir.
        if self._crosswalk is not None:
            crosswalk_start = time.perf_counter()
            crosswalk_mask = self._crosswalk.detect_mask(image.rgb)
            segmentation = merge_crosswalk_mask(segmentation, crosswalk_mask)
            segmenter_ms = round(segmenter_ms + _elapsed_ms(crosswalk_start), 2)

        postprocess_start = time.perf_counter()

        detections = _stable_sort(detections)

        # Yaya geçidi ihlali: araç kutusu yaya geçidi maskesiyle kaldırımdan
        # daha fazla örtüşüyorsa sınıfı yaya geçidi ihlaline yükselt.
        crosswalk_overlaps = box_overlap_ratios(detections, segmentation.crosswalk)
        sidewalk_overlaps = box_overlap_ratios(detections, segmentation.sidewalk)
        detections = promote_crosswalk_violations(
            detections,
            crosswalk_overlaps,
            sidewalk_overlaps,
            self.settings.crosswalk_promote_overlap,
        )

        overlap = compute_overlap(detections, segmentation.walkable)

        # Yüzey bozulması kanıtı: Cityscapes bozuk kaldırımı sıklıkla "road"
        # olarak sınıflandırdığı için zemin = yürünebilir alan | yol.
        ground = (
            segmentation.walkable | segmentation.road
            if segmentation.road is not None
            else segmentation.walkable
        )
        ground_overlaps = box_overlap_ratios(detections, ground)
        surface_support = max(
            (
                ratio
                for detection, ratio in zip(detections, ground_overlaps, strict=False)
                if detection.label == "surface_defect"
            ),
            default=0.0,
        )
        has_surface = any(
            detection.label == "surface_defect" for detection in detections
        )
        if has_surface and surface_support > overlap.overlap_ratio:
            evidence_ratio = surface_support
            evidence_label = "yüzey (kaldırım/yol) örtüşmesi"
        else:
            evidence_ratio = overlap.overlap_ratio
            evidence_label = "kaldırım örtüşmesi"

        rules = [rule_for(detection.label) for detection in detections]
        severities = [severity for _, severity in rules]

        raw_score = fuse_score(
            detections,
            overlap.overlap_ratio,
            overlap.obstruction_ratio,
            severities,
            profile=self.settings.scoring_profile,
            surface_support_ratio=surface_support if has_surface else None,
        )
        calibrated_score = temperature_scale(raw_score, self.settings.score_temperature)
        decision = decide(
            calibrated_score,
            auto_accept=self.settings.auto_accept_threshold,
            manual_review=self.settings.manual_review_threshold,
            detection_count=len(detections),
            overlap_ratio=overlap.overlap_ratio,
            min_overlap_for_auto_accept=self.settings.min_overlap_for_auto_accept,
            evidence_ratio=evidence_ratio,
            evidence_label=evidence_label,
        )
        if surface_fallback_used:
            decision = _guard_surface_fallback_decision(decision, calibrated_score)
        elif self.registry.backend == "heuristic":
            decision = _guard_heuristic_decision(decision)

        detection_outputs = [
            DetectionOut(
                label=detection.label,
                class_id=detection.class_id,
                confidence=round(detection.confidence, 4),
                box=BoundingBox(
                    x=round(detection.x1, 2),
                    y=round(detection.y1, 2),
                    width=round(detection.x2 - detection.x1, 2),
                    height=round(detection.y2 - detection.y1, 2),
                ),
                overlap_ratio=detection_overlap,
                crosswalk_overlap_ratio=crosswalk_overlap,
                severity=severity,
                violation_type=violation_type,
            )
            for detection, detection_overlap, crosswalk_overlap, (violation_type, severity) in zip(
                detections,
                overlap.per_detection,
                crosswalk_overlaps,
                rules,
                strict=False,
            )
        ]

        mask = None
        if include_mask:
            mask = MaskRle(
                size=(image.height, image.width),
                counts=rle_encode(segmentation.walkable),
            )

        postprocess_ms = _elapsed_ms(postprocess_start)
        total_ms = _elapsed_ms(total_start)

        return AnalyzeResponse(
            request_id=request_id or uuid.uuid4().hex,
            backend=self.registry.backend,
            deterministic=True,
            models=self.model_versions(),
            image=ImageInfo(
                width=image.width,
                height=image.height,
                original_width=image.original_width,
                original_height=image.original_height,
                mime_type=image.mime_type,
                sha256=image.sha256,
                byte_size=image.byte_size,
            ),
            detections=detection_outputs,
            segmentation=SegmentationOut(
                walkable_area_ratio=round(segmentation.walkable_area_ratio, 4),
                sidewalk_ratio=round(segmentation.sidewalk_ratio, 4),
                crosswalk_ratio=round(segmentation.crosswalk_ratio, 4),
                obstacle_ratio=round(segmentation.obstacle_ratio, 4),
                mask=mask,
            ),
            metrics=MetricsOut(
                overlap_ratio=overlap.overlap_ratio,
                obstruction_ratio=overlap.obstruction_ratio,
                top_confidence=round(
                    max((detection.confidence for detection in detections), default=0.0), 4
                ),
                detection_count=len(detections),
            ),
            score=ScoreOut(
                raw=raw_score,
                calibrated=calibrated_score,
                temperature=self.settings.score_temperature,
            ),
            decision=DecisionOut(
                outcome=decision.outcome,  # type: ignore[arg-type]
                status=decision.status,  # type: ignore[arg-type]
                reason=decision.reason,
                thresholds=Thresholds(
                    auto_accept=self.settings.auto_accept_threshold,
                    manual_review=self.settings.manual_review_threshold,
                ),
            ),
            latency=LatencyOut(
                preprocess_ms=preprocess_ms,
                detector_ms=detector_ms,
                segmenter_ms=segmenter_ms,
                surface_classifier_ms=surface_classifier_ms,
                postprocess_ms=postprocess_ms,
                total_ms=total_ms,
            ),
            model_version=self.registry.model_version,
            analyzed_at=datetime.now(timezone.utc),
        )

    def model_versions(self) -> list[ModelVersion]:
        return [ModelVersion(**entry) for entry in self.registry.describe()]


def _guard_surface_fallback_decision(decision: Decision, score: float) -> Decision:
    """Yedek sınıflandırıcıdan gelen tespitleri otomatik kabulden alıkoyar.

    Yüzey sınıflandırıcı merkez kırpmaya baktığı için zemin örtüşmesi yüksek
    çıkabilir; bu da Project Sidewalk negatiflerinde yanlış otomatik kabul
    üretiyordu. Yedek kaynaklı tespitler en fazla manuel incelemeye çıkar.
    """
    if decision.outcome != "auto_accept":
        return decision
    return Decision(
        outcome="manual_review",
        status="pending_review",
        reason=(
            f"Skor {score:.2f} yüksek ama tespit yalnızca yüzey sınıflandırıcı "
            "yedeğinden geldi; insan onayı gerekli"
        ),
    )


def _guard_heuristic_decision(decision: Decision) -> Decision:
    """Heuristic sonuçlar hiçbir zaman otomatik kabul üretemez."""
    if decision.outcome != "auto_accept":
        return decision
    return Decision(
        outcome="manual_review",
        status="pending_review",
        reason="Heuristic yedek hat sonucu otomatik kabul edilemez.",
    )


def _class_id_for(class_names: list[str], label: str) -> int:
    try:
        return class_names.index(label)
    except ValueError:
        return -1


def _stable_sort(detections: list[Detection]) -> list[Detection]:
    """Aynı görsel için her zaman aynı sırayı garanti eder."""
    return sorted(
        detections,
        key=lambda item: (
            -round(item.confidence, 6),
            round(item.y1, 2),
            round(item.x1, 2),
            item.label,
        ),
    )


def _elapsed_ms(start: float) -> float:
    return round((time.perf_counter() - start) * 1000, 2)


def normalize_request_id(value: str | None) -> str | None:
    if not value:
        return None

    cleaned = value.strip()
    if not cleaned or len(cleaned) > MAX_REQUEST_ID_LENGTH:
        return None

    if not all(character.isalnum() or character in "-_." for character in cleaned):
        return None

    return cleaned
