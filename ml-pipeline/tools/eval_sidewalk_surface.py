"""Project Sidewalk yüzey sorunu kırpmalarında `surface_defect` ölçümü.

Pozitifler (`correct/`): insan doğrulamasıyla yüzey sorunu onaylanmış, etiket
noktası merkezli kırpmalar. Negatifler (`incorrect/`): aynı dağılımdan yüzey
sorunu olmadığı doğrulanmış kırpmalar (temiz parke/kaldırım zor negatifleri).

Ölçülenler (conf eşiğinde):
- pozitif `surface_defect` recall : yüzey sorunu içeren kırpmada doğru sınıf kutusu
- pozitif herhangi tespit oranı   : yüzey sorunu varken en az bir kutu
- negatif `surface_defect` FP     : temiz yüzeyde yanlış yüzey bozulması kutusu
- negatif herhangi tespit oranı   : temiz yüzeyde herhangi bir yanlış kutu

Kullanım:
    python tools/eval_sidewalk_surface.py \
        --weights runs/detect/yaya-multiclass-v4/weights/best.pt \
        --split test --conf 0.25 --out runs/eval/sidewalk_surface_v4_test.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "raw" / "external" / "ps_surface"


def collect(split: str, kind: str, limit: int | None) -> list[Path]:
    files = sorted((DATA / split / kind).glob("*.webp"))
    if kind == "correct":
        square = []
        for path in files:
            with Image.open(path) as image:
                if image.width == image.height:
                    square.append(path)
        files = square
    if limit and len(files) > limit:
        step = len(files) / limit
        files = [files[int(index * step)] for index in range(limit)]
    return files


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--weights", required=True)
    parser.add_argument("--split", default="test", choices=["train", "val", "test"])
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args(argv)

    from ultralytics import YOLO

    model = YOLO(args.weights)
    names = {index: str(name) for index, name in model.names.items()}

    summary: dict[str, object] = {
        "weights": str(args.weights),
        "split": args.split,
        "conf": args.conf,
        "imgsz": args.imgsz,
    }
    for kind in ("correct", "incorrect"):
        files = collect(args.split, kind, args.limit)
        any_hits = 0
        surface_hits = 0
        other_hits = 0
        confidences: list[float] = []
        for path in files:
            result = model.predict(
                str(path),
                conf=args.conf,
                imgsz=args.imgsz,
                verbose=False,
                device=0,
            )[0]
            labels = [names[int(cls)] for cls in result.boxes.cls.tolist()]
            scores = result.boxes.conf.tolist()
            if labels:
                any_hits += 1
            if "surface_defect" in labels:
                surface_hits += 1
                index = labels.index("surface_defect")
                confidences.append(float(scores[index]))
            if any(label != "surface_defect" for label in labels):
                other_hits += 1
        total = len(files)
        prefix = "pos" if kind == "correct" else "neg"
        summary[f"{prefix}_total"] = total
        summary[f"{prefix}_any_detection_rate"] = round(any_hits / total, 4) if total else 0.0
        summary[f"{prefix}_surface_rate"] = round(surface_hits / total, 4) if total else 0.0
        summary[f"{prefix}_other_class_rate"] = round(other_hits / total, 4) if total else 0.0
        if confidences:
            ordered = sorted(confidences)
            summary[f"{prefix}_surface_median_conf"] = round(
                ordered[len(ordered) // 2], 4
            )
        print(
            f"{kind:9s} n={total:4d}  surface={summary[f'{prefix}_surface_rate']:.3f}  "
            f"any={summary[f'{prefix}_any_detection_rate']:.3f}  "
            f"other={summary[f'{prefix}_other_class_rate']:.3f}",
            flush=True,
        )

    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
