"""Eğitim bittikten sonra metrikleri yazar ve ONNX'e aktarır.

Kullanım:
    python tools/finalize_run.py --run runs/detect/yaya-multiclass-v2 \
        --onnx ../services/ai-service/models/detector.onnx
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
from ultralytics import YOLO


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run", required=True)
    parser.add_argument("--data", default="data/processed/yaya_multiclass/data.yaml")
    parser.add_argument("--onnx", required=True)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", default="0")
    parser.add_argument(
        "--static",
        action="store_true",
        help="Statik [1,3,imgsz,imgsz] ONNX export et (yaya geçidi segmenter modeli için).",
    )
    args = parser.parse_args(argv)

    run_dir = Path(args.run)
    best = run_dir / "weights" / "best.pt"
    if not best.is_file():
        print(f"ağırlık yok: {best}")
        return 1

    model = YOLO(str(best))
    res = model.val(data=args.data, imgsz=args.imgsz, device=args.device, workers=4, verbose=False)
    box = res.box
    names = res.names
    per_class_map50 = {
        str(names[i]): round(float(v), 4) for i, v in enumerate(box.ap50)
    } if hasattr(box, "ap50") else {}
    payload = {
        "weights": str(best),
        "validation": {
            "mAP50": round(float(box.map50), 4),
            "mAP50_95": round(float(box.map), 4),
            "precision": round(float(box.mp), 4),
            "recall": round(float(box.mr), 4),
            "per_class_mAP50": per_class_map50,
            "per_class_mAP50_95": {
                str(names[i]): round(float(v), 4) for i, v in enumerate(box.maps)
            },
            "per_class_precision": {
                str(names[i]): round(float(v), 4) for i, v in enumerate(box.p)
            },
            "per_class_recall": {
                str(names[i]): round(float(v), 4) for i, v in enumerate(box.r)
            },
        },
        "classes": [str(names[i]) for i in range(len(names))],
    }
    seg = getattr(res, "seg", None)
    if seg is not None and hasattr(seg, "map50"):
        payload["validation"].update(
            {
                "seg_mAP50": round(float(seg.map50), 4),
                "seg_mAP50_95": round(float(seg.map), 4),
                "seg_precision": round(float(seg.mp), 4),
                "seg_recall": round(float(seg.mr), 4),
            }
        )
    (run_dir / "metrics.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (run_dir / "classes.json").write_text(
        json.dumps(payload["classes"], ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(payload, ensure_ascii=False, indent=2))

    target = Path(args.onnx)
    YOLO(str(best)).export(
        format="onnx",
        imgsz=args.imgsz,
        opset=17,
        dynamic=not args.static,
        simplify=False,
    )
    produced = best.with_suffix(".onnx")
    if produced.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(produced.read_bytes())
    print("onnx:", target, target.stat().st_size if target.exists() else "yok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
