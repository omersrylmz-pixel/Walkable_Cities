"""YOLO nesne tespiti eğitimi (kaldırım işgali / yaya alanı ihlalleri).

Bu script Ultralytics YOLO modellerini proje sınıf şemasıyla eğitir, en iyi
ağırlığı saklar ve doğrulama metriklerini JSON raporu olarak yazar.

Örnek:

    python -m src.train.train_detector \
        --data data/processed/sidewalk_parking/data.yaml \
        --model yolo11s.pt \
        --epochs 80 --imgsz 640 --batch 16 --device 0 \
        --name sidewalk-parking-v1

Çıktı: `runs/detect/<name>/weights/best.pt` + `metrics.json`
"""

from __future__ import annotations

import argparse
import json
import platform
import sys
import time
from pathlib import Path
from typing import Any


def _require_ultralytics():
    try:
        from ultralytics import YOLO  # noqa: PLC0415 - isteğe bağlı ağır bağımlılık
    except ImportError as exc:  # pragma: no cover - ortam kontrolü
        raise RuntimeError(
            "ultralytics kurulu değil. Önce `pip install -r requirements-train.txt` çalıştırın."
        ) from exc
    return YOLO


def _device_summary() -> dict[str, Any]:
    summary: dict[str, Any] = {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
    }
    try:
        import torch  # noqa: PLC0415

        summary["torch"] = torch.__version__
        summary["cuda_available"] = bool(torch.cuda.is_available())
        if torch.cuda.is_available():
            summary["gpu"] = torch.cuda.get_device_name(0)
            summary["gpu_memory_gb"] = round(
                torch.cuda.get_device_properties(0).total_memory / 1024**3, 2
            )
            summary["cuda"] = torch.version.cuda
    except ImportError:  # pragma: no cover
        summary["torch"] = None
    return summary


def train(
    *,
    data: str | Path,
    model: str = "yolo11s.pt",
    epochs: int = 80,
    imgsz: int = 640,
    batch: int = 16,
    device: str = "0",
    project: str | Path = "runs/detect",
    name: str = "sidewalk-parking-v1",
    workers: int = 4,
    patience: int = 20,
    seed: int = 42,
    resume: bool = False,
) -> dict[str, Any]:
    """Modeli eğitir, doğrular ve raporu döndürür."""
    YOLO = _require_ultralytics()

    data_path = Path(data).resolve()
    if not data_path.is_file():
        raise FileNotFoundError(f"data.yaml bulunamadı: {data_path}")

    yolo = YOLO(model)
    started = time.time()
    # Ultralytics, `project` yolunu kendi `runs_dir` ayarına göre çözer ve
    # göreli yollarda `runs/runs/detect` gibi iç içe dizinler üretir. Mutlak
    # yola çevirerek çıktı konumunu belirginleştiriyoruz.
    project_path = Path(project)
    if not project_path.is_absolute():
        project_path = (Path.cwd() / project_path).resolve()

    yolo.train(
        data=str(data_path),
        epochs=epochs,
        imgsz=imgsz,
        batch=batch,
        device=device,
        project=str(project_path),
        name=name,
        workers=workers,
        patience=patience,
        seed=seed,
        resume=resume,
        pretrained=True,
        optimizer="auto",
        cos_lr=True,
        close_mosaic=10,
        amp=True,
        plots=True,
        val=True,
        exist_ok=True,
        verbose=True,
    )

    train_seconds = round(time.time() - started, 1)
    run_dir = Path(yolo.trainer.save_dir)
    best = run_dir / "weights" / "best.pt"

    metrics: dict[str, Any] = {
        "run_dir": str(run_dir),
        "best_weights": str(best),
        "train_seconds": train_seconds,
        "epochs": epochs,
        "imgsz": imgsz,
        "batch": batch,
        "model": model,
        "data": str(data_path),
        "environment": _device_summary(),
    }

    if best.is_file():
        trained = YOLO(str(best))
        results = trained.val(data=str(data_path), imgsz=imgsz, device=device, workers=workers)
        metrics["validation"] = _flatten_metrics(results)
        metrics["best_weights_mb"] = round(best.stat().st_size / 1024**2, 2)

        names = getattr(trained, "names", None) or {}
        class_names = [str(names[key]) for key in sorted(names, key=lambda item: int(item))]
        if class_names:
            classes_path = run_dir / "classes.json"
            classes_path.write_text(
                json.dumps(class_names, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            metrics["classes"] = class_names
            metrics["classes_file"] = str(classes_path)

    report_path = run_dir / "metrics.json"
    report_path.write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    metrics["report"] = str(report_path)
    return metrics


def _flatten_metrics(results: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {}

    box = getattr(results, "box", None)
    if box is not None:
        payload["mAP50"] = round(float(getattr(box, "map50", 0.0)), 4)
        payload["mAP50_95"] = round(float(getattr(box, "map", 0.0)), 4)
        payload["precision"] = round(float(getattr(box, "mp", 0.0)), 4)
        payload["recall"] = round(float(getattr(box, "mr", 0.0)), 4)

        maps = getattr(box, "maps", None)
        names = getattr(results, "names", {}) or {}
        if maps is not None:
            payload["per_class_mAP50_95"] = {
                str(names.get(index, index)): round(float(value), 4)
                for index, value in enumerate(list(maps))
            }

    speed = getattr(results, "speed", None)
    if isinstance(speed, dict):
        payload["speed_ms_per_image"] = {
            key: round(float(value), 2) for key, value in speed.items()
        }

    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="YOLO tespit modeli eğitimi")
    parser.add_argument("--data", required=True, help="YOLO data.yaml yolu")
    parser.add_argument("--model", default="yolo11s.pt", help="Başlangıç ağırlığı")
    parser.add_argument("--epochs", type=int, default=80)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--device", default="0", help="'0', '0,1' veya 'cpu'")
    parser.add_argument("--project", default="runs/detect")
    parser.add_argument("--name", default="sidewalk-parking-v1")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--patience", type=int, default=20)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args(argv)

    metrics = train(
        data=args.data,
        model=args.model,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        project=args.project,
        name=args.name,
        workers=args.workers,
        patience=args.patience,
        seed=args.seed,
        resume=args.resume,
    )

    print(json.dumps(metrics, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
