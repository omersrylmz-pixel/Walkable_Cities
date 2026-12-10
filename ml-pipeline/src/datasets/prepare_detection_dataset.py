"""Ham YOLO veri setini proje sınıf şemasına eşler.

Girdi: `data.yaml` içeren herhangi bir YOLO veri seti (Roboflow/Kaggle export).
Çıktı: `data/processed/<name>/{images,labels}/{train,val,test}` + `data.yaml`.

Eşleme kuralları sırayla uygulanır:
1. `--override "ham_sınıf=hedef_index"` (veya `ham_sınıf=drop`)
2. `--mapping` JSON dosyası (`{"ham_sınıf": 0, "diğer": null}`)
3. Yerleşik anahtar kelime tablosu (araba → `vehicle_on_walkway`, vb.)

Kullanım:

    python -m src.datasets.prepare_detection_dataset \
        --source data/raw/illegal-parking-detection/merged_ready \
        --output data/processed/sidewalk_parking \
        --copy-images
"""

from __future__ import annotations

import argparse
import json
import shutil
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

import yaml

#: Proje sınıf şeması (bkz. configs/label_map.yaml).
PROJECT_CLASSES = [
    "vehicle_on_walkway",
    "vehicle_on_crosswalk",
    "street_furniture",
    "construction_material",
    "container_obstacle",
    "surface_defect",
]

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}

#: Anahtar kelime -> proje sınıf indeksi. İlk eşleşen kural kazanır.
DEFAULT_KEYWORDS: list[tuple[tuple[str, ...], int | None]] = [
    (("crosswalk", "zebra", "yaya gecidi", "yaya geçidi"), 1),
    (("illegal park", "illegal_park", "wrong park", "no park", "parking violation"), 0),
    (("sidewalk", "walkway", "pavement", "footpath", "kaldirim", "kaldırım"), 0),
    (("car", "vehicle", "automobile", "truck", "bus", "van", "suv", "taxi", "arac", "araç"), 0),
    (("motorcycle", "motorbike", "scooter", "moped", "motorsiklet"), 0),
    (("traffic sign", "sign", "bench", "trash", "bin", "furniture", "table", "chair", "stall"), 2),
    (("construction", "debris", "sand", "material", "rubble"), 3),
    (("container", "dumpster", "skip"), 4),
    (("pothole", "crack", "defect", "surface", "hole"), 5),
]


@dataclass
class Stats:
    images: int = 0
    labels: int = 0
    boxes: int = 0
    dropped_boxes: int = 0
    empty_labels: int = 0
    missing_labels: int = 0
    per_class: Counter = field(default_factory=Counter)
    per_split: Counter = field(default_factory=Counter)
    class_sources: dict[str, str] = field(default_factory=dict)
    class_names: list[str] = field(default_factory=lambda: list(PROJECT_CLASSES))

    def as_dict(self) -> dict[str, Any]:
        return {
            "images": self.images,
            "labels": self.labels,
            "boxes": self.boxes,
            "droppedBoxes": self.dropped_boxes,
            "emptyLabels": self.empty_labels,
            "missingLabels": self.missing_labels,
            "perClass": {
                self.class_names[index]
                if isinstance(index, int) and 0 <= index < len(self.class_names)
                else str(index): count
                for index, count in sorted(self.per_class.items(), key=lambda item: str(item[0]))
            },
            "perSplit": dict(self.per_split),
            "classSources": self.class_sources,
        }


def load_data_yaml(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        payload = yaml.safe_load(handle) or {}
    if not isinstance(payload, dict):
        raise ValueError(f"Geçersiz data.yaml: {path}")
    return payload


def resolve_class_names(payload: dict[str, Any]) -> list[str]:
    names = payload.get("names")
    if isinstance(names, dict):
        return [str(names[key]) for key in sorted(names, key=lambda item: int(item))]
    if isinstance(names, list):
        return [str(item) for item in names]
    raise ValueError("data.yaml içinde `names` alanı bulunamadı")


def build_mapping(
    class_names: Iterable[str],
    *,
    overrides: dict[str, str] | None = None,
    mapping_file: Path | None = None,
) -> dict[int, int | None]:
    """Ham sınıf indekslerini proje sınıf indekslerine eşler."""
    explicit: dict[str, int | None] = {}
    if mapping_file:
        raw = json.loads(mapping_file.read_text(encoding="utf-8"))
        explicit.update({str(key): value for key, value in raw.items()})
    for key, value in (overrides or {}).items():
        explicit[key] = None if str(value).lower() == "drop" else int(value)

    def normalize(value: str) -> str:
        cleaned = value.strip().lower().replace("_", " ").replace("-", " ")
        return " ".join(cleaned.split())

    result: dict[int, int | None] = {}
    for index, name in enumerate(class_names):
        normalized = normalize(name)
        target: int | None = None

        for key, value in explicit.items():
            if normalize(key) == normalized:
                target = value
                break
        else:
            for keywords, class_index in DEFAULT_KEYWORDS:
                if any(keyword in normalized for keyword in keywords):
                    target = class_index
                    break

        result[index] = target

    return result


def _split_entries(payload: dict[str, Any], root: Path) -> list[tuple[str, Path]]:
    entries: list[tuple[str, Path]] = []
    for split in ("train", "val", "test"):
        value = payload.get(split)
        if not value:
            continue
        candidates = value if isinstance(value, list) else [value]
        for candidate in candidates:
            path = Path(candidate)
            if not path.is_absolute():
                path = (root / path).resolve()
            entries.append((split, path))
    return entries


def _iter_images(path: Path) -> list[Path]:
    if path.is_file():
        return [path] if path.suffix.lower() in IMAGE_SUFFIXES else []
    if not path.is_dir():
        return []
    return sorted(
        item for item in path.rglob("*") if item.is_file() and item.suffix.lower() in IMAGE_SUFFIXES
    )


def _label_path_for(image: Path, images_root: Path, labels_root: Path) -> Path:
    relative = image.relative_to(images_root)
    return labels_root / relative.with_suffix(".txt")


def prepare(
    *,
    source: str | Path,
    output: str | Path,
    overrides: dict[str, str] | None = None,
    mapping_file: str | Path | None = None,
    classes: list[str] | None = None,
    copy_images: bool = True,
    dry_run: bool = False,
) -> dict[str, Any]:
    source_path = Path(source).resolve()
    data_yaml = source_path / "data.yaml" if source_path.is_dir() else source_path
    if not data_yaml.is_file():
        raise FileNotFoundError(f"data.yaml bulunamadı: {data_yaml}")

    output_classes = list(classes) if classes else list(PROJECT_CLASSES)
    unknown = [name for name in output_classes if name not in PROJECT_CLASSES]
    if unknown:
        raise ValueError(f"Bilinmeyen sınıf adları: {unknown}")
    #: Proje indeksi -> çıktı indeksi (yalnızca istenen sınıflar).
    compact = {PROJECT_CLASSES.index(name): index for index, name in enumerate(output_classes)}

    payload = load_data_yaml(data_yaml)
    root = data_yaml.parent
    class_names = resolve_class_names(payload)
    raw_mapping = build_mapping(
        class_names,
        overrides=overrides,
        mapping_file=Path(mapping_file) if mapping_file else None,
    )
    mapping: dict[int, int | None] = {
        source_index: (compact.get(target) if target is not None else None)
        for source_index, target in raw_mapping.items()
    }

    stats = Stats(class_names=output_classes)
    for source_index, name in enumerate(class_names):
        target_index = mapping.get(source_index)
        stats.class_sources[name] = (
            output_classes[target_index] if target_index is not None else "drop"
        )

    output_path = Path(output).resolve()
    splits = _split_entries(payload, root)
    if not splits:
        raise ValueError("data.yaml içinde train/val/test yolları yok")

    for split, images_path in splits:
        if not images_path.exists():
            print(f"[uyarı] {split} yolu yok: {images_path}")
            continue

        images_dir = images_path if images_path.is_dir() else images_path.parent
        labels_dir = Path(str(images_dir).replace("images", "labels", 1))

        for image in _iter_images(images_path):
            stats.images += 1
            stats.per_split[split] += 1

            label_path = _label_path_for(image, images_dir, labels_dir)
            target_image = output_path / "images" / split / image.name
            target_label = output_path / "labels" / split / f"{image.stem}.txt"

            lines_out: list[str] = []
            if label_path.is_file():
                stats.labels += 1
                for line in label_path.read_text(encoding="utf-8", errors="ignore").splitlines():
                    parts = line.split()
                    if len(parts) < 5:
                        continue
                    try:
                        source_index = int(float(parts[0]))
                        coords = [float(value) for value in parts[1:5]]
                    except ValueError:
                        continue

                    target_index = mapping.get(source_index)
                    if target_index is None:
                        stats.dropped_boxes += 1
                        continue

                    content = " ".join(f"{value:.6f}" for value in coords)
                    lines_out.append(f"{target_index} {content}")
                    stats.boxes += 1
                    stats.per_class[target_index] += 1
            else:
                stats.missing_labels += 1

            if not lines_out:
                stats.empty_labels += 1

            if dry_run:
                continue

            target_image.parent.mkdir(parents=True, exist_ok=True)
            target_label.parent.mkdir(parents=True, exist_ok=True)
            if copy_images:
                if not target_image.exists():
                    shutil.copy2(image, target_image)
            target_label.write_text("\n".join(lines_out) + ("\n" if lines_out else ""), encoding="utf-8")

    if not dry_run:
        _write_data_yaml(output_path, source_name=data_yaml.stem, class_names=output_classes)

    return {
        "source": str(data_yaml),
        "output": str(output_path),
        "sourceClasses": class_names,
        "classes": output_classes,
        "mapping": {
            name: (output_classes[index] if index is not None else "drop")
            for name, index in (
                (class_names[source_index], mapping.get(source_index))
                for source_index in range(len(class_names))
            )
        },
        "stats": stats.as_dict(),
        "dryRun": dry_run,
    }


def _write_data_yaml(output_path: Path, *, source_name: str, class_names: list[str]) -> None:
    available = [
        split
        for split in ("train", "val", "test")
        if (output_path / "images" / split).is_dir()
    ]
    if "val" not in available and "test" in available:
        available.append("val")

    payload: dict[str, Any] = {
        "path": str(output_path).replace("\\", "/"),
        "train": "images/train",
        "val": "images/val" if "val" in available else "images/train",
    }
    if "test" in available:
        payload["test"] = "images/test"
    payload["names"] = {index: name for index, name in enumerate(class_names)}
    payload["nc"] = len(class_names)
    payload["source"] = source_name

    (output_path / "data.yaml").write_text(
        yaml.safe_dump(payload, sort_keys=False, allow_unicode=True),
        encoding="utf-8",
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="YOLO veri setini proje şemasına eşle")
    parser.add_argument("--source", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--mapping", default=None, help="JSON eşleme dosyası")
    parser.add_argument(
        "--override",
        action="append",
        default=[],
        metavar="SINIF=INDEX",
        help="Ham sınıf adı = proje indeksi (veya 'drop')",
    )
    parser.add_argument("--no-copy", action="store_true", help="Görselleri kopyalama, sembolik bırak")
    parser.add_argument(
        "--classes",
        default="vehicle_on_walkway",
        help="Çıktı sınıf listesi (virgülle). Yalnızca etiketlenen sınıflar önerilir.",
    )
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    overrides: dict[str, str] = {}
    for item in args.override:
        key, _, value = item.partition("=")
        if not key or not value:
            raise SystemExit(f"Geçersiz --override: {item}")
        overrides[key.strip()] = value.strip()

    report = prepare(
        source=args.source,
        output=args.output,
        overrides=overrides,
        mapping_file=args.mapping,
        classes=[name.strip() for name in args.classes.split(",") if name.strip()],
        copy_images=not args.no_copy,
        dry_run=args.dry_run,
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
