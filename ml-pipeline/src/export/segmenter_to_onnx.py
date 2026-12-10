"""Cityscapes ile eğitilmiş SegFormer modelini proje ONNX sözleşmesine
([1, 5, H/4, W/4] logits) dönüştürür.

Neden gerekli: AI servisi kaldırım maskesini kullanarak aracın yürünebilir
alanla örtüşmesini hesaplar (`app/services/scoring.py`). Segmenter yoksa
servis sezgisel maskeye düşer ve konum skoru güvenilmez olur.

Sınıf eşlemesi (Cityscapes 19 sınıf -> proje 5 sınıf)
----------------------------------------------------
0 background : bina, duvar, çit, gökyüzü, bitki, arazi ...
1 sidewalk   : Cityscapes `sidewalk` + **kaldırımı örten engeller**
2 crosswalk  : Cityscapes'te ayrı sınıf yok -> kullanılmaz (-30 logit)
3 road       : Cityscapes `road`
4 obstacle   : yürünebilir alanda olmayan engeller (yol üzerindeki araçlar)

**Örtme (occlusion) düzeltmesi:** Cityscapes pikseli *görünen* yüzeye göre
etiketler. Kaldırıma park etmiş bir araba, kaldırım pikselini "car" olarak
örter; saf eşlemede maske aracın altında delik kalır ve örtüşme oranı
sistematik olarak düşer. Bu yüzden engel pikselleri, *bağlamsal* olarak
kaldırım bölgesinde bulunuyorsa (geniş bir pencerede kaldırım olasılığı yol
olasılığından yüksekse) kaldırım sayılır. Yol üzerindeki araçlar ise
`obstacle` olarak kalır; böylece yolda seyreden araç "kaldırım ihlali"
üretmez.

Kullanım:

    python -m src.export.segmenter_to_onnx \
        --model nvidia/segformer-b0-finetuned-cityscapes-1024-1024 \
        --output ../services/ai-service/models/segmenter.onnx \
        --imgsz 512 --verify
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

#: Cityscapes 19 sınıfının indeksleri.
CITYSCAPES_ROAD = 0
CITYSCAPES_SIDEWALK = 1
#: Arka plan sayılan sınıflar (yol ve kaldırım hariç).
BACKGROUND_SOURCES = [2, 3, 4, 5, 6, 7, 8, 9, 10]
#: Yürünebilir alanı örtebilen nesneler: insan, binici, araçlar.
OBSTACLE_SOURCES = [11, 12, 13, 14, 15, 16, 17, 18]

#: Bağlam penceresi (feature uzayında; 4x alt örnekleme ile ~68 piksel).
CONTEXT_KERNEL = 17
#: Engel pikselinin kaldırım sayılması için gereken en düşük bağlamsal
#: kaldırım olasılığı. Kaldırım da yol da ~0 ise (ör. kapalı otopark, iç
#: mekan) engel kaldırım sayılmaz; aksi halde araç kaportası yanlışlıkla
#: "kaldırım" olarak işaretlenir.
WALKWAY_CONTEXT_MIN = 0.12
#: Hiçbir sınıfın olmadığı yerler için taban logit.
ABSENT_LOGIT = -30.0
EPS = 1e-6


def build_wrapper_class() -> Any:
    """`torch.nn.Module` türevi sarmalayıcı sınıfını (geç import ile) üretir."""
    import torch

    class FiveClassWrapper(torch.nn.Module):
        """SegFormer çıktısını 5 kanallı proje sözleşmesine indirger."""

        def __init__(self, model: Any) -> None:
            super().__init__()
            self.model = model

        def forward(self, pixel_values: Any) -> Any:  # noqa: D102
            return _five_class_logits(self.model, pixel_values)

    return FiveClassWrapper


def _five_class_logits(model: Any, pixel_values: Any) -> Any:
    import torch
    import torch.nn.functional as F  # noqa: PLC0415

    # SegFormer, ImageNet istatistikleriyle eğitildi; servis 0-1 RGB besler.
    # Normalizasyonu ONNX içine gömerek servis sözleşmesini (0-1 RGB) koruruz.
    mean = torch.tensor([0.485, 0.456, 0.406], device=pixel_values.device).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225], device=pixel_values.device).view(1, 3, 1, 1)
    normalized = (pixel_values - mean) / std

    logits = model(pixel_values=normalized).logits
    probs = torch.softmax(logits, dim=1)

    sidewalk = probs[:, CITYSCAPES_SIDEWALK : CITYSCAPES_SIDEWALK + 1]
    road = probs[:, CITYSCAPES_ROAD : CITYSCAPES_ROAD + 1]
    obstacle = probs[:, OBSTACLE_SOURCES].sum(dim=1, keepdim=True)
    background = probs[:, BACKGROUND_SOURCES].sum(dim=1, keepdim=True)

    # Bağlamsal kapı: engelin çevresinde kaldırım mı, yol mu baskın?
    # Kaldırım bağlamı anlamlı ölçüde yüksek değilse (ör. iç mekan) engel
    # kaldırım sayılmaz.
    pad = CONTEXT_KERNEL // 2
    sidewalk_ctx = F.avg_pool2d(sidewalk, CONTEXT_KERNEL, 1, pad)
    road_ctx = F.avg_pool2d(road, CONTEXT_KERNEL, 1, pad)
    on_walkway = (
        (sidewalk_ctx >= road_ctx) & (sidewalk_ctx >= WALKWAY_CONTEXT_MIN)
    ).to(sidewalk.dtype)

    occluded = obstacle * on_walkway
    sidewalk_total = sidewalk + occluded
    obstacle_rest = obstacle * (1.0 - on_walkway)

    total = (background + sidewalk_total + road + obstacle_rest).clamp_min(EPS)

    def to_logit(value: Any) -> Any:
        return torch.log(value.clamp_min(EPS) / total)

    empty = torch.full_like(sidewalk, ABSENT_LOGIT)
    return torch.cat(
        [
            to_logit(background),
            to_logit(sidewalk_total),
            empty,
            to_logit(road),
            to_logit(obstacle_rest),
        ],
        dim=1,
    )


def export_segmenter(
    *,
    model_id: str,
    output: str | Path,
    imgsz: int = 512,
    opset: int = 17,
    dynamic: bool = True,
) -> Path:
    try:
        import torch  # noqa: PLC0415
        from transformers import SegformerForSemanticSegmentation  # noqa: PLC0415
    except ImportError as exc:  # pragma: no cover
        raise RuntimeError(
            "transformers ve torch gerekli. `pip install -r requirements-train.txt` çalıştırın."
        ) from exc

    output_path = Path(output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    model = SegformerForSemanticSegmentation.from_pretrained(model_id)
    model.eval()
    wrapper = build_wrapper_class()(model).eval()

    dummy = torch.zeros((1, 3, imgsz, imgsz), dtype=torch.float32)
    dynamic_axes = None
    if dynamic:
        dynamic_axes = {
            "pixel_values": {0: "batch", 2: "height", 3: "width"},
            "logits": {0: "batch", 2: "height", 3: "width"},
        }

    with torch.no_grad():
        torch.onnx.export(
            wrapper,
            (dummy,),
            str(output_path),
            input_names=["pixel_values"],
            output_names=["logits"],
            opset_version=opset,
            do_constant_folding=True,
            dynamic_axes=dynamic_axes,
        )

    return output_path


def verify(path: str | Path, *, imgsz: int = 512) -> dict[str, Any]:
    import numpy as np
    import onnxruntime as ort

    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    input_meta = session.get_inputs()[0]
    probe = np.zeros((1, 3, imgsz, imgsz), dtype=np.float32)
    output = session.run(None, {input_meta.name: probe})[0]

    class_map = np.argmax(output[0], axis=0)
    counts = {int(value): int((class_map == value).sum()) for value in np.unique(class_map)}

    return {
        "path": str(path),
        "sizeMb": round(Path(path).stat().st_size / 1024**2, 2),
        "inputs": [
            {"name": item.name, "shape": item.shape, "type": item.type}
            for item in session.get_inputs()
        ],
        "outputs": [
            {"name": item.name, "shape": item.shape, "type": item.type}
            for item in session.get_outputs()
        ],
        "probeOutputShape": list(output.shape),
        "probeClassPixels": counts,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="SegFormer -> ONNX (5 sınıf sözleşmesi)")
    parser.add_argument("--model", default="nvidia/segformer-b0-finetuned-cityscapes-1024-1024")
    parser.add_argument("--output", required=True)
    parser.add_argument("--imgsz", type=int, default=512)
    parser.add_argument("--opset", type=int, default=17)
    parser.add_argument("--static", action="store_true", help="Dinamik eksenleri kapat")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args(argv)

    target = export_segmenter(
        model_id=args.model,
        output=args.output,
        imgsz=args.imgsz,
        opset=args.opset,
        dynamic=not args.static,
    )

    payload: dict[str, Any] = {
        "exported": str(target),
        "sizeMb": round(target.stat().st_size / 1024**2, 2),
    }
    if args.verify:
        payload["verification"] = verify(target, imgsz=args.imgsz)

    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
