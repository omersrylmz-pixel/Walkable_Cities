"""Örnek görselleri AI servisine gönderip skor/örtüşme özeti üretir."""

from __future__ import annotations

import json
import mimetypes
import sys
import urllib.request
from pathlib import Path

API = "http://localhost:8001/v1/analyze"


def analyze(path: Path) -> dict:
    boundary = "----yayaboundary"
    payload = bytearray()
    payload += f"--{boundary}\r\n".encode()
    payload += b'Content-Disposition: form-data; name="image"; filename="' + path.name.encode() + b'"\r\n'
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    payload += f"Content-Type: {mime}\r\n\r\n".encode()
    payload += path.read_bytes()
    payload += f"\r\n--{boundary}--\r\n".encode()

    request = urllib.request.Request(
        API,
        data=bytes(payload),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.load(response)


def main(folder: str) -> int:
    root = Path(folder)
    images = sorted(
        item for item in root.glob("*") if item.suffix.lower() in {".jpg", ".jpeg", ".png"}
    )
    rows = []
    for image in images:
        result = analyze(image)
        rows.append(
            {
                "image": image.name,
                "score": round(result["score"]["calibrated"], 3),
                "decision": result["decision"]["outcome"],
                "detections": len(result["detections"]),
                "topConf": round(result["metrics"]["topConfidence"], 3),
                "overlap": round(result["metrics"]["overlapRatio"], 3),
                "walkable": round(result["segmentation"]["walkableAreaRatio"], 3),
            }
        )
        print(json.dumps(rows[-1], ensure_ascii=False))

    print("\n=== ÖZET ===")
    for row in sorted(rows, key=lambda item: item["score"], reverse=True):
        print(
            f"{row['score']:.3f} {row['decision']:<14} det={row['detections']} "
            f"conf={row['topConf']:.2f} ovl={row['overlap']:.3f} walk={row['walkable']:.3f} {row['image'][:28]}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1] if len(sys.argv) > 1 else "data/samples"))
