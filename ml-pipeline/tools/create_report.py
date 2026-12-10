"""Yerel API'ye gerçek bir görselle ihbar oluşturur (uçtan uca test)."""

from __future__ import annotations

import json
import mimetypes
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

API = "http://127.0.0.1:3001/v1/reports"


def main(image_path: str) -> int:
    image = Path(image_path)
    boundary = "----yaya" + uuid.uuid4().hex
    client_id = str(uuid.uuid4())
    metadata = {
        "clientReportId": client_id,
        "violationType": "kaldirim_isgali",
        "capturedAt": "2026-12-11T02:50:00+03:00",
        "location": {"latitude": 41.0082, "longitude": 28.9784, "source": "device"},
        "device": {"platform": "android", "appVersion": "1.0.0"},
        "description": "Kaldırımda park etmiş araç (e2e test)",
        "source": "mobile",
        "severity": 4,
    }

    payload = bytearray()
    payload += f"--{boundary}\r\n".encode()
    payload += b'Content-Disposition: form-data; name="report"\r\n\r\n'
    payload += json.dumps(metadata, ensure_ascii=False).encode("utf-8")
    payload += b"\r\n"

    payload += f"--{boundary}\r\n".encode()
    payload += (
        b'Content-Disposition: form-data; name="image"; filename="' + image.name.encode() + b'"\r\n'
    )
    mime = mimetypes.guess_type(image.name)[0] or "image/jpeg"
    payload += f"Content-Type: {mime}\r\n\r\n".encode()
    payload += image.read_bytes()
    payload += f"\r\n--{boundary}--\r\n".encode()

    request = urllib.request.Request(
        API,
        data=bytes(payload),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            body = json.load(response)
            status = response.status
    except urllib.error.HTTPError as exc:
        print("HTTP", exc.code)
        print(exc.read().decode("utf-8", "replace"))
        return 1

    print("HTTP", status)
    print(json.dumps(body, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1]))
