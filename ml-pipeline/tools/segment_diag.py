"""Segmenter sınıf dağılımını ve maskeyi bölge bölge raporlar (tanı)."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image


def _service_root() -> Path:
    return Path(__file__).resolve().parents[2] / "services" / "ai-service"


def main(image_path: str) -> int:
    service_root = _service_root()
    if str(service_root) not in sys.path:
        sys.path.insert(0, str(service_root))

    from app.core.config import Settings  # noqa: PLC0415
    from app.services.imaging import resize_rgb, to_nchw  # noqa: PLC0415
    from app.services.onnx_models import ModelRegistry  # noqa: PLC0415

    settings = Settings(model_dir=str(service_root / "models"), warmup_on_startup=False)
    registry = ModelRegistry(settings)
    registry.load()
    assert registry.segmenter is not None

    rgb = np.asarray(Image.open(image_path).convert("RGB"))
    h, w = rgb.shape[:2]
    size = settings.segmenter_input_size
    square = resize_rgb(rgb, size, size)
    output = registry.segmenter.run(to_nchw(square))[0]
    class_map = np.argmax(output[0], axis=0)

    names = ["background", "sidewalk", "crosswalk", "road", "obstacle"]
    total = class_map.size
    counts = {names[i]: float((class_map == i).sum()) / total for i in range(5)}
    print("Görsel:", image_path, f"({w}x{h})")
    print("Sınıf dağılımı (512 kare):")
    for name, ratio in counts.items():
        print(f"  {name:<10} {ratio:.3f}")

    # Üst/alt/orta bant dağılımı (görsel koordinatları)
    bands = [("üst 0-25%", 0, h // 4), ("üst-orta 25-50%", h // 4, h // 2),
             ("alt-orta 50-75%", h // 2, 3 * h // 4), ("alt 75-100%", 3 * h // 4, h)]
    full_map = np.asarray(
        Image.fromarray(class_map.astype(np.uint8)).resize((w, h), Image.NEAREST)
    )
    print("Dikey bant dağılımı:")
    for label, y0, y1 in bands:
        band = full_map[y0:y1]
        counts_b = {names[i]: float((band == i).sum()) / band.size for i in range(5)}
        top = sorted(counts_b.items(), key=lambda kv: kv[1], reverse=True)[:2]
        print(f"  {label:<16} " + ", ".join(f"{k}={v:.2f}" for k, v in top))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1]))
