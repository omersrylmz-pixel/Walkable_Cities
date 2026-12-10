"""AI servisinin dedektör adaptörünü kullanarak ONNX modelini doğrular.

Bu araç, üretimde çalışan *aynı* ön/son işleme kodunu (`app.services.detector`)
kullanır; böylece export edilen ONNX'in servis sözleşmesine uyduğu kanıtlanır.

    python -m tools.verify_onnx_contract \
        --model ../services/ai-service/models/detector.onnx \
        --classes ../services/ai-service/models/classes.json \
        --images data/samples \
        --output runs/verify
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def _service_root() -> Path:
    return Path(__file__).resolve().parents[2] / "services" / "ai-service"


def _load_service(service_root: Path):
    if str(service_root) not in sys.path:
        sys.path.insert(0, str(service_root))
    from app.core.config import Settings  # noqa: PLC0415
    from app.services.detector import OnnxDetector  # noqa: PLC0415
    from app.services.onnx_models import LoadedModel, ModelRegistry  # noqa: PLC0415

    return Settings, OnnxDetector, LoadedModel, ModelRegistry


def verify(
    *,
    model: str | Path,
    classes: str | Path,
    images: list[Path],
    output: str | Path,
    confidence: float = 0.25,
    input_size: int = 640,
) -> dict:
    model_path = Path(model).resolve()
    classes_path = Path(classes).resolve()
    class_names = json.loads(classes_path.read_text(encoding="utf-8"))
    output_path = Path(output).resolve()
    output_path.mkdir(parents=True, exist_ok=True)

    Settings, OnnxDetector, LoadedModel, ModelRegistry = _load_service(_service_root())
    settings = Settings(
        model_dir=str(model_path.parent),
        detector_model_file=model_path.name,
        detector_input_size=input_size,
        detector_confidence_threshold=confidence,
        warmup_on_startup=False,
    )

    registry = ModelRegistry(settings)
    registry.load()
    if registry.detector is None:
        raise SystemExit(
            "Model yüklenemedi: " + json.dumps(registry.describe(), ensure_ascii=False)
        )

    detector = OnnxDetector(registry.detector, settings, class_names)
    report: dict = {
        "model": str(model_path),
        "classes": class_names,
        "backend": registry.backend,
        "modelVersion": registry.model_version,
        "images": [],
    }
    total_detections = 0

    for image_path in images:
        with Image.open(image_path) as handle:
            rgb = np.asarray(handle.convert("RGB"))

        detections = detector.detect(rgb)
        total_detections += len(detections)

        preview = Image.fromarray(rgb)
        draw = ImageDraw.Draw(preview)
        for detection in detections:
            draw.rectangle(detection.xyxy, outline=(245, 179, 1), width=4)
            draw.text(
                (detection.x1 + 6, max(0.0, detection.y1 - 14)),
                f"{detection.label} {detection.confidence:.2f}",
                fill=(11, 18, 32),
            )
        target = output_path / f"{image_path.stem}-pred.jpg"
        preview.save(target, quality=88)

        report["images"].append(
            {
                "image": str(image_path),
                "preview": str(target),
                "size": [int(rgb.shape[1]), int(rgb.shape[0])],
                "detections": [
                    {
                        "label": detection.label,
                        "confidence": round(detection.confidence, 4),
                        "box": [round(value, 1) for value in detection.xyxy],
                    }
                    for detection in detections
                ],
            }
        )

    report["totalDetections"] = total_detections
    report["imagesWithDetections"] = sum(1 for item in report["images"] if item["detections"])
    report_path = output_path / "verify-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    report["report"] = str(report_path)
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ONNX dedektör sözleşme doğrulaması")
    parser.add_argument("--model", required=True)
    parser.add_argument("--classes", required=True)
    parser.add_argument("--images", required=True, help="Görsel dosyası veya dizin")
    parser.add_argument("--output", default="runs/verify")
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args(argv)

    source = Path(args.images)
    if source.is_dir():
        images = sorted(
            item
            for item in source.rglob("*")
            if item.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        )
    else:
        images = [source]

    if not images:
        raise SystemExit(f"Görsel bulunamadı: {source}")

    report = verify(
        model=args.model,
        classes=args.classes,
        images=images,
        output=args.output,
        confidence=args.confidence,
        input_size=args.imgsz,
    )

    print(
        json.dumps(
            {
                "backend": report["backend"],
                "modelVersion": report["modelVersion"],
                "images": len(report["images"]),
                "imagesWithDetections": report["imagesWithDetections"],
                "totalDetections": report["totalDetections"],
                "report": report["report"],
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
