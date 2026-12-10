"""Veri setini yeniden başlatılabilir (resumable) şekilde indirir.

Kaggle / Mendeley gibi doğrudan dosya bağlantıları için kullanılır. İndirme
yarıda kalırsa tekrar çalıştırıldığında kaldığı yerden devam eder.

    python -m tools.download_dataset \
        --url https://www.kaggle.com/api/v1/datasets/download/<owner>/<dataset> \
        --output data/raw/illegal-parking-detection.zip
"""

from __future__ import annotations

import argparse
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

CHUNK = 1024 * 1024


def download(url: str, output: Path, *, retries: int = 8, expected_bytes: int | None = None) -> Path:
    output.parent.mkdir(parents=True, exist_ok=True)
    attempt = 0

    while True:
        attempt += 1
        existing = output.stat().st_size if output.exists() else 0
        if expected_bytes and existing >= expected_bytes:
            print(f"[tamam] {output} ({existing / 1024**2:.1f} MiB)")
            return output

        headers = {"User-Agent": "Mozilla/5.0", "Range": f"bytes={existing}-"} if existing else {
            "User-Agent": "Mozilla/5.0"
        }
        request = urllib.request.Request(url, headers=headers)

        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                total = expected_bytes
                if not total:
                    length = response.headers.get("Content-Length")
                    total = existing + int(length) if length else None

                mode = "ab" if existing else "wb"
                written = existing
                with output.open(mode) as handle:
                    while True:
                        chunk = response.read(CHUNK)
                        if not chunk:
                            break
                        handle.write(chunk)
                        written += len(chunk)
                        if total:
                            percent = written * 100 / total
                            print(
                                f"\r{written / 1024**2:8.1f} / {total / 1024**2:8.1f} MiB "
                                f"({percent:5.1f}%)",
                                end="",
                                flush=True,
                            )
                        else:
                            print(f"\r{written / 1024**2:8.1f} MiB", end="", flush=True)
                print()

            final_size = output.stat().st_size
            if expected_bytes is None or final_size >= expected_bytes:
                print(f"[tamam] {output} ({final_size / 1024**2:.1f} MiB)")
                return output
            print(f"[eksik] {final_size} / {expected_bytes} bayt, devam ediliyor")

        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            print(f"\n[hata] deneme {attempt}: {exc}")
            if attempt >= retries:
                raise
            time.sleep(min(30, 2 * attempt))

        if attempt >= retries:
            raise RuntimeError(f"İndirme tamamlanamadı: {output}")
        time.sleep(1)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Resumable dosya indirici")
    parser.add_argument("--url", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--expected-bytes", type=int, default=None)
    parser.add_argument("--retries", type=int, default=8)
    args = parser.parse_args(argv)

    download(
        args.url,
        Path(args.output),
        retries=args.retries,
        expected_bytes=args.expected_bytes,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
