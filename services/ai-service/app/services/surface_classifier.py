"""Yüzey bozulması (kaldırım deformasyonu) için DINOv2 tabanlı ikili sınıflandırıcı.

Dedektör hiç tespit üretemediğinde devreye giren opsiyonel bir yedek kanaldır:
Project Sidewalk `surface_problem_dinov2_tiny` (kuantize ONNX) modeli, görselin
merkezinden alınan kırpmada "yüzey sorunu var mı?" sorusunu yanıtlar. Çıktı,
sınıf 0 ("correct" = bildirilen yüzey sorunu görselde mevcut) olasılığıdır.

Model kartı: https://huggingface.co/projectsidewalk/quantized_surface_problem_dinov2_tiny_onnx
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image

from app.core.config import Settings
from app.services.onnx_models import LoadedModel

#: Hugging Face `preprocessor_config.json` değerleri (ImageNet normalizasyonu).
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


@dataclass(frozen=True)
class SurfaceCrop:
    """Merkez kırpmanın analiz edilen görsel uzayındaki piksel sınırları."""

    x1: int
    y1: int
    x2: int
    y2: int


class OnnxSurfaceClassifier:
    """Kuantize DINOv2 yüzey-sorunu sınıflandırıcısı (deterministik, CPU)."""

    def __init__(self, model: LoadedModel, settings: Settings) -> None:
        self.model = model
        self.settings = settings

    def center_crop(self, rgb: np.ndarray) -> SurfaceCrop:
        height, width = rgb.shape[:2]
        fraction = min(1.0, max(0.1, self.settings.surface_classifier_crop_fraction))
        margin = (1.0 - fraction) / 2.0
        x1 = int(width * margin)
        y1 = int(height * margin)
        x2 = int(width * (1.0 - margin))
        y2 = int(height * (1.0 - margin))
        return SurfaceCrop(
            x1=max(0, x1),
            y1=max(0, y1),
            x2=min(width, max(x1 + 1, x2)),
            y2=min(height, max(y1 + 1, y2)),
        )

    def preprocess(self, rgb: np.ndarray, crop: SurfaceCrop | None = None) -> np.ndarray:
        """Merkez kırpma -> shortest edge 256 (bicubic) -> center crop 224 -> normalize."""
        region = crop or self.center_crop(rgb)
        image = Image.fromarray(rgb[region.y1 : region.y2, region.x1 : region.x2])

        short_edge = self.settings.surface_classifier_resize_short_edge
        width, height = image.size
        scale = short_edge / min(width, height)
        resized_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
        if resized_size != image.size:
            image = image.resize(resized_size, Image.Resampling.BICUBIC)

        size = self.settings.surface_classifier_input_size
        left = max(0, (image.width - size) // 2)
        top = max(0, (image.height - size) // 2)
        image = image.crop((left, top, left + size, top + size))

        array = np.asarray(image, dtype=np.float32) / 255.0
        mean = np.asarray(IMAGENET_MEAN, dtype=np.float32)
        std = np.asarray(IMAGENET_STD, dtype=np.float32)
        array = (array - mean) / std
        return np.ascontiguousarray(array.transpose(2, 0, 1)[None, ...], dtype=np.float32)

    def problem_probability(self, rgb: np.ndarray, crop: SurfaceCrop | None = None) -> float:
        """Yüzey sorunu bulunma olasılığını [0, 1] aralığında döndürür."""
        logits = np.asarray(self.model.run(self.preprocess(rgb, crop))[0], dtype=np.float32)
        logits = logits.reshape(-1)
        if logits.size < 2:
            return 0.0
        pair = logits[:2] - float(logits[:2].max())
        exps = np.exp(pair)
        return float(exps[0] / exps.sum())
