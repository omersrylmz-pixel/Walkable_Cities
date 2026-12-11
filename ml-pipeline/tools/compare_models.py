"""Eski ve yeni dedektörü aynı görsellerde doğrudan ONNX çıkarımıyla karşılaştırır.

Kullanım:
    python tools/compare_models.py --old "%TEMP%/old_model/detector_old.onnx" \
        --new ../services/ai-service/models/detector.onnx \
        --images runs/eval/images --pattern "positive_*.jpg"

Her görsel için modellerin sınıf skorlarının en yükseğini ve araç skorunu
(eski modelde tek sınıf, yeni modelde 0) yazdırır. Amaç: yeni modelin araç
tespitindeki düşüşün gerçek bir regresyon mu yoksa farklı görsel kümesi mi
olduğunu ayırt etmek.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps


def letterbox(image: np.ndarray, size: int, pad_value: int = 114) -> np.ndarray:
    height, width = image.shape[:2]
    scale = min(size / width, size / height)
    new_width = max(1, int(round(width * scale)))
    new_height = max(1, int(round(height * scale)))
    resized = Image.fromarray(image).resize((new_width, new_height), Image.Resampling.BILINEAR)
    canvas = np.full((size, size, 3), pad_value, dtype=np.uint8)
    pad_x = (size - new_width) // 2
    pad_y = (size - new_height) // 2
    canvas[pad_y : pad_y + new_height, pad_x : pad_x + new_width] = np.asarray(resized)
    return canvas


def to_nchw(image: np.ndarray) -> np.ndarray:
    chw = np.transpose(image.astype(np.float32) / 255.0, (2, 0, 1))
    return np.ascontiguousarray(chw[np.newaxis, ...])


def load_rgb(path: Path) -> np.ndarray:
    with Image.open(path) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
        return np.asarray(image, dtype=np.uint8)


def scores(session: ort.InferenceSession, rgb: np.ndarray) -> np.ndarray:
    """[C] sınıf başına maksimum skor döndürür."""
    tensor = to_nchw(letterbox(rgb, 640))
    raw = np.asarray(session.run(None, {session.get_inputs()[0].name: tensor})[0])
    if raw.ndim == 3:
        raw = raw[0]
    channels = raw.shape[0]
    if raw.shape[0] < raw.shape[1] and raw.shape[0] <= 4 + 512:
        raw = raw.T
    class_scores = raw[:, 4:]
    return class_scores.max(axis=0)


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--old", required=True)
    parser.add_argument("--new", required=True)
    parser.add_argument("--images", required=True)
    parser.add_argument("--pattern", default="*.jpg")
    parser.add_argument("--out", default="")
    args = parser.parse_args(argv)

    old = ort.InferenceSession(args.old, providers=["CPUExecutionProvider"])
    new = ort.InferenceSession(args.new, providers=["CPUExecutionProvider"])

    rows = []
    for path in sorted(Path(args.images).glob(args.pattern)):
        rgb = load_rgb(path)
        old_scores = scores(old, rgb)
        new_scores = scores(new, rgb)
        row = {
            "file": path.name,
            "old_top": round(float(old_scores.max()), 4),
            "new_top": round(float(new_scores.max()), 4),
            "new_vehicle": round(float(new_scores[0]), 4),
            "new_all": [round(float(value), 4) for value in new_scores],
        }
        rows.append(row)
        print(
            f"{path.name[:52]:54s} old={row['old_top']:.3f} "
            f"new={row['new_top']:.3f} vehicle={row['new_vehicle']:.3f}"
        )

    if rows:
        old_med = float(np.median([row["old_top"] for row in rows]))
        new_med = float(np.median([row["new_top"] for row in rows]))
        vehicle_med = float(np.median([row["new_vehicle"] for row in rows]))
        print(
            f"\nmedyan: old={old_med:.3f} new={new_med:.3f} new_vehicle={vehicle_med:.3f} "
            f"| görsel={len(rows)}"
        )

    if args.out:
        Path(args.out).write_text(
            json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print("rapor:", args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
