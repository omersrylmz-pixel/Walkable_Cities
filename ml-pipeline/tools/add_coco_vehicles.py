"""COCO mobilya görsellerindeki araçlara gerçek anotasyon kutuları ekler.

Motivasyon
----------
Çok sınıflı veri setinde `street_furniture` sınıfı COCO 2017'den geliyor. Bu
görsellerde sıkça araba bulunuyor ancak yalnızca mobilya etiketlendiği için
model, sokak/kafe sahnesindeki aracı "arka plan" kabul etmeyi öğreniyordu.
Sonuç: gerçek dünya fotoğraflarında araç tespiti ciddi biçimde düşüyordu.

Bu araç, seçilen COCO görsellerindeki araç anotasyonlarını (car, truck, bus,
motorcycle, bicycle) `vehicle_on_walkway` (class 0) olarak mevcut etiket
dosyalarına ekler. Etiket dosyası yeniden yazılır; tekrar çalıştırılabilir.

Kullanım:
    python tools/add_coco_vehicles.py \
        --data data/processed/yaya_multiclass \
        --annotations data/raw/coco/annotations/instances_train2017.json \
        --split train
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

VEHICLE_NAMES = {"car", "truck", "bus", "motorcycle", "bicycle"}
MIN_BOX = 2.0


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default="data/processed/yaya_multiclass")
    parser.add_argument("--annotations", required=True)
    parser.add_argument("--split", default="train")
    args = parser.parse_args(argv)

    data = Path(args.data)
    images_dir = data / "images" / args.split
    labels_dir = data / "labels" / args.split
    if not images_dir.is_dir():
        print(f"görsel dizini yok: {images_dir}")
        return 1

    annotations = json.loads(Path(args.annotations).read_text(encoding="utf-8"))
    categories = {c["id"]: c["name"] for c in annotations["categories"]}
    vehicle_ids = {cid for cid, name in categories.items() if name in VEHICLE_NAMES}

    image_by_name = {img["file_name"]: img for img in annotations["images"]}
    vehicle_boxes: dict[int, list[tuple[float, float, float, float, str]]] = {}
    for ann in annotations["annotations"]:
        if ann["category_id"] not in vehicle_ids or ann.get("iscrowd"):
            continue
        x, y, w, h = ann["bbox"]
        if w < MIN_BOX or h < MIN_BOX:
            continue
        vehicle_boxes.setdefault(ann["image_id"], []).append((x, y, w, h, categories[ann["category_id"]]))

    images_by_id = {img["id"]: img for img in annotations["images"]}

    processed = 0
    added_images = 0
    added_boxes = 0
    class_counts: Counter[str] = Counter()

    for image_path in sorted(images_dir.glob("coco_*.jpg")):
        # coco_000000012345.jpg -> COCO dosya adı
        coco_name = image_path.stem[len("coco_"):] + ".jpg"
        image = image_by_name.get(coco_name)
        if image is None:
            continue
        processed += 1
        label_path = labels_dir / f"{image_path.stem}.txt"
        existing = []
        if label_path.exists():
            for line in label_path.read_text(encoding="utf-8").splitlines():
                parts = line.split()
                if not parts:
                    continue
                if parts[0] != "0":  # araç satırlarını temizle, mobilya kalsın
                    existing.append(line)

        width, height = image["width"], image["height"]
        if width <= 0 or height <= 0:
            continue

        boxes = vehicle_boxes.get(image["id"], [])
        new_lines = []
        for x, y, bw, bh, name in boxes:
            cx = (x + bw / 2) / width
            cy = (y + bh / 2) / height
            nw = bw / width
            nh = bh / height
            if not (0 <= cx <= 1 and 0 <= cy <= 1):
                continue
            new_lines.append(f"0 {cx:.6f} {cy:.6f} {nw:.6f} {nh:.6f}")
            class_counts[name] += 1

        if not new_lines and not existing:
            # etiketsiz görsel: YOLO için negatif örnek olarak boş dosya bırak
            label_path.write_text("", encoding="utf-8")
            continue

        label_path.write_text("\n".join(existing + new_lines) + "\n", encoding="utf-8")
        if new_lines:
            added_images += 1
            added_boxes += len(new_lines)

    print(f"işlenen COCO görseli: {processed}")
    print(f"araç kutusu eklenen görsel: {added_images}")
    print(f"eklenen araç kutusu: {added_boxes}")
    print(f"araç türleri: {dict(class_counts)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
