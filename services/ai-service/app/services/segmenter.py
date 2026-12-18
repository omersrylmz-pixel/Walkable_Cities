"""ONNX segmentasyon adaptörleri (kaldırım/yol ve yaya geçidi maskeleri)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image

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


class OnnxCrosswalkSegmenter:
    """Tek sınıflı (`crosswalk`) YOLO-seg ONNX modeli için maske çözücü.

    Sözleşme: `output0` [1, 4 + nc + N, A] (kutu xywh, sınıf skorları, N maske
    katsayısı) ve `output1` [1, N, h, w] protomask. Örnek çıktı boyutları
    (`imgsz=512`, tek sınıf): `output0 [1, 37, 5376]`, `output1 [1, 32, 128, 128]`.

    Maskeler protomaskların doğrusal kombinasyonunun sigmoididir; letterbox
    dolgusu geri alınıp görselin gerçek boyutuna getirilir.
    """

    def __init__(self, model: LoadedModel, settings: Settings) -> None:
        self.model = model
        self.settings = settings

    def segment_mask(self, rgb: np.ndarray) -> np.ndarray:
        height, width = rgb.shape[:2]
        size = self.settings.crosswalk_input_size
        canvas, scale, pad_x, pad_y = letterbox(rgb, size)
        outputs = self.model.run(to_nchw(canvas))
        if len(outputs) < 2:
            raise ValueError("Yaya geçidi modeli iki çıktı (tespit + protomask) üretmeli")
        mask = self.decode_masks(
            outputs[0],
            outputs[1],
            size=size,
            confidence=self.settings.crosswalk_confidence_threshold,
            mask_threshold=self.settings.crosswalk_mask_threshold,
        )
        scaled_w = max(1, int(round(width * scale)))
        scaled_h = max(1, int(round(height * scale)))
        cropped = mask[pad_y : pad_y + scaled_h, pad_x : pad_x + scaled_w]
        return resize_mask_nearest(cropped, height, width)

    @staticmethod
    def decode_masks(
        detections: np.ndarray,
        protos: np.ndarray,
        *,
        size: int,
        confidence: float,
        mask_threshold: float = 0.5,
    ) -> np.ndarray:
        """Ham YOLO-seg çıktılarından `size x size` birleşik bool maske üretir."""
        pred = np.asarray(detections)
        proto = np.asarray(protos)
        if pred.ndim == 3:
            pred = pred[0]
        if proto.ndim == 4:
            proto = proto[0]
        if pred.ndim != 2 or proto.ndim != 3:
            raise ValueError(f"Beklenmeyen yaya geçidi çıktı boyutları: {detections.shape}, {protos.shape}")
        # [A, C] biçiminde transpoze çıktı gelirse [C, A]'ya çevir.
        if pred.shape[0] > pred.shape[1] and pred.shape[1] >= 5 + proto.shape[0]:
            pred = pred.T

        channels, num_proto = pred.shape[0], proto.shape[0]
        num_classes = channels - 4 - num_proto
        if num_classes < 1:
            raise ValueError("Yaya geçidi tespit çıktısında maske katsayısı yok")

        scores = pred[4 : 4 + num_classes].max(axis=0)
        keep = np.flatnonzero(scores >= confidence)
        if keep.size == 0:
            return np.zeros((size, size), dtype=bool)

        coefficients = pred[4 + num_classes : 4 + num_classes + num_proto][:, keep]  # [N, k]
        flat_proto = proto.reshape(num_proto, -1)  # [N, h*w]
        logits = coefficients.T @ flat_proto  # [k, h*w]
        masks = 1.0 / (1.0 + np.exp(-logits.astype(np.float32)))
        proto_h, proto_w = proto.shape[1], proto.shape[2]
        masks = masks.reshape(-1, proto_h, proto_w)

        combined = np.zeros((size, size), dtype=np.float32)
        for mask in masks:
            resized = np.asarray(
                Image.fromarray(mask.astype(np.float32)).resize(
                    (size, size), Image.Resampling.BILINEAR
                ),
                dtype=np.float32,
            )
            combined = np.maximum(combined, resized)
        return combined >= mask_threshold
