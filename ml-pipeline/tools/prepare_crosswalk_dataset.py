"""CDSet-3434 yaya geçidi (zebra) veri setini YOLO tek sınıflı formata hazırlar.

Kaynak: `zzd0225/crosswalk-detection-dataset` (CDSet-3434, HF dataset, Apache-2.0)
  - `dataset_YOLO_format_3434`: 3.080 train / 354 test görsel, sınıflar
    `0 crosswalk`, `1 guide_arrows`. Yalnızca `crosswalk` kutuları alınır;
    yalnızca ok içeren görseller boş etiketle (negatif örnek) korunur.
  - `binary_testset_1770`: yaya geçidi olan/olmayan ikili test listesi
    (saha yanlış alarm ölçümü için ayrıca değerlendirilir).

Çıktı: `data/processed/crosswalk/{images,labels}/{train,val,test}` + `data.yaml`

Kullanım:
    python tools/prepare_crosswalk_dataset.py
"""

from __future__ import annotations

import argparse
import random
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "external" / "cdset"
PROCESSED = ROOT / "data" / "processed" / "crosswalk"
CROSSWALK_CLASS = 0


def ensure_extracted(force: bool = False) -> Path:
    base = RAW / "extracted" / "CDSet" / "dataset_YOLO_format_3434"
    if base.exists() and not force:
        return base
    archive = RAW / "CDSet.zip"
    if not archive.exists():
        from huggingface_hub import hf_hub_download  # noqa: PLC0415

        archive = Path(
            hf_hub_download(
                "zzd0225/crosswalk-detection-dataset",
                "CDSet.zip",
                repo_type="dataset",
                local_dir=str(RAW),
            )
        )
    with zipfile.ZipFile(archive) as zf:
        zf.extractall(RAW / "extracted")
    return base


def crosswalk_lines(label_path: Path) -> list[str]:
    lines: list[str] = []
    if not label_path.exists():
        return lines
    for raw in label_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        parts = raw.split()
        if len(parts) != 5:
            continue
        try:
            cls = int(float(parts[0]))
        except ValueError:
            continue
        if cls != CROSSWALK_CLASS:
            continue
        lines.append(" ".join(["0", *parts[1:]]))
    return lines


def build(source: Path, output: Path, val_ratio: float = 0.10, seed: int = 42) -> dict[str, int]:
    if output.exists():
        shutil.rmtree(output)
    for split in ("train", "val", "test"):
        (output / "images" / split).mkdir(parents=True, exist_ok=True)
        (output / "labels" / split).mkdir(parents=True, exist_ok=True)

    counts: dict[str, int] = {}
    for split, source_split in (("test", "test"), ("train", "train")):
        images = sorted((source / "images" / source_split).glob("*.*"))
        labelled: list[tuple[Path, list[str]]] = []
        for image in images:
            label = source / "labels" / source_split / f"{image.stem}.txt"
            labelled.append((image, crosswalk_lines(label)))

        if split == "train":
            random.Random(seed).shuffle(labelled)
            cut = int(len(labelled) * val_ratio)
            targets = [("val", labelled[:cut]), ("train", labelled[cut:])]
        else:
            targets = [("test", labelled)]

        for target, rows in targets:
            boxes = 0
            for image, lines in rows:
                shutil.copy2(image, output / "images" / target / image.name)
                (output / "labels" / target / f"{image.stem}.txt").write_text(
                    "\n".join(lines) + ("\n" if lines else ""), encoding="utf-8"
                )
                boxes += len(lines)
            counts[target] = len(rows)
            counts[f"{target}_boxes"] = boxes

    (output / "data.yaml").write_text(
        "\n".join(
            [
                f"path: {output.as_posix()}",
                "train: images/train",
                "val: images/val",
                "test: images/test",
                "names:",
                "  0: crosswalk",
                "nc: 1",
                "",
            ]
        ),
        encoding="utf-8",
    )
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force-extract", action="store_true")
    parser.add_argument("--val-ratio", type=float, default=0.10)
    args = parser.parse_args(argv)

    source = ensure_extracted(force=args.force_extract)
    counts = build(source, PROCESSED, val_ratio=args.val_ratio)
    print("yaya geçidi veri seti:", counts)
    print("data.yaml:", PROCESSED / "data.yaml")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
