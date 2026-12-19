"""Gerçek dünya (Wikimedia Commons) fotoğraflarıyla model doğruluk ölçümü.

Kullanım:
    python tools/eval_world.py --positive "car parked on sidewalk" --negative "cars driving street" \
        --limit 25 --analyze http://localhost:8001/v1/analyze --out ../runs/eval/world.json

Pozitif küme: ihlal içeren fotoğraflar (kaldırımda park etmiş araç).
Negatif küme: ihlal içermeyen sokak/park fotoğrafları.

Ölçülenler:
- detection_recall  : pozitif görsellerde en az bir kutu bulma oranı
- auto_accept_rate  : pozitiflerde otomatik kabul oranı
- false_positive    : negatiflerde kutu bulma oranı (yanlış alarm)

Görseller `runs/eval/` altına indirilir (git dışı).
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "yaya-eval/1.0 (research; contact: project)"
MAX_RETRIES = 5


def _retry_delay(error: urllib.error.HTTPError, attempt: int) -> float:
    """429/5xx yanıtlarında Retry-After başlığını ya da üstel bekleme süresini döndürür."""
    retry_after = error.headers.get("Retry-After") if error.headers else None
    if retry_after and retry_after.isdigit():
        return min(60.0, float(retry_after))
    return min(30.0, 2.0**attempt)


def _open_with_retry(request: urllib.request.Request, timeout: int = 60):
    for attempt in range(MAX_RETRIES):
        try:
            return urllib.request.urlopen(request, timeout=timeout)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == MAX_RETRIES - 1:
                raise
            delay = _retry_delay(error, attempt)
            print(f"  HTTP {error.code}; {delay:.0f}s sonra tekrar denenecek…", flush=True)
            time.sleep(delay)
    raise RuntimeError("ulaşılamaz")  # pragma: no cover


def _get_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with _open_with_retry(request) as response:
        return json.load(response)


#: Wikimedia negatif sorgularında aday çıkmadığında kullanılan açık lisanslı
#: görsel arama ucu (CC lisanslı görseller; kimlik doğrulaması gerekmez).
OPENVERSE_API = "https://api.openverse.org/v1/images/"


def search_commons(query: str, limit: int) -> list[dict]:
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": str(limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime",
        "iiurlwidth": "1024",
        "format": "json",
    }
    data = _get_json(f"{COMMONS_API}?{urllib.parse.urlencode(params)}")
    pages = (data.get("query") or {}).get("pages") or {}
    items = []
    for page in pages.values():
        info = (page.get("imageinfo") or [{}])[0]
        url = info.get("thumburl")
        mime = info.get("mime") or ""
        width = info.get("width") or 0
        if not url or mime not in ("image/jpeg", "image/png") or width < 500:
            continue
        items.append({"title": page.get("title", ""), "url": url, "mime": mime})
    return items


def search_openverse(query: str, limit: int) -> list[dict]:
    params = {"q": query, "page_size": str(min(limit, 20)), "mature": "false"}
    try:
        data = _get_json(f"{OPENVERSE_API}?{urllib.parse.urlencode(params)}")
    except Exception:  # noqa: BLE001 - kaynak erişilemezse boş liste
        return []
    items = []
    for result in data.get("results") or []:
        url = result.get("thumbnail") or result.get("url")
        if not url:
            continue
        items.append(
            {
                "title": result.get("title") or "openverse",
                "url": url,
                "mime": "image/jpeg",
            }
        )
        if len(items) >= limit:
            break
    return items


def search_images(query: str, limit: int) -> list[dict]:
    """Önce Wikimedia Commons; aday yoksa Openverse'a düşer."""
    items = search_commons(query, limit)
    if not items:
        items = search_openverse(query, limit)
    return items


def download(url: str, destination: Path) -> Path | None:
    if destination.exists() and destination.stat().st_size > 0:
        return destination
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with _open_with_retry(request) as response:
            destination.write_bytes(response.read())
    except Exception:
        return None
    return destination


def analyze(api: str, path: Path) -> dict:
    boundary = "----yayaevalboundary"
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    payload = bytearray()
    payload += f"--{boundary}\r\n".encode()
    payload += b'Content-Disposition: form-data; name="image"; filename="' + path.name.encode() + b'"\r\n'
    payload += f"Content-Type: {mime}\r\n\r\n".encode()
    payload += path.read_bytes()
    payload += f"\r\n--{boundary}--\r\n".encode()

    request = urllib.request.Request(
        api,
        data=bytes(payload),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.load(response)


def summarize(rows: list[dict]) -> dict:
    positives = [row for row in rows if row["label"] == "positive"]
    negatives = [row for row in rows if row["label"] == "negative"]

    def rate(items: list[dict], predicate) -> float:
        if not items:
            return 0.0
        return sum(1 for item in items if predicate(item)) / len(items)

    scores_pos = sorted(row["score"] for row in positives)
    scores_neg = sorted(row["score"] for row in negatives)

    return {
        "positive_images": len(positives),
        "negative_images": len(negatives),
        "detection_recall": round(rate(positives, lambda r: r["detections"] > 0), 3),
        "expected_label_recall": round(
            rate(positives, lambda r: r.get("expected_hits", 0) > 0), 3
        ),
        "auto_accept_rate": round(rate(positives, lambda r: r["decision"] == "auto_accept"), 3),
        "manual_review_rate": round(rate(positives, lambda r: r["decision"] == "manual_review"), 3),
        "auto_reject_rate": round(rate(positives, lambda r: r["decision"] == "auto_reject"), 3),
        "negative_detection_rate": round(rate(negatives, lambda r: r["detections"] > 0), 3),
        "negative_auto_accept_rate": round(rate(negatives, lambda r: r["decision"] == "auto_accept"), 3),
        "positive_score_median": round(scores_pos[len(scores_pos) // 2], 3) if scores_pos else None,
        "negative_score_median": round(scores_neg[len(scores_neg) // 2], 3) if scores_neg else None,
        "positive_score_min": round(scores_pos[0], 3) if scores_pos else None,
        "negative_score_max": round(scores_neg[-1], 3) if scores_neg else None,
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--positive", default="car parked on sidewalk")
    parser.add_argument("--negative", default="cars driving street")
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--analyze", default="http://localhost:8001/v1/analyze")
    parser.add_argument("--out", default="runs/eval/world.json")
    parser.add_argument("--cache", default="runs/eval/images")
    parser.add_argument(
        "--expect-label",
        default="",
        help="Pozitiflerde beklenen tespit etiketi (ör. street_furniture).",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=0.5,
        help="Ardışık istekler arasında bekleme (sn); Wikimedia hız sınırı için.",
    )
    args = parser.parse_args(argv)

    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)

    rows: list[dict] = []
    for label, query in (("positive", args.positive), ("negative", args.negative)):
        items = search_images(query, args.limit)
        print(f"[{label}] {len(items)} aday görsel", flush=True)
        for index, item in enumerate(items):
            stem = item["title"]
            if stem.startswith("File:"):
                stem = stem[5:]
            name = f"{label}_{index:02d}_" + "".join(
                ch if ch.isalnum() else "_" for ch in stem[:35]
            ) + ".jpg"
            local = download(item["url"], cache / name)
            if local is None:
                continue
            try:
                result = analyze(args.analyze, local)
            except Exception as error:  # pragma: no cover - ağ hatası
                print(f"  atlandı: {error}", flush=True)
                continue
            if args.delay > 0:
                time.sleep(args.delay)
            rows.append(
                {
                    "label": label,
                    "title": item["title"],
                    "file": str(local),
                    "score": result["score"]["calibrated"],
                    "decision": result["decision"]["outcome"],
                    "detections": len(result["detections"]),
                    "top_confidence": result["metrics"]["topConfidence"],
                    "overlap": result["metrics"]["overlapRatio"],
                    "walkable": result["segmentation"]["walkableAreaRatio"],
                    "crosswalk": result["segmentation"]["crosswalkRatio"],
                    "labels": sorted({d["label"] for d in result["detections"]}),
                    "max_crosswalk_overlap": max(
                        (
                            d.get("crosswalkOverlapRatio", 0.0)
                            for d in result["detections"]
                        ),
                        default=0.0,
                    ),
                    "expected_hits": (
                        sum(
                            1
                            for detection in result["detections"]
                            if detection.get("label") == args.expect_label
                        )
                        if args.expect_label
                        else len(result["detections"])
                    ),
                }
            )
            print(
                f"  {label[0]}{index:02d} score={rows[-1]['score']:.3f} "
                f"{rows[-1]['decision']:<13} det={rows[-1]['detections']} "
                f"top={rows[-1]['top_confidence']:.2f} ovl={rows[-1]['overlap']:.2f}",
                flush=True,
            )

    summary = summarize(rows)
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps({"summary": summary, "rows": rows}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print("\n=== ÖZET ===")
    for key, value in summary.items():
        print(f"{key:<28} {value}")
    print(f"\nrapor: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
