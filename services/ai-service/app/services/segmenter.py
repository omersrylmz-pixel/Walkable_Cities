"""ONNX segmentasyon adaptörleri (kaldırım/yol ve yaya geçidi maskeleri)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.core.config import Settings
from app.services.imaging import letterbox, resize_mask_nearest, resize_rgb, to_nchw
from app.services.onnx_models import LoadedModel

SIDEWALK_CLASS = 1
CROSSWALK_CLASS = 2
ROAD_CLASS = 3
OBSTACLE_CLASS = 4


@dataclass(frozen=True)
class Segmentation:
    walkable: np.ndarray
    sidewalk_ratio: float
    crosswalk_ratio: float
    obstacle_ratio: float
    #: Ham kaldırım, yaya geçidi ve yol maskeleri (yaya geçidi ihlalini
    #: ayırmak ve yüzey bozulması için zemin kanıtı üretmek üzere).
    sidewalk: np.ndarray | None = None
    crosswalk: np.ndarray | None = None
    road: np.ndarray | None = None

    @property
    def walkable_area_ratio(self) -> float:
        return float(self.walkable.mean()) if self.walkable.size else 0.0


def merge_crosswalk_mask(segmentation: Segmentation, crosswalk: np.ndarray) -> Segmentation:
    """Ayrı yaya geçidi modelinden gelen maskeyi segmentasyonla birleştirir.

    Cityscapes tabanlı segmenter yaya geçidini sıklıkla `road` ya da
    `sidewalk` olarak etiketler. Yaya geçidi modeli geçit bölgesini daha
    güvenilir bulduğu için bu bölge kaldırım maskesinden çıkarılır; yürünebilir
    alan `kaldırım | yaya geçidi` olur. Böylece yükseltme kuralındaki
    "geçit örtüşmesi > kaldırım örtüşmesi" karşılaştırması anlamlı kalır.
    """
    sidewalk_base = segmentation.sidewalk if segmentation.sidewalk is not None else segmentation.walkable
    sidewalk = sidewalk_base & ~crosswalk
    walkable = sidewalk | crosswalk
    road = segmentation.road & ~crosswalk if segmentation.road is not None else None
    total = float(walkable.size) or 1.0
    return Segmentation(
        walkable=walkable,
        sidewalk_ratio=float(sidewalk.sum()) / total,
        crosswalk_ratio=float(crosswalk.sum()) / total,
        obstacle_ratio=segmentation.obstacle_ratio,
        sidewalk=sidewalk,
        crosswalk=crosswalk,
        road=road,
    )


class OnnxSegmenter:
    def __init__(self, model: LoadedModel, settings: Settings) -> None:
        self.model = model
        self.settings = settings

    def segment(self, rgb: np.ndarray) -> Segmentation:
        height, width = rgb.shape[:2]
        size = self.settings.segmenter_input_size

        square = resize_rgb(rgb, size, size)
        class_map = self._class_map(self.model.run(to_nchw(square))[0])

        sidewalk = resize_mask_nearest(class_map == SIDEWALK_CLASS, height, width)
        crosswalk = resize_mask_nearest(class_map == CROSSWALK_CLASS, height, width)
        road = resize_mask_nearest(class_map == ROAD_CLASS, height, width)
        obstacle = resize_mask_nearest(class_map == OBSTACLE_CLASS, height, width)
        walkable = sidewalk | crosswalk

        total = float(height * width) or 1.0
        return Segmentation(
            walkable=walkable,
            sidewalk_ratio=float(sidewalk.sum()) / total,
            crosswalk_ratio=float(crosswalk.sum()) / total,
            obstacle_ratio=float(obstacle.sum()) / total,
            sidewalk=sidewalk,
            crosswalk=crosswalk,
            road=road,
        )

    def _class_map(self, output: np.ndarray) -> np.ndarray:
        raw = np.asarray(output)

        if raw.ndim == 4:
            # [1, C, H, W] logits
            return np.argmax(raw[0], axis=0).astype(np.int32)

        if raw.ndim == 3:
            if raw.shape[0] == 1:
                # [1, H, W] sınıf indeksleri
                return raw[0].astype(np.int32)
            if raw.shape[0] <= 32:
                # [C, H, W] logits
                return np.argmax(raw, axis=0).astype(np.int32)
            # [H, W, 1]
            return raw[:, :, 0].astype(np.int32)

        if raw.ndim == 2:
            return raw.astype(np.int32)

        raise ValueError(f"Beklenmeyen segmentasyon çıktı boyutu: {raw.shape}")


class OnnxCrosswalkDetector:
    """Tek sınıflı (`crosswalk`) YOLO dedektöründen kutu tabanlı maske üretir.

    CDSet-3434 yaya geçidi veri seti kutu (bounding box) etiketlidir; model
    YOLO11n dedektörü olarak eğitilir. Sözleşme: `output0` [1, 4 + nc, A]
    (kutu xywh + sınıf skorları, `imgsz=512` için statik örnek `[1, 5, 5376]`).
    Geçit kutuları görselin gerçek boyutuna geri izdüşürülüp birleşik dikdörtgen
    maskeye dönüştürülür; yaya geçidi bölgesi bu maskeyle temsil edilir.
    """

    def __init__(self, model: LoadedModel, settings: Settings) -> None:
        self.model = model
        self.settings = settings

    def detect_mask(self, rgb: np.ndarray) -> np.ndarray:
        height, width = rgb.shape[:2]
        size = self.settings.crosswalk_input_size
        canvas, scale, pad_x, pad_y = letterbox(rgb, size)
        outputs = self.model.run(to_nchw(canvas))
        boxes = self.decode_boxes(
            outputs[0],
            confidence=self.settings.crosswalk_confidence_threshold,
        )
        mask = np.zeros((height, width), dtype=bool)
        inv_scale = 1.0 / scale if scale > 0 else 1.0
        for _, x1, y1, x2, y2 in boxes:
            left = int(round((x1 - pad_x) * inv_scale))
            top = int(round((y1 - pad_y) * inv_scale))
            right = int(round((x2 - pad_x) * inv_scale))
            bottom = int(round((y2 - pad_y) * inv_scale))
            left, right = max(0, min(width, left)), max(0, min(width, right))
            top, bottom = max(0, min(height, top)), max(0, min(height, bottom))
            if right > left and bottom > top:
                mask[top:bottom, left:right] = True
        return mask

    @staticmethod
    def decode_boxes(
        detections: np.ndarray,
        *,
        confidence: float,
    ) -> list[tuple[float, float, float, float, float]]:
        """YOLO tespit çıktısından eşiği geçen `(skor, x1, y1, x2, y2)` kutuları."""
        pred = np.asarray(detections)
        if pred.ndim == 3:
            pred = pred[0]
        if pred.ndim != 2:
            raise ValueError(f"Beklenmeyen yaya geçidi çıktı boyutu: {detections.shape}")
        # [A, C] biçiminde aday-birincil çıktı gelirse [C, A]'ya çevir
        # (kanal-birincil çıktıda en az 5 kanal vardır: 4 kutu + >=1 sınıf).
        if pred.shape[0] < 5 and pred.shape[1] >= 5:
            pred = pred.T
        num_classes = pred.shape[0] - 4
        if num_classes < 1:
            raise ValueError("Yaya geçidi tespit çıktısında sınıf kanalı yok")

        scores = pred[4 : 4 + num_classes].max(axis=0)
        keep = np.flatnonzero(scores >= confidence)
        boxes: list[tuple[float, float, float, float, float]] = []
        for index in keep:
            cx, cy, w, h = (float(value) for value in pred[:4, index])
            boxes.append(
                (
                    float(scores[index]),
                    cx - w / 2.0,
                    cy - h / 2.0,
                    cx + w / 2.0,
                    cy + h / 2.0,
                )
            )
        return boxes
