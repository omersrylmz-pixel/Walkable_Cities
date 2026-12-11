"""Seçili val görselini /v1/analyze'a gönderip tespitleri yazdırır."""

from __future__ import annotations

import json
import mimetypes
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LABELS = ROOT / "data" / "processed" / "yaya_multiclass" / "labels" / "val"
IMAGES = ROOT / "data" / "processed" / "yaya_multiclass" / "images" / "val"


def pick(class_id: int) -> Path | None:
    for lab in LABELS.glob("*.txt"):
        lines = lab.read_text(encoding="utf-8").strip().splitlines()
        if not any(line.startswith(f"{class_id} ") for line in lines):
            continue
        for ext in (".jpg", ".png", ".jpeg"):
            candidate = IMAGES / (lab.stem + ext)
            if candidate.exists():
                return candidate
    return None


def analyze(path: Path, api: str = "http://localhost:8001/v1/analyze") -> dict:
    boundary = "----smoke"
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    body = bytearray()
    body += f"--{boundary}\r\n".encode()
    body += (
        'Content-Disposition: form-data; name="image"; filename="' + path.name + '"\r\n'
    ).encode()
    body += f"Content-Type: {mime}\r\n\r\n".encode()
    body += path.read_bytes()
    body += f"\r\n--{boundary}--\r\n".encode()
    request = urllib.request.Request(
        api,
        data=bytes(body),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.load(response)


def main(argv: list[str]) -> int:
    class_id = int(argv[0]) if argv else 1
    path = pick(class_id)
    if path is None:
        print(f"sınıf {class_id} için görsel bulunamadı")
        return 1
    print("görsel:", path.name)
    result = analyze(path)
    print(
        "backend:", result["backend"],
        "score:", result["score"]["calibrated"],
        "decision:", result["decision"]["outcome"],
    )
    for detection in result["detections"]:
        print(
            "  ",
            detection["label"],
            "conf", detection["confidence"],
            "violation", detection["violationType"],
            "overlap", detection["overlapRatio"],
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
