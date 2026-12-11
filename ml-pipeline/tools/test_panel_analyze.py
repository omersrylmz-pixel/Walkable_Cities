"""Panelin AI analiz ucunu oturum çereziyle uçtan uca test eder."""

import http.cookiejar
import json
import mimetypes
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

BASE = "http://127.0.0.1:3002"
ROOT = Path(__file__).resolve().parents[2]
image = ROOT / "ml-pipeline/data/processed/yaya_multiclass/images/val/coco_000000000139.jpg"

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

login_body = urllib.parse.urlencode({"devUser": "admin", "next": "/sandbox"}).encode()
login_req = urllib.request.Request(
    f"{BASE}/api/auth/login", data=login_body, method="POST",
    headers={"content-type": "application/x-www-form-urlencoded"},
)
login_res = opener.open(login_req, timeout=30)
print("login:", login_res.status, "cookies:", [c.name for c in jar])

boundary = "----panel"
mime = mimetypes.guess_type(image.name)[0] or "image/jpeg"
body = bytearray()
body += f"--{boundary}\r\n".encode()
body += (
    f'Content-Disposition: form-data; name="image"; filename="{image.name}"\r\n'
).encode()
body += f"Content-Type: {mime}\r\n\r\n".encode()
body += image.read_bytes()
body += f"\r\n--{boundary}--\r\n".encode()

req = urllib.request.Request(
    f"{BASE}/api/ai/analyze", data=bytes(body), method="POST",
    headers={"content-type": f"multipart/form-data; boundary={boundary}"},
)
try:
    with opener.open(req, timeout=90) as res:
        payload = json.load(res)
    print("analyze:", res.status, "decision:", payload["decision"]["outcome"],
          "score:", payload["score"]["calibrated"])
    for det in payload["detections"][:8]:
        print(f"  {det['label']:24s} conf={det['confidence']:.3f} violation={det['violationType']}")
except urllib.error.HTTPError as error:
    print("HTTP", error.code, error.read().decode("utf-8", "replace")[:500])
