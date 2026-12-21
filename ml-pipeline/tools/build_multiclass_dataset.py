"""Çok sınıflı yaya-alanı veri setini gerçek açık kaynaklardan kurar.

Sınıflar:
  0 vehicle_on_walkway    -> Kaggle illegal-parking-detection (mevcut)
  1 street_furniture      -> COCO 2017 (chair, dining table, bench, potted plant,
                             traffic light, fire hydrant, stop sign, parking meter)
  2 construction_material -> Traffic_Cone (VOC XML) — inşaat/geçici engel
  3 surface_defect        -> Genova Road Damage (COCO) + Roboflow çukur +
                             keremberke/pothole-segmentation (COCO) +
                             RDD2022 United_States (VOC XML) — çatlak/çukur +
                             Project Sidewalk doğrulanmış yüzey sorunu kırpmaları
                             (bozuk parke/kaldırım, merkez kutulu zayıf etiket;
                             doğrulanmış negatifler arka plan)

Kullanım:
    python tools/build_multiclass_dataset.py --limit-coco 6000
    # Yalnızca yeni yüzey kaynaklarını mevcut sete eklemek için:
    python tools/build_multiclass_dataset.py --keep-existing --skip-coco \
        --skip-road --skip-pothole --skip-cone

Çıktı:
    data/processed/yaya_multiclass/{images,labels}/{train,val,test} + data.yaml

İndirmeler `data/raw/external/` altında önbelleklenir; tekrar çalıştırma
indirilmiş dosyaları yeniden indirmez.
"""

from __future__ import annotations

import argparse
import json
import random
import shutil
import sys
import tarfile
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from huggingface_hub import hf_hub_download, snapshot_download

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "external"
PROCESSED = ROOT / "data" / "processed" / "yaya_multiclass"
BASE_DATASET = ROOT / "data" / "processed" / "sidewalk_parking"

CLASS_NAMES = ["vehicle_on_walkway", "street_furniture", "construction_material", "surface_defect"]

COCO_ANNOTATIONS = "http://images.cocodataset.org/annotations/annotations_trainval2017.zip"
COCO_VAL_IMAGES = "http://images.cocodataset.org/zips/val2017.zip"
COCO_TRAIN_IMAGE = "http://images.cocodataset.org/train2017/{name}"

COCO_FURNITURE = {
    "chair",
    "dining table",
    "bench",
    "potted plant",
    "traffic light",
    "fire hydrant",
    "stop sign",
    "parking meter",
}
OUTDOOR_WORDS = (
    "street",
    "sidewalk",
    "outdoor",
    "outside",
    "cafe",
    "café",
    "restaurant",
    "park",
    "terrace",
    "plaza",
    "pavement",
    "market",
    "bench",
)

# COCO mobilya görsellerinde araçlar bulunur ama etiketlenmez. Bunları
# `vehicle_on_walkway` (class 0) olarak eklemek, modelin sokak sahnesindeki
# aracı "arka plan" sanıp bastırmasını önler.
COCO_VEHICLES = {"car", "truck", "bus", "motorcycle", "bicycle"}

# Genova sınıf kodları -> yüzey bozulması (manhole/patch hariç)
ROAD_DAMAGE_CODES = {"D00", "D10", "D20", "D30", "D40"}


def log(message: str) -> None:
    print(message, flush=True)


def download(url: str, destination: Path) -> Path:
    if destination.exists() and destination.stat().st_size > 0:
        return destination
    destination.parent.mkdir(parents=True, exist_ok=True)
    tmp = destination.with_suffix(destination.suffix + ".part")
    log(f"indiriliyor: {url}")
    with urllib.request.urlopen(url, timeout=120) as response, tmp.open("wb") as handle:
        shutil.copyfileobj(response, handle, length=1024 * 1024)
    tmp.replace(destination)
    return destination


def ensure_coco(val_images: bool = True) -> Path:
    RAW.mkdir(parents=True, exist_ok=True)
    ann_zip = download(COCO_ANNOTATIONS, RAW / "coco" / "annotations_trainval2017.zip")
    ann_dir = RAW / "coco" / "annotations"
    if not (ann_dir / "instances_train2017.json").exists():
        log("COCO anotasyonları açılıyor…")
        with zipfile.ZipFile(ann_zip) as archive:
            archive.extractall(RAW / "coco")
    if val_images and not (RAW / "coco" / "val2017").exists():
        val_zip = download(COCO_VAL_IMAGES, RAW / "coco" / "val2017.zip")
        log("COCO val2017 görselleri açılıyor…")
        with zipfile.ZipFile(val_zip) as archive:
            archive.extractall(RAW / "coco")
    return ann_dir


def coco_boxes(annotations: dict, target_names: set[str], keep_image) -> dict[int, list[list[float]]]:
    categories = {c["id"]: c["name"] for c in annotations["categories"]}
    target_ids = {cid for cid, name in categories.items() if name in target_names}
    by_image: dict[int, list[list[float]]] = {}
    for ann in annotations["annotations"]:
        if ann["category_id"] not in target_ids or ann.get("iscrowd"):
            continue
        image = keep_image.get(ann["image_id"])
        if image is None:
            continue
        x, y, w, h = ann["bbox"]
        if w <= 2 or h <= 2:
            continue
        width, height = image["width"], image["height"]
        cx = (x + w / 2) / width
        cy = (y + h / 2) / height
        nw = w / width
        nh = h / height
        if not (0 <= cx <= 1 and 0 <= cy <= 1):
            continue
        by_image.setdefault(ann["image_id"], []).append([cx, cy, nw, nh])
    return by_image


def prepare_coco(limit_train: int) -> tuple[list[tuple[Path, list[list[float]]]], list[tuple[Path, list[list[float]]]]]:
    ann_dir = ensure_coco()
    log("COCO train anotasyonları okunuyor (büyük dosya)…")
    train = json.loads((ann_dir / "instances_train2017.json").read_text(encoding="utf-8"))
    val = json.loads((ann_dir / "instances_val2017.json").read_text(encoding="utf-8"))
    captions = json.loads((ann_dir / "captions_train2017.json").read_text(encoding="utf-8"))

    caption_by_image: dict[int, str] = {}
    for cap in captions["annotations"]:
        caption_by_image.setdefault(cap["image_id"], "")
        caption_by_image[cap["image_id"]] += " " + cap["caption"].lower()

    train_images = {img["id"]: img for img in train["images"]}
    train_boxes = coco_boxes(train, COCO_FURNITURE, train_images)
    train_vehicles = coco_boxes(train, COCO_VEHICLES, train_images)
    val_images = {img["id"]: img for img in val["images"]}
    val_boxes = coco_boxes(val, COCO_FURNITURE, val_images)
    val_vehicles = coco_boxes(val, COCO_VEHICLES, val_images)

    outdoor: list[int] = []
    other: list[int] = []
    for image_id in train_boxes:
        text = caption_by_image.get(image_id, "")
        if any(word in text for word in OUTDOOR_WORDS):
            outdoor.append(image_id)
        else:
            other.append(image_id)

    random.seed(42)
    random.shuffle(outdoor)
    random.shuffle(other)
    selected = outdoor[: max(0, limit_train)]
    if len(selected) < limit_train:
        selected += other[: limit_train - len(selected)]

    log(f"COCO train: {len(train_boxes)} mobilyalı görsel, {len(selected)} seçildi (dış mekân {len(outdoor)})")
    log(f"COCO val: {len(val_boxes)} mobilyalı görsel")

    train_dir = RAW / "coco" / "train2017_selected"
    train_dir.mkdir(parents=True, exist_ok=True)
    val_dir = RAW / "coco" / "val2017"

    def fetch(image_id: int) -> Path | None:
        image = train_images[image_id]
        destination = train_dir / image["file_name"]
        if destination.exists() and destination.stat().st_size > 0:
            return destination
        try:
            download(COCO_TRAIN_IMAGE.format(name=image["file_name"]), destination)
            return destination
        except Exception as error:  # pragma: no cover - ağ
            log(f"  atlandı {image['file_name']}: {error}")
            return None

    log("COCO train görselleri indiriliyor…")
    with ThreadPoolExecutor(max_workers=24) as pool:
        paths = list(pool.map(fetch, selected))

    def tagged(furniture: dict, vehicles: dict, image_id: int) -> list[tuple[int, float, float, float, float]]:
        return [(1, *box) for box in furniture.get(image_id, [])] + [
            (0, *box) for box in vehicles.get(image_id, [])
        ]

    train_rows = [
        (path, tagged(train_boxes, train_vehicles, image_id))
        for image_id, path in zip(selected, paths, strict=False)
        if path is not None
    ]
    val_rows = [
        (val_dir / image["file_name"], tagged(val_boxes, val_vehicles, image_id))
        for image_id, image in val_images.items()
        if image_id in val_boxes and (val_dir / image["file_name"]).exists()
    ]
    vehicle_boxes = sum(len(vehicles) for vehicles in train_vehicles.values())
    log(f"COCO araç kutuları: train'de {vehicle_boxes} kutu eklendi (kısmi etiket önlemi)")
    return train_rows, val_rows


def prepare_road_damage() -> tuple[list, list, list]:
    log("Genova yol hasarı veri seti indiriliyor…")
    snapshot_download(
        "STAM/genova-road-damage",
        repo_type="dataset",
        local_dir=str(RAW / "genova"),
        allow_patterns=["data/train/*", "data/validation/*", "data/test/*", "annotations/*.json"],
    )
    splits: dict[str, list] = {"train": [], "val": [], "test": []}
    mapping = {"train": "train", "validation": "val", "test": "test"}
    for source, target in mapping.items():
        ann_path = RAW / "genova" / "annotations" / f"instances_{target}.json"
        if not ann_path.exists():
            ann_path = RAW / "genova" / "annotations" / f"instances_{source}.json"
        if not ann_path.exists():
            continue
        data = json.loads(ann_path.read_text(encoding="utf-8"))
        categories = {c["id"]: c["name"] for c in data["categories"]}
        target_ids = {cid for cid, name in categories.items() if name in ROAD_DAMAGE_CODES}
        images = {img["id"]: img for img in data["images"]}
        boxes: dict[int, list[list[float]]] = {}
        for ann in data["annotations"]:
            if ann["category_id"] not in target_ids:
                continue
            image = images[ann["image_id"]]
            x, y, w, h = ann["bbox"]
            width, height = image["width"], image["height"]
            if w <= 2 or h <= 2 or width <= 0 or height <= 0:
                continue
            boxes.setdefault(ann["image_id"], []).append(
                [(x + w / 2) / width, (y + h / 2) / height, w / width, h / height]
            )
        for image_id, image_boxes in boxes.items():
            file_name = Path(images[image_id]["file_name"]).name
            path = RAW / "genova" / "data" / source / file_name
            if path.exists():
                splits[target].append((path, image_boxes))
    log(f"Yol hasarı: train={len(splits['train'])} val={len(splits['val'])} test={len(splits['test'])}")
    return splits["train"], splits["val"], splits["test"]


def prepare_cones() -> tuple[list, list]:
    log("Trafik konisi veri seti indiriliyor…")
    archive = hf_hub_download(
        "Junhan0518/Traffic_Cone",
        "cone_dataset.tar.gz",
        repo_type="dataset",
        local_dir=str(RAW / "cone"),
    )
    extract_dir = RAW / "cone" / "extracted"
    if not (extract_dir / "cone_dataset").exists():
        extract_dir.mkdir(parents=True, exist_ok=True)
        with tarfile.open(archive, "r:gz") as tar:
            tar.extractall(extract_dir)

    root = extract_dir / "cone_dataset"
    rows: list[tuple[Path, list[list[float]]]] = []
    for xml_path in sorted((root / "annotations").glob("*.xml")):
        image_path = root / f"{xml_path.stem}.jpg"
        if not image_path.exists():
            continue
        tree = ET.parse(xml_path)
        size = tree.find("size")
        width = int(float(size.findtext("width", "0")))
        height = int(float(size.findtext("height", "0")))
        if width <= 0 or height <= 0:
            continue
        boxes = []
        for obj in tree.findall("object"):
            bnd = obj.find("bndbox")
            if bnd is None:
                continue
            x1 = float(bnd.findtext("xmin", "0"))
            y1 = float(bnd.findtext("ymin", "0"))
            x2 = float(bnd.findtext("xmax", "0"))
            y2 = float(bnd.findtext("ymax", "0"))
            w = x2 - x1
            h = y2 - y1
            if w <= 2 or h <= 2:
                continue
            boxes.append([(x1 + w / 2) / width, (y1 + h / 2) / height, w / width, h / height])
        if boxes:
            rows.append((image_path, boxes))

    random.seed(7)
    random.shuffle(rows)
    cut = max(1, int(len(rows) * 0.85))
    log(f"Trafik konisi: {len(rows)} görsel")
    return rows[:cut], rows[cut:]


def prepare_potholes() -> tuple[list, list, list]:
    log("Çukur (pothole) veri seti indiriliyor…")
    snapshot_download(
        "Ryukijano/Pothole-detection-Yolov8",
        repo_type="dataset",
        local_dir=str(RAW / "potholes"),
        allow_patterns=["**"],
    )
    splits: dict[str, list] = {"train": [], "val": [], "test": []}
    for source, target in (("train", "train"), ("valid", "val"), ("test", "test")):
        images_dir = RAW / "potholes" / source / "images"
        labels_dir = RAW / "potholes" / source / "labels"
        if not images_dir.exists():
            continue
        for image in images_dir.iterdir():
            label = labels_dir / f"{image.stem}.txt"
            if not label.exists():
                continue
            boxes = []
            for line in label.read_text(encoding="utf-8").splitlines():
                parts = line.split()
                if len(parts) != 5:
                    continue
                boxes.append([float(value) for value in parts[1:]])
            if boxes:
                splits[target].append((image, boxes))
    log(
        f"Çukur: train={len(splits['train'])} val={len(splits['val'])} test={len(splits['test'])}"
    )
    return splits["train"], splits["val"], splits["test"]


def _extract_zip(archive: Path, target: Path) -> Path:
    if not target.exists():
        target.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(archive) as zf:
            zf.extractall(target)
    return target


def prepare_pothole_seg() -> tuple[list, list, list]:
    """keremberke/pothole-segmentation (COCO) -> çukur kutuları."""
    log("pothole-segmentation veri seti açılıyor…")
    root = RAW / "pothole_seg"
    splits: dict[str, list] = {"train": [], "val": [], "test": []}
    for source, target in (("train", "train"), ("valid", "val"), ("test", "test")):
        archive = root / "data" / f"{source}.zip"
        if not archive.exists():
            log(f"  {source}.zip yok, atlandı")
            continue
        folder = _extract_zip(archive, root / "extracted" / source)
        ann_path = folder / "_annotations.coco.json"
        if not ann_path.exists():
            continue
        coco = json.loads(ann_path.read_text(encoding="utf-8"))
        images = {image["id"]: image for image in coco.get("images", [])}
        by_image: dict[int, list] = {}
        for ann in coco.get("annotations", []):
            image = images.get(ann.get("image_id"))
            if image is None:
                continue
            x, y, w, h = ann.get("bbox", [0, 0, 0, 0])
            width, height = float(image["width"]), float(image["height"])
            if width <= 0 or height <= 0 or w <= 0 or h <= 0:
                continue
            x1 = min(max(0.0, x), width)
            y1 = min(max(0.0, y), height)
            x2 = min(max(0.0, x + w), width)
            y2 = min(max(0.0, y + h), height)
            if x2 - x1 <= 0 or y2 - y1 <= 0:
                continue
            by_image.setdefault(image["id"], []).append(
                [
                    (x1 + x2) / 2 / width,
                    (y1 + y2) / 2 / height,
                    (x2 - x1) / width,
                    (y2 - y1) / height,
                ]
            )
        for image_id, boxes in by_image.items():
            path = folder / images[image_id]["file_name"]
            if path.exists():
                splits[target].append((path, boxes))
    log(
        f"pothole-seg: train={len(splits['train'])} val={len(splits['val'])} test={len(splits['test'])}"
    )
    return splits["train"], splits["val"], splits["test"]


#: RDD2022 hasar kodları (D00 boyuna çatlak, D10 enine çatlak, D20 timsah
#: sırtı çatlak, D30 çukur, D40 kaplama yaması/onarımı).
RDD_USA_CLASSES = {"D00", "D10", "D20", "D30", "D40"}

#: Project Sidewalk yüzey sorunu doğrulayıcı veri seti (insan oyuyla doğrulanmış
#: kaldırım yüzey sorunu kırpmaları: kabarmış/çökmüş parke, çatlak, eksik taş).
PS_SURFACE_REPO = "projectsidewalk/sidewalk-validator-ai-dataset-surfaceproblem"
PS_SURFACE_REVISION = "23f32c0758861db075146e861ddd447bb674fc23"
#: Etiket noktası kare kırpmanın tam merkezinde; yüzey sorunu bu oranlık
#: merkez kutunun içinde kabul edilir (kutu-tabanlı dedektör için zayıf etiket).
#: %50 kutu çok fazla sağlam parke içerdiği için pozitif/negatif ayrımı
#: öğrenilemiyordu; %30'luk merkez kutu bozulmaya odaklanır.
PS_SURFACE_CENTER_BOX = 0.3


def prepare_rdd_usa() -> tuple[list, list]:
    """RDD2022 United_States (Pascal VOC XML) -> yüzey hasarı kutuları."""
    log("RDD2022 United States açılıyor…")
    archive = RAW / "rdd_usa" / "United_States.zip"
    if not archive.exists():
        log("  United_States.zip yok, atlandı")
        return [], []
    root = _extract_zip(archive, RAW / "rdd_usa" / "extracted") / "United_States"
    xml_dir = root / "train" / "annotations" / "xmls"
    image_dir = root / "train" / "images"
    rows: list = []
    for xml_path in sorted(xml_dir.glob("*.xml")):
        try:
            annotation = ET.parse(xml_path).getroot()
        except ET.ParseError:
            continue
        size = annotation.find("size")
        if size is None:
            continue
        width = float(size.findtext("width") or 0)
        height = float(size.findtext("height") or 0)
        if width <= 0 or height <= 0:
            continue
        filename = annotation.findtext("filename") or f"{xml_path.stem}.jpg"
        image_path = image_dir / filename
        if not image_path.exists():
            continue
        boxes = []
        for obj in annotation.findall("object"):
            name = (obj.findtext("name") or "").strip()
            if name not in RDD_USA_CLASSES:
                continue
            bbox = obj.find("bndbox")
            if bbox is None:
                continue
            x1 = min(max(0.0, float(bbox.findtext("xmin") or 0)), width)
            y1 = min(max(0.0, float(bbox.findtext("ymin") or 0)), height)
            x2 = min(max(0.0, float(bbox.findtext("xmax") or 0)), width)
            y2 = min(max(0.0, float(bbox.findtext("ymax") or 0)), height)
            if x2 - x1 <= 0 or y2 - y1 <= 0:
                continue
            boxes.append(
                [
                    (x1 + x2) / 2 / width,
                    (y1 + y2) / 2 / height,
                    (x2 - x1) / width,
                    (y2 - y1) / height,
                ]
            )
        if boxes:
            rows.append((image_path, boxes))

    random.Random(7).shuffle(rows)
    cut = max(1, int(len(rows) * 0.85))
    log(f"RDD2022 USA: {len(rows)} görsel")
    return rows[:cut], rows[cut:]


def prepare_sidewalk_surface() -> tuple[list, list, list]:
    """Project Sidewalk yüzey sorunu doğrulanmış kırpmaları -> surface_defect.

    - `correct/`: insan doğrulamasıyla yüzey sorunu onaylanmış, etiket noktası
      merkezli 640 px kırpmalar -> merkezde kutu (zayıf konum etiketi). Kenardan
      kırpılmış (kare olmayan) görsellerde etiket noktası merkezde olmadığından
      yalnızca kare kırpmalar alınır.
    - `incorrect/`: aynı dağılımdan insan oyuyla yüzey sorunu olmadığı
      doğrulanmış kırpmalar -> arka plan (boş etiket); modelin temiz parke/
      kaldırımda yanlış pozitif üretmesini engelleyen zor negatifler.
    """
    log("Project Sidewalk yüzey sorunu kırpmaları indiriliyor…")
    root = RAW / "ps_surface"
    snapshot_download(
        PS_SURFACE_REPO,
        repo_type="dataset",
        revision=PS_SURFACE_REVISION,
        local_dir=str(root),
        allow_patterns=["train/*", "val/*", "test/*"],
    )
    from PIL import Image

    half_side = PS_SURFACE_CENTER_BOX / 2
    splits: dict[str, list] = {"train": [], "val": [], "test": []}
    for split in splits:
        for kind in ("correct", "incorrect"):
            folder = root / split / kind
            for path in sorted(folder.glob("*.webp")):
                if kind == "correct":
                    with Image.open(path) as image:
                        width, height = image.size
                    if width != height:
                        continue
                    splits[split].append((path, [[0.5, 0.5, PS_SURFACE_CENTER_BOX, PS_SURFACE_CENTER_BOX]]))
                else:
                    splits[split].append((path, []))
        log(
            f"Project Sidewalk {split}: {len(splits[split])} görsel "
            f"({sum(1 for _, boxes in splits[split] if boxes)} pozitif kutu)"
        )
    return splits["train"], splits["val"], splits["test"]


def copy_split(rows, split: str, class_id: int, prefix: str) -> int:
    """Tek sınıflı satırları yazar: rows = (path, [(cx, cy, w, h), ...])."""
    tagged = [
        (path, [(class_id, cx, cy, w, h) for cx, cy, w, h in boxes])
        for path, boxes in rows
    ]
    return copy_split_multi(tagged, split, prefix)


def copy_split_multi(rows, split: str, prefix: str) -> int:
    """Sınıf etiketli satırları yazar: rows = (path, [(class_id, cx, cy, w, h), ...])."""
    images_dir = PROCESSED / "images" / split
    labels_dir = PROCESSED / "labels" / split
    images_dir.mkdir(parents=True, exist_ok=True)
    labels_dir.mkdir(parents=True, exist_ok=True)
    written = 0
    for path, boxes in rows:
        name = f"{prefix}_{path.stem}{path.suffix.lower()}"
        target_image = images_dir / name
        if not target_image.exists():
            try:
                target_image.hardlink_to(path)
            except OSError:
                shutil.copyfile(path, target_image)
        label_path = labels_dir / f"{Path(name).stem}.txt"
        lines = [
            f"{class_id} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}"
            for class_id, cx, cy, w, h in boxes
        ]
        label_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        written += 1
    return written


def copy_base_split(split: str, source_split: str) -> int:
    source_images = BASE_DATASET / "images" / source_split
    source_labels = BASE_DATASET / "labels" / source_split
    if not source_images.exists():
        return 0
    rows = []
    for image in source_images.iterdir():
        label = source_labels / f"{image.stem}.txt"
        if label.exists():
            rows.append((image, label.read_text(encoding="utf-8")))
    images_dir = PROCESSED / "images" / split
    labels_dir = PROCESSED / "labels" / split
    images_dir.mkdir(parents=True, exist_ok=True)
    labels_dir.mkdir(parents=True, exist_ok=True)
    for image, text in rows:
        name = f"veh_{image.name}"
        target = images_dir / name
        if not target.exists():
            try:
                target.hardlink_to(image)
            except OSError:
                shutil.copyfile(image, target)
        (labels_dir / f"{Path(name).stem}.txt").write_text(text, encoding="utf-8")
    return len(rows)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit-coco", type=int, default=6000)
    parser.add_argument("--skip-coco", action="store_true")
    parser.add_argument("--skip-road", action="store_true")
    parser.add_argument("--skip-cone", action="store_true")
    parser.add_argument("--skip-pothole", action="store_true")
    parser.add_argument("--skip-pothole-seg", action="store_true")
    parser.add_argument("--skip-rdd-usa", action="store_true")
    parser.add_argument("--skip-sidewalk-surface", action="store_true")
    parser.add_argument(
        "--keep-existing",
        action="store_true",
        help="Mevcut çıktıyı silmeden üzerine ekle (kısmi yeniden kurulum).",
    )
    args = parser.parse_args(argv)

    if PROCESSED.exists() and not args.keep_existing:
        shutil.rmtree(PROCESSED)
    for split in ("train", "val", "test"):
        (PROCESSED / "images" / split).mkdir(parents=True, exist_ok=True)
        (PROCESSED / "labels" / split).mkdir(parents=True, exist_ok=True)

    counts = {}
    counts["base_train"] = copy_base_split("train", "train")
    counts["base_val"] = copy_base_split("val", "val")
    counts["base_test"] = copy_base_split("test", "test")
    log(f"Temel araç verisi: {counts['base_train']} / {counts['base_val']} / {counts['base_test']}")

    if not args.skip_coco:
        coco_train, coco_val = prepare_coco(args.limit_coco)
        counts["coco_train"] = copy_split_multi(coco_train, "train", "coco")
        counts["coco_val"] = copy_split_multi(coco_val, "val", "coco")
        log(f"COCO mobilya: {counts['coco_train']} train / {counts['coco_val']} val")

    if not args.skip_road:
        road_train, road_val, road_test = prepare_road_damage()
        counts["road_train"] = copy_split(road_train, "train", 3, "rd")
        counts["road_val"] = copy_split(road_val, "val", 3, "rd")
        counts["road_test"] = copy_split(road_test, "test", 3, "rd")
        log(f"Yol hasarı: {counts['road_train']} / {counts['road_val']} / {counts['road_test']}")

    if not args.skip_pothole:
        pot_train, pot_val, pot_test = prepare_potholes()
        counts["pot_train"] = copy_split(pot_train, "train", 3, "pot")
        counts["pot_val"] = copy_split(pot_val, "val", 3, "pot")
        counts["pot_test"] = copy_split(pot_test, "test", 3, "pot")
        log(f"Çukur: {counts['pot_train']} / {counts['pot_val']} / {counts['pot_test']}")

    if not args.skip_pothole_seg:
        pseg_train, pseg_val, pseg_test = prepare_pothole_seg()
        counts["pseg_train"] = copy_split(pseg_train, "train", 3, "pseg")
        counts["pseg_val"] = copy_split(pseg_val, "val", 3, "pseg")
        counts["pseg_test"] = copy_split(pseg_test, "test", 3, "pseg")
        log(f"pothole-seg: {counts['pseg_train']} / {counts['pseg_val']} / {counts['pseg_test']}")

    if not args.skip_rdd_usa:
        rdd_train, rdd_val = prepare_rdd_usa()
        counts["rddus_train"] = copy_split(rdd_train, "train", 3, "rddus")
        counts["rddus_val"] = copy_split(rdd_val, "val", 3, "rddus")
        log(f"RDD2022 USA: {counts['rddus_train']} train / {counts['rddus_val']} val")

    if not args.skip_sidewalk_surface:
        ps_train, ps_val, ps_test = prepare_sidewalk_surface()
        counts["ps_train"] = copy_split(ps_train, "train", 3, "ps")
        counts["ps_val"] = copy_split(ps_val, "val", 3, "ps")
        counts["ps_test"] = copy_split(ps_test, "test", 3, "ps")
        log(f"Sidewalk surface (Project Sidewalk): {counts['ps_train']} / {counts['ps_val']} / {counts['ps_test']}")

    if not args.skip_cone:
        cone_train, cone_val = prepare_cones()
        counts["cone_train"] = copy_split(cone_train, "train", 2, "cone")
        counts["cone_val"] = copy_split(cone_val, "val", 2, "cone")
        log(f"Koniler: {counts['cone_train']} train / {counts['cone_val']} val")

    names = "\n".join(f"  {index}: {name}" for index, name in enumerate(CLASS_NAMES))
    (PROCESSED / "data.yaml").write_text(
        f"path: {PROCESSED.as_posix()}\n"
        "train: images/train\n"
        "val: images/val\n"
        "test: images/test\n"
        f"names:\n{names}\n"
        f"nc: {len(CLASS_NAMES)}\n",
        encoding="utf-8",
    )
    log("\n=== VERİ SETİ HAZIR ===")
    for key, value in counts.items():
        log(f"{key:<12} {value}")
    log(f"çıktı: {PROCESSED}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
