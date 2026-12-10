"""`prepare_detection_dataset` dönüştürücüsünün sözleşme testleri."""

from __future__ import annotations

import json
from pathlib import Path

import yaml

from src.datasets.prepare_detection_dataset import (
    PROJECT_CLASSES,
    build_mapping,
    prepare,
)


def _write_source(tmp_path: Path, *, names: list[str]) -> Path:
    root = tmp_path / "raw"
    for split, count in (("train", 2), ("val", 1), ("test", 1)):
        images = root / split / "images"
        labels = root / split / "labels"
        images.mkdir(parents=True, exist_ok=True)
        labels.mkdir(parents=True, exist_ok=True)
        for index in range(count):
            (images / f"{split}-{index}.jpg").write_bytes(b"not-a-real-image")
            (labels / f"{split}-{index}.txt").write_text(
                "1 0.5 0.5 0.2 0.2\n0 0.3 0.3 0.1 0.1\n", encoding="utf-8"
            )

    (root / "data.yaml").write_text(
        yaml.safe_dump(
            {
                "train": "train/images",
                "val": "val/images",
                "test": "test/images",
                "nc": len(names),
                "names": names,
            },
            allow_unicode=True,
        ),
        encoding="utf-8",
    )
    return root


def test_build_mapping_prefers_override_then_keywords() -> None:
    mapping = build_mapping(
        ["motorcycle", "car", "Sidewalk"],
        overrides={"car": "1"},
    )

    assert mapping[0] == 0  # keyword: vehicle
    assert mapping[1] == 1  # explicit override
    assert mapping[2] == 0  # keyword: sidewalk


def test_build_mapping_drops_with_null() -> None:
    mapping = build_mapping(["car", "traffic light"], overrides={"traffic light": "drop"})

    assert mapping[0] == 0
    assert mapping[1] is None


def test_prepare_compacts_classes_and_writes_yaml(tmp_path: Path) -> None:
    source = _write_source(tmp_path, names=["motorcycle", "car"])
    output = tmp_path / "processed"

    report = prepare(
        source=source,
        output=output,
        overrides={"car": "0", "motorcycle": "0"},
        classes=["vehicle_on_walkway"],
    )

    assert report["classes"] == ["vehicle_on_walkway"]
    assert report["stats"]["boxes"] == 8
    assert report["stats"]["perClass"] == {"vehicle_on_walkway": 8}

    payload = yaml.safe_load((output / "data.yaml").read_text(encoding="utf-8"))
    assert payload["nc"] == 1
    assert payload["names"] == {0: "vehicle_on_walkway"}
    assert payload["path"] == str(output).replace("\\", "/")

    label = (output / "labels" / "train" / "train-0.txt").read_text(encoding="utf-8")
    assert all(line.startswith("0 ") for line in label.strip().splitlines())


def test_prepare_drops_unmapped_classes(tmp_path: Path) -> None:
    source = _write_source(tmp_path, names=["car", "unrelated-object"])
    output = tmp_path / "processed"

    report = prepare(
        source=source,
        output=output,
        overrides={"car": "0", "unrelated-object": "drop"},
        classes=["vehicle_on_walkway"],
    )

    assert report["stats"]["droppedBoxes"] == 4
    assert report["stats"]["boxes"] == 4
    assert report["mapping"] == {
        "car": "vehicle_on_walkway",
        "unrelated-object": "drop",
    }


def test_prepare_rejects_unknown_target_class(tmp_path: Path) -> None:
    source = _write_source(tmp_path, names=["car"])

    try:
        prepare(source=source, output=tmp_path / "out", classes=["not_a_class"])
    except ValueError as exc:
        assert "Bilinmeyen" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("beklenen ValueError oluşmadı")


def test_prepare_dry_run_writes_nothing(tmp_path: Path) -> None:
    source = _write_source(tmp_path, names=["car"])
    output = tmp_path / "processed"

    report = prepare(source=source, output=output, classes=["vehicle_on_walkway"], dry_run=True)

    assert report["dryRun"] is True
    assert not (output / "data.yaml").exists()


def test_project_class_schema_is_stable() -> None:
    assert PROJECT_CLASSES[0] == "vehicle_on_walkway"
    assert len(PROJECT_CLASSES) == 6


def test_report_is_json_serializable(tmp_path: Path) -> None:
    source = _write_source(tmp_path, names=["car"])
    report = prepare(source=source, output=tmp_path / "out", dry_run=True)

    assert json.loads(json.dumps(report))["stats"]["images"] == 4
