"""Segmenter maskesini görsel üzerine bindirip kaydeder (tanı aracı)."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image


def _service_root() -> Path:
    return Path(__file__).resolve().parents[2] / "services" / "ai-service"


def main(image_path: str, output: str) -> int:
    service_root = _service_root()
    if str(service_root) not in sys.path:
        sys.path.insert(0, str(service_root))

    from app.core.config import Settings  # noqa: PLC0415
    from app.services.onnx_models import ModelRegistry  # noqa: PLC0415
    from app.services.segmenter import OnnxSegmenter  # noqa: PLC0415

    settings = Settings(
        model_dir=str(service_root / "models"),
        warmup_on_startup=False,
    )
    registry = ModelRegistry(settings)
    registry.load()
    if registry.segmenter is None:
        raise SystemExit("segmenter yüklenemedi")

    segmenter = OnnxSegmenter(registry.segmenter, settings)

    rgb = np.asarray(Image.open(image_path).convert("RGB"))
    seg = segmenter.segment(rgb)
    h, w = rgb.shape[:2]
    walkable = Image.fromarray(seg.walkable).resize((w, h), Image.NEAREST)

    overlay = rgb.copy()
    mask = np.asarray(walkable, dtype=bool)
    overlay[mask] = (overlay[mask] * 0.4 + np.array([245, 179, 1]) * 0.6).astype(np.uint8)

    Image.fromarray(overlay).save(output, quality=90)
    print(
        f"walkable={seg.walkable_area_ratio:.3f} sidewalk={seg.sidewalk_ratio:.3f} "
        f"crosswalk={seg.crosswalk_ratio:.3f} obstacle={seg.obstacle_ratio:.3f}"
    )
    print(f"kaydedildi: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "mask_overlay.jpg"))
